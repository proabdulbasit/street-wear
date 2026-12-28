DO $$ DECLARE s text; BEGIN
s:=pg_get_functiondef('public.produit_enregistrer(uuid,uuid,jsonb,jsonb,jsonb,boolean)'::regprocedure);
s:=replace(s, '(v_cat.type_taille = ''pointures'' AND NULLIF(p_champs->>''marque_id'','''') IS NULL)', '(NULLIF(p_champs->>''marque_id'','''') IS NULL)');
s:=replace(s, 'char_length(v_nom) NOT BETWEEN 1 AND 60', 'char_length(v_nom) NOT BETWEEN 1 AND 101');
EXECUTE s;
s:=pg_get_functiondef('public.produits_identite(uuid,jsonb)'::regprocedure);
s:=replace(s, '(c.type_taille<>''pointures'' OR NULLIF(l->>''marque_id'','''') IS NOT NULL)', '(NULLIF(l->>''marque_id'','''') IS NOT NULL)');EXECUTE s;
END $$;
CREATE OR REPLACE FUNCTION interne.produit_identite_verifier() RETURNS trigger LANGUAGE plpgsql SET search_path=public AS $$ BEGIN
IF EXISTS(SELECT 1 FROM public.produits p WHERE p.id=NEW.id AND (coalesce(btrim(p.modele),'')='' OR p.marque_id IS NULL)) THEN RAISE EXCEPTION 'Modèle et marque à compléter' USING ERRCODE='23514'; END IF;
RETURN NULL; END $$;
ALTER TABLE public.produits DROP CONSTRAINT produits_nom_check;
ALTER TABLE public.produits ADD CONSTRAINT produits_nom_check CHECK(char_length(nom) BETWEEN 1 AND 101);
CREATE OR REPLACE FUNCTION interne.produit_nom_identite() RETURNS trigger LANGUAGE plpgsql SET search_path=public AS $$ DECLARE m text; BEGIN
IF NEW.marque_id IS NOT NULL AND coalesce(btrim(NEW.modele),'')<>'' THEN SELECT nom INTO m FROM public.marques WHERE id=NEW.marque_id; IF m IS NOT NULL THEN NEW.nom:=m||' '||btrim(NEW.modele); END IF; END IF;
RETURN NEW; END $$;
CREATE TRIGGER produit_nom_identite BEFORE INSERT OR UPDATE OF marque_id,modele ON public.produits FOR EACH ROW EXECUTE FUNCTION interne.produit_nom_identite();
CREATE OR REPLACE FUNCTION interne.marque_noms_actualiser() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$ BEGIN
UPDATE public.produits SET nom=NEW.nom||' '||btrim(modele) WHERE marque_id=NEW.id AND coalesce(btrim(modele),'')<>''; RETURN NEW; END $$;
CREATE TRIGGER marque_noms_actualiser AFTER UPDATE OF nom ON public.marques FOR EACH ROW WHEN(OLD.nom IS DISTINCT FROM NEW.nom) EXECUTE FUNCTION interne.marque_noms_actualiser();
REVOKE ALL ON FUNCTION interne.produit_nom_identite(),interne.marque_noms_actualiser() FROM PUBLIC,anon,authenticated;