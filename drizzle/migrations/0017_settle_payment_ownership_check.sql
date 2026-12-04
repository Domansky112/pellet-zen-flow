DO $mig$
DECLARE r record; def text; newdef text;
BEGIN
  FOR r IN SELECT oid FROM pg_proc WHERE proname='settle_lead_payment' AND pronamespace='public'::regnamespace LOOP
    def := pg_get_functiondef(r.oid);
    IF position('settle_owner_guard' in def) > 0 THEN CONTINUE; END IF;
    newdef := regexp_replace(def,
      'IF _uid IS NULL THEN\s*RAISE EXCEPTION ''Brak autoryzacji'' USING ERRCODE = ''42501'';\s*END IF;',
      E'IF _uid IS NULL THEN\n    RAISE EXCEPTION ''Brak autoryzacji'' USING ERRCODE = ''42501'';\n  END IF;\n  -- settle_owner_guard\n  IF NOT (public.has_role(_uid, ''admin'') OR public.has_role(_uid, ''logistyk'')\n          OR (public.has_role(_uid, ''sales'') AND EXISTS (SELECT 1 FROM public.leads WHERE id = _lead_id AND assigned_to = _uid))) THEN\n    RAISE EXCEPTION ''Brak uprawnień do rozliczenia tego leada'' USING ERRCODE = ''42501'';\n  END IF;');
    IF newdef = def THEN RAISE EXCEPTION 'guard not injected for %', r.oid::regprocedure; END IF;
    EXECUTE newdef;
  END LOOP;
END $mig$;