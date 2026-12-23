CREATE OR REPLACE FUNCTION public.settle_stock_lot_backorders(_lot_id uuid)
RETURNS numeric
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $function$
DECLARE
  _lot public.stock_lots%ROWTYPE;
  _physical numeric;
  _physical_units numeric;
  _lots_tons numeric;
  _lots_units numeric;
  _excess numeric;
  _left numeric;
  _take numeric;
  _units_excess numeric;
  _ev record;
BEGIN
  SELECT * INTO _lot FROM public.stock_lots WHERE id = _lot_id FOR UPDATE;
  IF NOT FOUND THEN
    RETURN 0;
  END IF;

  PERFORM pg_advisory_xact_lock(hashtext('stock:' || _lot.product::text));

  SELECT
    COALESCE(SUM(CASE WHEN txn_type = 'przyjecie' THEN quantity
                      WHEN txn_type = 'wydanie' THEN -quantity
                      WHEN txn_type = 'korekta' THEN quantity ELSE 0 END), 0),
    COALESCE(SUM(CASE WHEN txn_type = 'przyjecie' THEN COALESCE(units, 0)
                      WHEN txn_type = 'wydanie' THEN -COALESCE(units, 0)
                      WHEN txn_type = 'korekta' THEN COALESCE(units, 0) ELSE 0 END), 0)
    INTO _physical, _physical_units
    FROM public.stock_events
   WHERE product = _lot.product;

  SELECT COALESCE(SUM(remaining_quantity), 0), COALESCE(SUM(COALESCE(remaining_units, 0)), 0)
    INTO _lots_tons, _lots_units
    FROM public.stock_lots
   WHERE product = _lot.product;

  -- Tonaż: partie nie mogą pokazywać więcej zapasu niż faktyczny stan.
  _excess := LEAST(_lot.remaining_quantity, _lots_tons - GREATEST(_physical, 0));
  _left := GREATEST(_excess, 0);

  IF _left > 0 THEN
    FOR _ev IN
      SELECT e.id, e.lead_id, e.quantity - COALESCE(c.q, 0) AS open_qty
        FROM public.stock_events e
        LEFT JOIN (
          SELECT stock_event_id, SUM(quantity) AS q
            FROM public.stock_lot_consumptions
           GROUP BY stock_event_id
        ) c ON c.stock_event_id = e.id
       WHERE e.product = _lot.product
         AND e.txn_type = 'wydanie'
         AND e.quantity - COALESCE(c.q, 0) > 0.0001
       ORDER BY e.created_at DESC, e.id DESC
    LOOP
      EXIT WHEN _left <= 0;
      _take := LEAST(_ev.open_qty, _left);

      INSERT INTO public.stock_lot_consumptions(lot_id, stock_event_id, lead_id, product, quantity, unit_price, cost)
      VALUES (_lot.id, _ev.id, _ev.lead_id, _lot.product, _take, _lot.unit_price, round(_take * _lot.unit_price, 2));

      _left := _left - _take;
    END LOOP;

    UPDATE public.stock_lots
       SET remaining_quantity = remaining_quantity - (GREATEST(_excess, 0) - _left)
     WHERE id = _lot.id;
  END IF;

  -- Sztuki (Big Bagi) liczone niezależnie od tonażu.
  _units_excess := LEAST(COALESCE(_lot.remaining_units, 0), _lots_units - GREATEST(_physical_units, 0));
  IF _units_excess > 0 THEN
    UPDATE public.stock_lots
       SET remaining_units = remaining_units - _units_excess
     WHERE id = _lot.id;
  END IF;

  RETURN GREATEST(_excess, 0) - _left;
END;
$function$;

REVOKE EXECUTE ON FUNCTION public.settle_stock_lot_backorders(uuid) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.settle_stock_lot_backorders(uuid) TO service_role;

CREATE OR REPLACE FUNCTION public.settle_new_lot_backorders()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $function$
BEGIN
  PERFORM public.settle_stock_lot_backorders(NEW.id);
  RETURN NEW;
END;
$function$;

REVOKE EXECUTE ON FUNCTION public.settle_new_lot_backorders() FROM PUBLIC, anon, authenticated;

DROP TRIGGER IF EXISTS trg_stock_lots_settle_backorders ON public.stock_lots;
CREATE TRIGGER trg_stock_lots_settle_backorders
AFTER INSERT ON public.stock_lots
FOR EACH ROW EXECUTE FUNCTION public.settle_new_lot_backorders();

-- Odebrane kursy z importu, które nie są jeszcze zaksięgowane w magazynie.
CREATE OR REPLACE FUNCTION public.get_pending_import_hauls()
RETURNS TABLE(tons numeric, units numeric, hauls integer)
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path TO 'public'
AS $function$
  SELECT COALESCE(SUM(h.tons), 0), COALESCE(SUM(h.units), 0), COUNT(*)::integer
    FROM public.import_hauls h
   WHERE h.stock_event_id IS NULL
     AND (
       public.has_role(auth.uid(), 'admin')
       OR public.has_role(auth.uid(), 'warehouse')
       OR public.has_role(auth.uid(), 'logistyk')
       OR public.has_role(auth.uid(), 'transport')
     );
$function$;

REVOKE EXECUTE ON FUNCTION public.get_pending_import_hauls() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.get_pending_import_hauls() TO authenticated, service_role;

-- Jednorazowe rozliczenie partii, które figurują jako zapas mimo ujemnego stanu.
DO $$
DECLARE _l record;
BEGIN
  FOR _l IN
    SELECT id FROM public.stock_lots
     WHERE remaining_quantity > 0 OR COALESCE(remaining_units, 0) > 0
     ORDER BY created_at ASC, id ASC
  LOOP
    PERFORM public.settle_stock_lot_backorders(_l.id);
  END LOOP;
END $$;