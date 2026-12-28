CREATE OR REPLACE FUNCTION interne.produit_identite_verifier() RETURNS trigger LANGUAGE plpgsql SET search_path=public AS $$ BEGIN
IF EXISTS(SELECT 1 FROM public.produits p JOIN public.categories c ON c.id=p.categorie_id WHERE p.id=NEW.id AND (coalesce(btrim(p.modele),'')='' OR (c.type_taille='pointures' AND p.marque_id IS NULL))) THEN RAISE EXCEPTION 'Modèle et marque à compléter' USING ERRCODE='23514'; END IF;
RETURN NULL; END $$;
CREATE CONSTRAINT TRIGGER produit_identite_verifier AFTER INSERT OR UPDATE OF modele,marque_id,categorie_id ON public.produits DEFERRABLE INITIALLY DEFERRED FOR EACH ROW EXECUTE FUNCTION interne.produit_identite_verifier();
DO $$ DECLARE d text; BEGIN SELECT pg_get_functiondef('public.commande_modifier(uuid,uuid,integer,jsonb,jsonb)'::regprocedure) INTO d;
d:=replace(d,'''nom'', CASE WHEN a.id IS NOT NULL THEN a.nom ELSE p.nom END','''nom'', CASE WHEN a.id IS NOT NULL THEN a.nom ELSE COALESCE(x.nom,p.nom) END');
d:=replace(d,'AS x(ligne_id uuid, produit_id uuid, taille text, quantite integer, ordre integer)','AS x(ligne_id uuid, produit_id uuid, taille text, quantite integer, ordre integer, nom text)'); EXECUTE d; END $$;