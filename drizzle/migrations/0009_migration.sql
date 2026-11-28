CREATE OR REPLACE FUNCTION public.create_backup(_kind text DEFAULT 'manual'::text)
 RETURNS uuid LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public'
AS $function$
DECLARE
  r record; snap jsonb := '{}'::jsonb; part jsonb; cnt int := 0; new_id uuid;
  _k text := CASE WHEN _kind = 'weekly' THEN 'weekly' ELSE 'manual' END;
BEGIN
  IF auth.uid() IS NULL THEN
    IF session_user NOT IN ('postgres','supabase_admin','service_role') THEN
      RAISE EXCEPTION 'Brak uprawnień administratora';
    END IF;
  ELSIF NOT public.has_role(auth.uid(), 'admin') THEN
    RAISE EXCEPTION 'Brak uprawnień administratora';
  END IF;
  FOR r IN SELECT table_name::text AS table_name FROM information_schema.tables
           WHERE table_schema = 'public' AND table_type = 'BASE TABLE' AND table_name <> 'backups'
           ORDER BY table_name LOOP
    EXECUTE format('SELECT coalesce(jsonb_agg(t), ''[]''::jsonb) FROM public.%I t', r.table_name) INTO part;
    snap := snap || jsonb_build_object(r.table_name, part);
    cnt := cnt + 1;
  END LOOP;
  INSERT INTO public.backups(kind, data, tables_count, size_bytes)
  VALUES (_k, jsonb_build_object('created_at', now(), 'tables', snap), cnt, octet_length(snap::text))
  RETURNING id INTO new_id;
  DELETE FROM public.backups WHERE id IN (SELECT id FROM public.backups ORDER BY created_at DESC OFFSET 12);
  RETURN new_id;
END $function$;
REVOKE EXECUTE ON FUNCTION public.create_backup(text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.create_backup(text) TO authenticated, service_role;