ALTER TABLE public.stock_lots
  ADD COLUMN IF NOT EXISTS import_wagon_id uuid
  REFERENCES public.import_wagons(id) ON DELETE SET NULL;

COMMENT ON COLUMN public.stock_lots.import_wagon_id IS 'Wagon importowy, z którego przyjęto partię (NULL dla przyjęć krajowych/ręcznych).';

-- Uzupełnienie historii: partie utworzone z kursów wagonów łączymy z ich wagonem.
UPDATE public.stock_lots sl
SET import_wagon_id = h.wagon_id
FROM public.import_hauls h
WHERE h.stock_event_id = sl.stock_event_id
  AND sl.import_wagon_id IS NULL;

-- Numer i data wagonu dla listy partii: funkcja tylko do odczytu,
-- dostępna dla ról, które widzą Magazyn.
CREATE OR REPLACE FUNCTION public.get_import_wagon_briefs(_ids uuid[])
RETURNS TABLE(id uuid, wagon_number text, arrival_date date)
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = 'public'
AS $$
  SELECT w.id, w.wagon_number, w.arrival_date
  FROM public.import_wagons w
  WHERE w.id = ANY (COALESCE(_ids, ARRAY[]::uuid[]))
    AND (
      public.has_role(auth.uid(), 'admin')
      OR public.has_role(auth.uid(), 'warehouse')
      OR public.has_role(auth.uid(), 'logistyk')
      OR public.has_role(auth.uid(), 'transport')
    );
$$;

REVOKE ALL ON FUNCTION public.get_import_wagon_briefs(uuid[]) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.get_import_wagon_briefs(uuid[]) TO authenticated, service_role;

-- Zamknięcie wagonu: każda nowa partia zapamiętuje swój wagon.
CREATE OR REPLACE FUNCTION public.close_import_wagon(_wagon_id uuid)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = 'public'
AS $function$
DECLARE
  _wagon public.import_wagons%ROWTYPE;
  _supplier_name text;
  _hauls_count integer;
  _total_tons numeric;
  _total_units numeric;
  _goods_per_ton numeric;
  _extra_costs numeric;
  _fuel_total numeric;
  _cost_per_ton numeric;
  _new_events integer := 0;
  _h record;
  _event_id uuid;
BEGIN
  IF NOT public.has_role(auth.uid(), 'admin') THEN
    RAISE EXCEPTION 'Brak uprawnień — wymagana rola administratora';
  END IF;

  SELECT * INTO _wagon
  FROM public.import_wagons
  WHERE id = _wagon_id
  FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Wagon nie istnieje';
  END IF;

  SELECT COUNT(*), COALESCE(SUM(tons), 0), COALESCE(SUM(units), 0)
  INTO _hauls_count, _total_tons, _total_units
  FROM public.import_hauls
  WHERE wagon_id = _wagon_id;

  IF _hauls_count = 0 OR _total_tons <= 0 THEN
    RAISE EXCEPTION 'Dodaj co najmniej jeden kurs z tonażem przed zamknięciem wagonu';
  END IF;

  SELECT name INTO _supplier_name
  FROM public.import_suppliers
  WHERE id = _wagon.supplier_id;

  SELECT COALESCE(
    SUM(CASE
      WHEN currency = 'PLN' THEN amount
      WHEN exchange_rate > 0 THEN amount * exchange_rate
      ELSE 0
    END) / NULLIF(SUM(CASE
      WHEN currency = 'PLN' OR exchange_rate > 0 THEN tons
      ELSE 0
    END), 0),
    0
  )
  INTO _goods_per_ton
  FROM public.import_payments
  WHERE supplier_id = _wagon.supplier_id;

  SELECT COALESCE(SUM(CASE
    WHEN currency = 'PLN' THEN amount
    WHEN exchange_rate > 0 THEN amount * exchange_rate
    ELSE 0
  END), 0)
  INTO _extra_costs
  FROM public.import_wagon_costs
  WHERE wagon_id = _wagon_id;

  _fuel_total := COALESCE(_wagon.fuel_cost_per_haul, 0) * _hauls_count;
  _cost_per_ton := ((_goods_per_ton * _total_tons) + _extra_costs + _fuel_total) / _total_tons;

  IF _cost_per_ton <= 0 THEN
    RAISE EXCEPTION 'Nie można wyliczyć kosztu za tonę — uzupełnij przelew z kursem waluty lub koszty wagonu';
  END IF;

  FOR _h IN
    SELECT *
    FROM public.import_hauls
    WHERE wagon_id = _wagon_id AND stock_event_id IS NULL
    ORDER BY haul_date, created_at, id
  LOOP
    INSERT INTO public.stock_events (
      product, txn_type, quantity, units, reference, note, created_by
    ) VALUES (
      'pellet_bigbag', 'przyjecie', _h.tons, _h.units,
      'Wagon ' || _wagon.wagon_number,
      'Import — wagon ' || _wagon.wagon_number || COALESCE(', ' || _h.vehicle, ''),
      auth.uid()
    )
    RETURNING id INTO _event_id;

    INSERT INTO public.stock_lots (
      product, quantity, remaining_quantity, units, remaining_units,
      unit_price, vat_rate, supplier, note, stock_event_id, created_by,
      pickup_location_id, fuel_cost, import_wagon_id
    ) VALUES (
      'pellet_bigbag', _h.tons, _h.tons, _h.units, _h.units,
      round(_cost_per_ton, 2), 0, _supplier_name,
      'Import — wagon ' || _wagon.wagon_number || COALESCE(', ' || _h.vehicle, ''),
      _event_id, auth.uid(), _wagon.pickup_location_id,
      NULLIF(COALESCE(_wagon.fuel_cost_per_haul, 0), 0),
      _wagon_id
    );

    UPDATE public.import_hauls
    SET stock_event_id = _event_id, post_to_stock = true, updated_at = now()
    WHERE id = _h.id;

    _new_events := _new_events + 1;
  END LOOP;

  UPDATE public.import_hauls
  SET post_to_stock = true, updated_at = now()
  WHERE wagon_id = _wagon_id AND stock_event_id IS NOT NULL AND post_to_stock = false;

  PERFORM public.apply_import_wagon_cost(_wagon_id, _cost_per_ton);

  UPDATE public.import_wagons
  SET status = 'zamkniety', closed_at = COALESCE(closed_at, now()), updated_at = now()
  WHERE id = _wagon_id;

  INSERT INTO public.audit_log (actor_id, action, entity_type, entity_id, details)
  VALUES (
    auth.uid(), 'import_wagon.close', 'import_wagon', _wagon_id,
    jsonb_build_object(
      'wagon_number', _wagon.wagon_number,
      'hauls', _hauls_count,
      'tons', _total_tons,
      'units', _total_units,
      'new_stock_events', _new_events,
      'cost_per_ton', round(_cost_per_ton, 2)
    )
  );

  RETURN jsonb_build_object(
    'wagon_id', _wagon_id,
    'hauls', _hauls_count,
    'tons', _total_tons,
    'units', _total_units,
    'new_stock_events', _new_events,
    'cost_per_ton', _cost_per_ton
  );
END;
$function$;

REVOKE ALL ON FUNCTION public.close_import_wagon(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.close_import_wagon(uuid) TO authenticated, service_role;