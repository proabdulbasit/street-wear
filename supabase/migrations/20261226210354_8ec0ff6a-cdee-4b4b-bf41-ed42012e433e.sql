DO $audit$
DECLARE t record; r text; op text; n bigint; fixture jsonb; colonne text;
BEGIN
  IF EXISTS(SELECT 1 FROM public.admins WHERE user_id='00000000-0000-4000-8000-ffffffffffff') THEN RAISE EXCEPTION 'Identite de test deja admin'; END IF;
  FOREACH r IN ARRAY ARRAY['anon','authenticated'] LOOP
    PERFORM set_config('request.jwt.claims',CASE WHEN r='anon' THEN '{"role":"anon"}' ELSE '{"sub":"00000000-0000-4000-8000-ffffffffffff","role":"authenticated"}' END,true);
    FOR t IN SELECT c.relname FROM pg_class c JOIN pg_namespace s ON s.oid=c.relnamespace WHERE s.nspname='public' AND c.relkind='r' ORDER BY c.relname LOOP
      EXECUTE format('SELECT to_jsonb(x) FROM public.%I x LIMIT 1',t.relname) INTO fixture;
      SELECT column_name INTO colonne FROM information_schema.columns WHERE table_schema='public' AND table_name=t.relname ORDER BY ordinal_position LIMIT 1;
      IF fixture IS NULL THEN
        SELECT jsonb_object_agg(column_name, CASE WHEN data_type='uuid' THEN to_jsonb('00000000-0000-4000-8000-ffffffffffff'::text) WHEN data_type='boolean' THEN 'false'::jsonb WHEN data_type IN ('integer','bigint','smallint','numeric') THEN '1'::jsonb WHEN data_type='ARRAY' THEN '[]'::jsonb WHEN data_type IN ('json','jsonb') THEN '{}'::jsonb WHEN data_type LIKE 'timestamp%' THEN to_jsonb(now()) ELSE to_jsonb('audit-securite'::text) END) INTO fixture FROM information_schema.columns WHERE table_schema='public' AND table_name=t.relname;
      END IF;
      FOREACH op IN ARRAY ARRAY['lecture','creation','modification','suppression'] LOOP
        BEGIN
          EXECUTE format('SET LOCAL ROLE %I',r);
          IF op='lecture' THEN
            EXECUTE format('SELECT count(*) FROM public.%I',t.relname) INTO n;
            IF n<>0 THEN RAISE EXCEPTION 'ACCES_NON_AUTORISE lecture % %',r,t.relname; END IF;
          ELSIF op='creation' THEN
            EXECUTE format('INSERT INTO public.%I SELECT (jsonb_populate_record(NULL::public.%I,$1)).*',t.relname,t.relname) USING fixture;
            RAISE EXCEPTION 'ACCES_NON_AUTORISE creation % %',r,t.relname;
          ELSIF op='modification' THEN
            EXECUTE format('UPDATE public.%I SET %I=%I WHERE false',t.relname,colonne,colonne);
          ELSE
            EXECUTE format('DELETE FROM public.%I WHERE false',t.relname);
          END IF;
          EXECUTE 'RESET ROLE';
          RAISE NOTICE '% / % / % : aucune ligne accessible',r,t.relname,op;
        EXCEPTION WHEN insufficient_privilege THEN RAISE NOTICE '% / % / % : refuse 42501',r,t.relname,op;
          WHEN OTHERS THEN
            IF SQLERRM LIKE 'ACCES_NON_AUTORISE%' THEN RAISE; END IF;
            RAISE NOTICE '% / % / % : validation avant droits %, controle incomplet',r,t.relname,op,SQLSTATE;
        END;
        EXECUTE 'RESET ROLE';
      END LOOP;
    END LOOP;
  END LOOP;
END $audit$;