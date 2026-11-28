CREATE OR REPLACE FUNCTION public.guard_lead_finance_columns()
RETURNS trigger LANGUAGE plpgsql SET search_path = public AS $$
DECLARE _path text := coalesce(current_setting('request.path', true), '');
BEGIN
  IF current_user <> 'authenticated' THEN RETURN NEW; END IF;
  IF public.has_role(auth.uid(), 'admin') THEN RETURN NEW; END IF;
  IF _path LIKE '%/rpc/%' THEN RETURN NEW; END IF;
  IF NEW.payment_amount_gross IS DISTINCT FROM OLD.payment_amount_gross THEN
    RAISE EXCEPTION 'Brak uprawnień do bezpośredniej zmiany kwoty płatności';
  END IF;
  IF NEW.reservation_status = 'wydany' AND OLD.reservation_status IS DISTINCT FROM 'wydany' THEN
    RAISE EXCEPTION 'Brak uprawnień do bezpośredniego oznaczenia wydania';
  END IF;
  RETURN NEW;
END $$;
DROP TRIGGER IF EXISTS trg_guard_lead_finance ON public.leads;
CREATE TRIGGER trg_guard_lead_finance BEFORE UPDATE ON public.leads
FOR EACH ROW EXECUTE FUNCTION public.guard_lead_finance_columns();