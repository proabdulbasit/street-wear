CREATE TABLE public.banderole (
 id boolean PRIMARY KEY DEFAULT true CHECK (id),
 texte_fr text NOT NULL CHECK (length(trim(texte_fr)) BETWEEN 1 AND 600),
 texte_nl text NOT NULL DEFAULT '' CHECK (length(texte_nl)<=600),
 texte_en text NOT NULL DEFAULT '' CHECK (length(texte_en)<=600),
 fond text NOT NULL CHECK (fond ~ '^#[0-9a-fA-F]{6}$'),
 couleur text NOT NULL CHECK (couleur ~ '^#[0-9a-fA-F]{6}$'),
 duree integer NOT NULL CHECK (duree BETWEEN 40 AND 150),
 created_at timestamptz NOT NULL DEFAULT now(), updated_at timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT, UPDATE ON public.banderole TO authenticated;
GRANT ALL ON public.banderole TO service_role;
ALTER TABLE public.banderole ENABLE ROW LEVEL SECURITY;
CREATE POLICY banderole_lecture_admin ON public.banderole FOR SELECT TO authenticated USING ((SELECT interne.est_admin()));
CREATE POLICY banderole_modification_admin ON public.banderole FOR UPDATE TO authenticated USING ((SELECT interne.est_admin())) WITH CHECK ((SELECT interne.est_admin()));
CREATE FUNCTION interne.banderole_date() RETURNS trigger LANGUAGE plpgsql SET search_path=pg_catalog AS $$ BEGIN NEW.updated_at=now(); RETURN NEW; END $$;
CREATE TRIGGER banderole_date BEFORE UPDATE ON public.banderole FOR EACH ROW EXECUTE FUNCTION interne.banderole_date();
INSERT INTO public.banderole(id,texte_fr,texte_nl,texte_en,fond,couleur,duree) VALUES(true,'Commande avant 20:00 | Livraison le jour même','Bestel voor 20u | Dezelfde dag geleverd','Order before 8 pm | Same day delivery','#000000','#bfbfbf',84);