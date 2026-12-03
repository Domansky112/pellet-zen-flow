CREATE OR REPLACE FUNCTION public.get_lot_haul_dates(_event_ids uuid[])
RETURNS TABLE(stock_event_id uuid, haul_date date)
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = 'public'
AS $$
  SELECT h.stock_event_id, h.haul_date
  FROM public.import_hauls h
  WHERE h.stock_event_id = ANY (COALESCE(_event_ids, ARRAY[]::uuid[]))
    AND (public.has_role(auth.uid(),'admin') OR public.has_role(auth.uid(),'warehouse')
      OR public.has_role(auth.uid(),'logistyk') OR public.has_role(auth.uid(),'transport'));
$$;
REVOKE ALL ON FUNCTION public.get_lot_haul_dates(uuid[]) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.get_lot_haul_dates(uuid[]) TO authenticated, service_role;