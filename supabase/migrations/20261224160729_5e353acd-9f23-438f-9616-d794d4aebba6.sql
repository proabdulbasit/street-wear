-- ===== Admins =====
CREATE TABLE public.admins (
  user_id uuid PRIMARY KEY,
  cree_le timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT ON public.admins TO authenticated;
GRANT ALL ON public.admins TO service_role;
ALTER TABLE public.admins ENABLE ROW LEVEL SECURITY;

CREATE FUNCTION public.est_admin() RETURNS boolean
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT EXISTS (SELECT 1 FROM public.admins WHERE user_id = auth.uid())
$$;
REVOKE EXECUTE ON FUNCTION public.est_admin() FROM public, anon;
GRANT EXECUTE ON FUNCTION public.est_admin() TO authenticated, service_role;

CREATE POLICY admins_lecture_admin ON public.admins FOR SELECT TO authenticated
  USING ((SELECT public.est_admin()));

-- ===== Réglages (une seule ligne, privée) =====
CREATE TABLE public.reglages (
  id boolean PRIMARY KEY DEFAULT true CHECK (id),
  numero_whatsapp text NOT NULL DEFAULT '' CHECK (char_length(numero_whatsapp) <= 20),
  boutique_ouverte boolean NOT NULL DEFAULT true,
  photo_fermeture text,
  texte_fermeture text NOT NULL DEFAULT 'La boutique est fermée pour le moment. Reviens bientôt.' CHECK (char_length(texte_fermeture) <= 300)
);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.reglages TO authenticated;
GRANT ALL ON public.reglages TO service_role;
ALTER TABLE public.reglages ENABLE ROW LEVEL SECURITY;

CREATE FUNCTION public.boutique_est_ouverte() RETURNS boolean
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT COALESCE((SELECT boutique_ouverte FROM public.reglages LIMIT 1), true)
$$;
GRANT EXECUTE ON FUNCTION public.boutique_est_ouverte() TO anon, authenticated, service_role;

CREATE FUNCTION public.fermeture_publique()
RETURNS TABLE (boutique_ouverte boolean, photo_fermeture text, texte_fermeture text)
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT r.boutique_ouverte, r.photo_fermeture, r.texte_fermeture FROM public.reglages r LIMIT 1
$$;
GRANT EXECUTE ON FUNCTION public.fermeture_publique() TO anon, authenticated, service_role;

-- ===== Apparence (une seule ligne, publique) =====
CREATE TABLE public.apparence (
  id boolean PRIMARY KEY DEFAULT true CHECK (id),
  nom_site text NOT NULL DEFAULT 'Catalogue privé' CHECK (char_length(nom_site) BETWEEN 1 AND 40),
  description text NOT NULL DEFAULT 'Catalogue privé réservé à nos clients.' CHECK (char_length(description) <= 160),
  logo text,
  icone text,
  image_partage text,
  couleur_accent text NOT NULL DEFAULT '#dfff3f' CHECK (couleur_accent ~ '^#[0-9a-fA-F]{6}$'),
  couleur_noir text NOT NULL DEFAULT '#0c0c0d' CHECK (couleur_noir ~ '^#[0-9a-fA-F]{6}$'),
  couleur_fond text NOT NULL DEFAULT '#f3f3ed' CHECK (couleur_fond ~ '^#[0-9a-fA-F]{6}$'),
  langue_depart text NOT NULL DEFAULT 'fr' CHECK (langue_depart IN ('fr', 'nl')),
  bouton_langue boolean NOT NULL DEFAULT true,
  retrait_actif boolean NOT NULL DEFAULT true,
  livraison_active boolean NOT NULL DEFAULT true,
  livraison_min_articles integer NOT NULL DEFAULT 2 CHECK (livraison_min_articles >= 1),
  seuil_derniere integer NOT NULL DEFAULT 1 CHECK (seuil_derniere >= 0),
  message_fin_whatsapp text CHECK (char_length(message_fin_whatsapp) <= 300)
);

-- ===== Catégories =====
CREATE TABLE public.categories (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  nom_fr text NOT NULL CHECK (char_length(nom_fr) BETWEEN 1 AND 30),
  nom_nl text NOT NULL CHECK (char_length(nom_nl) BETWEEN 1 AND 30),
  mot_fr text NOT NULL DEFAULT '' CHECK (char_length(mot_fr) <= 40),
  mot_nl text NOT NULL DEFAULT '' CHECK (char_length(mot_nl) <= 40),
  prefixe text NOT NULL UNIQUE CHECK (prefixe ~ '^[A-Z]{2,4}$'),
  type_taille text NOT NULL CHECK (type_taille IN ('pointures', 'tailles', 'unique')),
  tailles text[] NOT NULL DEFAULT '{}',
  filtre_modele boolean NOT NULL DEFAULT false,
  conseil_taille boolean NOT NULL DEFAULT false,
  actif boolean NOT NULL DEFAULT true,
  ordre integer NOT NULL DEFAULT 0
);

CREATE TABLE public.compteurs_reference (
  prefixe text PRIMARY KEY,
  dernier integer NOT NULL DEFAULT 0
);
GRANT ALL ON public.compteurs_reference TO service_role;
ALTER TABLE public.compteurs_reference ENABLE ROW LEVEL SECURITY;

-- ===== Textes =====
CREATE TABLE public.textes (
  cle text PRIMARY KEY CHECK (char_length(cle) BETWEEN 1 AND 80),
  page text NOT NULL DEFAULT 'general' CHECK (char_length(page) <= 40),
  fr text NOT NULL CHECK (char_length(fr) <= 500),
  nl text NOT NULL CHECK (char_length(nl) <= 500),
  fr_depart text NOT NULL CHECK (char_length(fr_depart) BETWEEN 1 AND 500),
  nl_depart text NOT NULL CHECK (char_length(nl_depart) BETWEEN 1 AND 500)
);
CREATE INDEX textes_page_idx ON public.textes (page);

CREATE FUNCTION public.textes_valeur_depart() RETURNS trigger
LANGUAGE plpgsql SET search_path = public AS $$
BEGIN
  IF btrim(COALESCE(NEW.fr, '')) = '' THEN NEW.fr := NEW.fr_depart; END IF;
  IF btrim(COALESCE(NEW.nl, '')) = '' THEN NEW.nl := NEW.nl_depart; END IF;
  RETURN NEW;
END $$;
REVOKE EXECUTE ON FUNCTION public.textes_valeur_depart() FROM public, anon, authenticated;
CREATE TRIGGER textes_valeur_depart BEFORE INSERT OR UPDATE ON public.textes
  FOR EACH ROW EXECUTE FUNCTION public.textes_valeur_depart();

-- ===== Produits =====
CREATE TABLE public.produits (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  reference text NOT NULL UNIQUE,
  nom text NOT NULL CHECK (char_length(nom) BETWEEN 1 AND 60),
  categorie_id uuid NOT NULL REFERENCES public.categories(id) ON DELETE RESTRICT,
  modele text CHECK (char_length(modele) <= 40),
  prix_centimes integer NOT NULL CHECK (prix_centimes >= 0),
  conseil_pointure text CHECK (char_length(conseil_pointure) <= 120),
  visible boolean NOT NULL DEFAULT false,
  ordre integer NOT NULL DEFAULT 0,
  cree_le timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX produits_categorie_idx ON public.produits (categorie_id, ordre);

CREATE FUNCTION public.produits_reference() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
  v_prefixe text;
  v_numero integer;
BEGIN
  IF NEW.reference IS NULL OR btrim(NEW.reference) = '' THEN
    SELECT prefixe INTO v_prefixe FROM public.categories WHERE id = NEW.categorie_id;
    IF v_prefixe IS NULL THEN RAISE EXCEPTION 'Catégorie introuvable'; END IF;
    INSERT INTO public.compteurs_reference (prefixe, dernier) VALUES (v_prefixe, 1)
      ON CONFLICT (prefixe) DO UPDATE SET dernier = public.compteurs_reference.dernier + 1
      RETURNING dernier INTO v_numero;
    NEW.reference := v_prefixe || '-' || lpad(v_numero::text, 3, '0');
  END IF;
  RETURN NEW;
END $$;
REVOKE EXECUTE ON FUNCTION public.produits_reference() FROM public, anon, authenticated;
CREATE TRIGGER produits_reference BEFORE INSERT ON public.produits
  FOR EACH ROW EXECUTE FUNCTION public.produits_reference();

CREATE TABLE public.produit_photos (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  produit_id uuid NOT NULL REFERENCES public.produits(id) ON DELETE CASCADE,
  chemin text NOT NULL CHECK (char_length(chemin) BETWEEN 1 AND 200),
  ordre integer NOT NULL DEFAULT 0
);
CREATE INDEX produit_photos_produit_idx ON public.produit_photos (produit_id, ordre);

CREATE TABLE public.produit_stocks (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  produit_id uuid NOT NULL REFERENCES public.produits(id) ON DELETE CASCADE,
  taille text NOT NULL CHECK (char_length(taille) BETWEEN 1 AND 10),
  quantite integer NOT NULL DEFAULT 0 CHECK (quantite >= 0),
  UNIQUE (produit_id, taille)
);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.produit_stocks TO authenticated;
GRANT ALL ON public.produit_stocks TO service_role;
ALTER TABLE public.produit_stocks ENABLE ROW LEVEL SECURITY;

CREATE FUNCTION public.produit_stocks_taille_valide() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE v_tailles text[];
BEGIN
  SELECT c.tailles INTO v_tailles FROM public.produits p
    JOIN public.categories c ON c.id = p.categorie_id WHERE p.id = NEW.produit_id;
  IF NOT (NEW.taille = ANY (COALESCE(v_tailles, '{}'))) THEN
    RAISE EXCEPTION 'Taille % non proposée pour cette catégorie', NEW.taille;
  END IF;
  RETURN NEW;
END $$;
REVOKE EXECUTE ON FUNCTION public.produit_stocks_taille_valide() FROM public, anon, authenticated;
CREATE TRIGGER produit_stocks_taille_valide BEFORE INSERT OR UPDATE OF taille, produit_id ON public.produit_stocks
  FOR EACH ROW EXECUTE FUNCTION public.produit_stocks_taille_valide();

CREATE FUNCTION public.stocks_publics(p_produits uuid[] DEFAULT NULL)
RETURNS TABLE (produit_id uuid, taille text, quantite integer)
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT s.produit_id, s.taille, LEAST(s.quantite, 5)
  FROM public.produit_stocks s
  JOIN public.produits p ON p.id = s.produit_id
  WHERE p.visible
    AND public.boutique_est_ouverte()
    AND (p_produits IS NULL OR s.produit_id = ANY (p_produits))
$$;
GRANT EXECUTE ON FUNCTION public.stocks_publics(uuid[]) TO anon, authenticated, service_role;

-- ===== Packs =====
CREATE TABLE public.packs (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  nom text NOT NULL CHECK (char_length(nom) BETWEEN 1 AND 30),
  accroche text NOT NULL DEFAULT '' CHECK (char_length(accroche) <= 40),
  prix_centimes integer NOT NULL CHECK (prix_centimes >= 0),
  actif boolean NOT NULL DEFAULT true,
  debut timestamptz,
  fin timestamptz,
  afficher_bulle boolean NOT NULL DEFAULT true,
  afficher_panier boolean NOT NULL DEFAULT true,
  ordre integer NOT NULL DEFAULT 0
);

CREATE TABLE public.pack_lignes (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  pack_id uuid NOT NULL REFERENCES public.packs(id) ON DELETE CASCADE,
  categorie_id uuid NOT NULL REFERENCES public.categories(id) ON DELETE CASCADE,
  quantite integer NOT NULL DEFAULT 1 CHECK (quantite >= 1),
  produits_autorises uuid[] NOT NULL DEFAULT '{}'
);
CREATE INDEX pack_lignes_pack_idx ON public.pack_lignes (pack_id);
CREATE INDEX pack_lignes_categorie_idx ON public.pack_lignes (categorie_id);

-- ===== Bulles =====
CREATE TABLE public.bulles (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  type text NOT NULL CHECK (type IN ('promo', 'categorie')),
  pack_id uuid REFERENCES public.packs(id) ON DELETE SET NULL,
  categorie_id uuid REFERENCES public.categories(id) ON DELETE CASCADE,
  titre text NOT NULL CHECK (char_length(titre) BETWEEN 1 AND 30),
  sous_titre text CHECK (char_length(sous_titre) <= 50),
  prix_centimes integer CHECK (prix_centimes >= 0),
  couleur text NOT NULL DEFAULT 'noir' CHECK (couleur IN ('jaune_fluo', 'bleu_nuit', 'bordeaux', 'vert', 'violet', 'noir', 'sable')),
  type_photo text NOT NULL DEFAULT 'sans_fond' CHECK (type_photo IN ('decor', 'sans_fond')),
  lien text CHECK (char_length(lien) <= 200),
  actif boolean NOT NULL DEFAULT true,
  ordre integer NOT NULL DEFAULT 0
);
CREATE INDEX bulles_pack_idx ON public.bulles (pack_id);
CREATE INDEX bulles_categorie_idx ON public.bulles (categorie_id);

CREATE TABLE public.bulle_photos (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  bulle_id uuid NOT NULL REFERENCES public.bulles(id) ON DELETE CASCADE,
  chemin text NOT NULL CHECK (char_length(chemin) BETWEEN 1 AND 200),
  place text NOT NULL DEFAULT 'devant' CHECK (place IN ('gauche', 'droite', 'devant')),
  centre_x numeric NOT NULL DEFAULT 50 CHECK (centre_x BETWEEN 0 AND 100),
  centre_y numeric NOT NULL DEFAULT 50 CHECK (centre_y BETWEEN 0 AND 100),
  zoom numeric NOT NULL DEFAULT 1 CHECK (zoom BETWEEN 0.5 AND 3)
);
CREATE INDEX bulle_photos_bulle_idx ON public.bulle_photos (bulle_id);

CREATE FUNCTION public.bulle_photos_maximum() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
  v_type text;
  v_nombre integer;
BEGIN
  SELECT type_photo INTO v_type FROM public.bulles WHERE id = NEW.bulle_id FOR UPDATE;
  SELECT count(*) INTO v_nombre FROM public.bulle_photos WHERE bulle_id = NEW.bulle_id AND id <> NEW.id;
  IF v_nombre >= (CASE WHEN v_type = 'decor' THEN 1 ELSE 3 END) THEN
    RAISE EXCEPTION 'Nombre maximum de photos atteint pour cette bulle';
  END IF;
  RETURN NEW;
END $$;
REVOKE EXECUTE ON FUNCTION public.bulle_photos_maximum() FROM public, anon, authenticated;
CREATE TRIGGER bulle_photos_maximum BEFORE INSERT OR UPDATE OF bulle_id ON public.bulle_photos
  FOR EACH ROW EXECUTE FUNCTION public.bulle_photos_maximum();

-- ===== Codes promo (privés) =====
CREATE TABLE public.codes_promo (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  code text NOT NULL UNIQUE CHECK (code ~ '^[A-Z0-9]{3,20}$'),
  type text NOT NULL CHECK (type IN ('euros', 'pourcent')),
  valeur integer NOT NULL CHECK (valeur > 0),
  cumul_pack boolean NOT NULL DEFAULT false,
  fin timestamptz,
  max_utilisations integer CHECK (max_utilisations >= 1),
  utilisations integer NOT NULL DEFAULT 0 CHECK (utilisations >= 0),
  actif boolean NOT NULL DEFAULT true,
  CHECK (type <> 'pourcent' OR valeur <= 100)
);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.codes_promo TO authenticated;
GRANT ALL ON public.codes_promo TO service_role;
ALTER TABLE public.codes_promo ENABLE ROW LEVEL SECURITY;

CREATE FUNCTION public.codes_promo_majuscules() RETURNS trigger
LANGUAGE plpgsql SET search_path = public AS $$
BEGIN
  NEW.code := upper(btrim(NEW.code));
  RETURN NEW;
END $$;
REVOKE EXECUTE ON FUNCTION public.codes_promo_majuscules() FROM public, anon, authenticated;
CREATE TRIGGER codes_promo_majuscules BEFORE INSERT OR UPDATE OF code ON public.codes_promo
  FOR EACH ROW EXECUTE FUNCTION public.codes_promo_majuscules();

-- ===== Villes de retrait =====
CREATE TABLE public.villes_retrait (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  nom text NOT NULL CHECK (char_length(nom) BETWEEN 1 AND 40),
  actif boolean NOT NULL DEFAULT true,
  ordre integer NOT NULL DEFAULT 0
);

-- ===== Commandes (privées) =====
CREATE SEQUENCE public.commandes_numero_seq START WITH 1001;
GRANT USAGE, SELECT ON SEQUENCE public.commandes_numero_seq TO service_role;

CREATE TABLE public.commandes (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  numero integer NOT NULL UNIQUE DEFAULT nextval('public.commandes_numero_seq'),
  cle_unique text NOT NULL UNIQUE CHECK (char_length(cle_unique) BETWEEN 8 AND 80),
  statut text NOT NULL DEFAULT 'a_valider' CHECK (statut IN ('a_valider', 'validee', 'livree', 'refusee', 'annulee')),
  prenom text NOT NULL CHECK (char_length(prenom) BETWEEN 1 AND 40),
  telephone text NOT NULL CHECK (char_length(telephone) BETWEEN 6 AND 20),
  mode text NOT NULL CHECK (mode IN ('retrait', 'livraison')),
  ville text CHECK (char_length(ville) <= 60),
  code_postal text CHECK (char_length(code_postal) <= 10),
  adresse text CHECK (char_length(adresse) <= 200),
  "precision" text CHECK (char_length("precision") <= 200),
  sous_total integer NOT NULL CHECK (sous_total >= 0),
  remise_pack integer NOT NULL DEFAULT 0 CHECK (remise_pack >= 0),
  pack_copie jsonb,
  code text,
  code_copie jsonb,
  remise_code integer NOT NULL DEFAULT 0 CHECK (remise_code >= 0),
  total integer NOT NULL CHECK (total >= 0),
  cree_le timestamptz NOT NULL DEFAULT now(),
  validee_le timestamptz
);
ALTER SEQUENCE public.commandes_numero_seq OWNED BY public.commandes.numero;
CREATE INDEX commandes_statut_idx ON public.commandes (statut, cree_le DESC);
GRANT SELECT, UPDATE, DELETE ON public.commandes TO authenticated;
GRANT ALL ON public.commandes TO service_role;
ALTER TABLE public.commandes ENABLE ROW LEVEL SECURITY;

CREATE TABLE public.commande_articles (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  commande_id uuid NOT NULL REFERENCES public.commandes(id) ON DELETE CASCADE,
  produit_id uuid REFERENCES public.produits(id) ON DELETE SET NULL,
  nom text NOT NULL,
  reference text NOT NULL,
  taille text NOT NULL,
  prix_centimes integer NOT NULL CHECK (prix_centimes >= 0),
  quantite integer NOT NULL DEFAULT 1 CHECK (quantite >= 1),
  photo text
);
CREATE INDEX commande_articles_commande_idx ON public.commande_articles (commande_id);
CREATE INDEX commande_articles_produit_idx ON public.commande_articles (produit_id);
CREATE INDEX commande_articles_photo_idx ON public.commande_articles (photo);
GRANT SELECT, UPDATE, DELETE ON public.commande_articles TO authenticated;
GRANT ALL ON public.commande_articles TO service_role;
ALTER TABLE public.commande_articles ENABLE ROW LEVEL SECURITY;

-- ===== Droits des tables lisibles par le visiteur =====
GRANT SELECT ON public.apparence, public.categories, public.textes, public.produits, public.produit_photos,
  public.packs, public.pack_lignes, public.bulles, public.bulle_photos, public.villes_retrait TO anon;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.apparence, public.categories, public.textes, public.produits, public.produit_photos,
  public.packs, public.pack_lignes, public.bulles, public.bulle_photos, public.villes_retrait TO authenticated;
GRANT ALL ON public.apparence, public.categories, public.textes, public.produits, public.produit_photos,
  public.packs, public.pack_lignes, public.bulles, public.bulle_photos, public.villes_retrait TO service_role;

ALTER TABLE public.apparence ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.categories ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.textes ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.produits ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.produit_photos ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.packs ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.pack_lignes ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.bulles ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.bulle_photos ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.villes_retrait ENABLE ROW LEVEL SECURITY;

DO $$
DECLARE r record;
BEGIN
  FOR r IN SELECT * FROM (VALUES
    ('apparence', 'true'),
    ('textes', 'true'),
    ('categories', 'actif AND (SELECT public.boutique_est_ouverte())'),
    ('produits', 'visible AND (SELECT public.boutique_est_ouverte())'),
    ('produit_photos', '(SELECT public.boutique_est_ouverte()) AND EXISTS (SELECT 1 FROM public.produits p WHERE p.id = produit_photos.produit_id AND p.visible)'),
    ('packs', 'actif AND (SELECT public.boutique_est_ouverte()) AND (debut IS NULL OR debut <= now()) AND (fin IS NULL OR fin > now())'),
    ('pack_lignes', '(SELECT public.boutique_est_ouverte()) AND EXISTS (SELECT 1 FROM public.packs k WHERE k.id = pack_lignes.pack_id AND k.actif AND (k.debut IS NULL OR k.debut <= now()) AND (k.fin IS NULL OR k.fin > now()))'),
    ('bulles', 'actif AND (SELECT public.boutique_est_ouverte())'),
    ('bulle_photos', '(SELECT public.boutique_est_ouverte()) AND EXISTS (SELECT 1 FROM public.bulles b WHERE b.id = bulle_photos.bulle_id AND b.actif)'),
    ('villes_retrait', 'actif AND (SELECT public.boutique_est_ouverte())')
  ) AS t(tbl, cond) LOOP
    EXECUTE format('CREATE POLICY %I ON public.%I FOR SELECT TO anon USING (%s)', r.tbl || '_lecture_visiteur', r.tbl, r.cond);
    EXECUTE format('CREATE POLICY %I ON public.%I FOR SELECT TO authenticated USING ((%s) OR (SELECT public.est_admin()))', r.tbl || '_lecture_connecte', r.tbl, r.cond);
    EXECUTE format('CREATE POLICY %I ON public.%I FOR INSERT TO authenticated WITH CHECK ((SELECT public.est_admin()))', r.tbl || '_ajout_admin', r.tbl);
    EXECUTE format('CREATE POLICY %I ON public.%I FOR UPDATE TO authenticated USING ((SELECT public.est_admin())) WITH CHECK ((SELECT public.est_admin()))', r.tbl || '_modif_admin', r.tbl);
    EXECUTE format('CREATE POLICY %I ON public.%I FOR DELETE TO authenticated USING ((SELECT public.est_admin()))', r.tbl || '_suppr_admin', r.tbl);
  END LOOP;

  FOR r IN SELECT * FROM (VALUES ('produit_stocks'), ('codes_promo'), ('reglages')) AS t(tbl) LOOP
    EXECUTE format('CREATE POLICY %I ON public.%I FOR SELECT TO authenticated USING ((SELECT public.est_admin()))', r.tbl || '_lecture_admin', r.tbl);
    EXECUTE format('CREATE POLICY %I ON public.%I FOR INSERT TO authenticated WITH CHECK ((SELECT public.est_admin()))', r.tbl || '_ajout_admin', r.tbl);
    EXECUTE format('CREATE POLICY %I ON public.%I FOR UPDATE TO authenticated USING ((SELECT public.est_admin())) WITH CHECK ((SELECT public.est_admin()))', r.tbl || '_modif_admin', r.tbl);
    EXECUTE format('CREATE POLICY %I ON public.%I FOR DELETE TO authenticated USING ((SELECT public.est_admin()))', r.tbl || '_suppr_admin', r.tbl);
  END LOOP;

  FOR r IN SELECT * FROM (VALUES ('commandes'), ('commande_articles')) AS t(tbl) LOOP
    EXECUTE format('CREATE POLICY %I ON public.%I FOR SELECT TO authenticated USING ((SELECT public.est_admin()))', r.tbl || '_lecture_admin', r.tbl);
    EXECUTE format('CREATE POLICY %I ON public.%I FOR UPDATE TO authenticated USING ((SELECT public.est_admin())) WITH CHECK ((SELECT public.est_admin()))', r.tbl || '_modif_admin', r.tbl);
    EXECUTE format('CREATE POLICY %I ON public.%I FOR DELETE TO authenticated USING ((SELECT public.est_admin()))', r.tbl || '_suppr_admin', r.tbl);
  END LOOP;
END $$;

-- ===== Stockage des photos =====
CREATE FUNCTION public.photo_dans_commande(p_nom text) RETURNS boolean
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT EXISTS (
    SELECT 1 FROM public.commande_articles a
    WHERE a.photo IS NOT NULL AND a.photo <> '' AND left(p_nom, char_length(a.photo)) = a.photo
  )
$$;
REVOKE EXECUTE ON FUNCTION public.photo_dans_commande(text) FROM public, anon;
GRANT EXECUTE ON FUNCTION public.photo_dans_commande(text) TO authenticated, service_role;

CREATE POLICY photos_lecture_admin ON storage.objects FOR SELECT TO authenticated
  USING (bucket_id = 'photos' AND (SELECT public.est_admin()));
CREATE POLICY photos_ajout_admin ON storage.objects FOR INSERT TO authenticated
  WITH CHECK (bucket_id = 'photos' AND (SELECT public.est_admin()));
CREATE POLICY photos_modif_admin ON storage.objects FOR UPDATE TO authenticated
  USING (bucket_id = 'photos' AND (SELECT public.est_admin()))
  WITH CHECK (bucket_id = 'photos' AND (SELECT public.est_admin()));
CREATE POLICY photos_suppr_admin ON storage.objects FOR DELETE TO authenticated
  USING (bucket_id = 'photos' AND (SELECT public.est_admin()) AND NOT public.photo_dans_commande(name));

-- ===== Retrait explicite des droits par défaut =====
REVOKE ALL ON public.commandes, public.commande_articles, public.codes_promo, public.admins, public.reglages,
  public.produit_stocks, public.compteurs_reference FROM anon;
REVOKE ALL ON public.compteurs_reference FROM authenticated;
REVOKE ALL ON public.admins FROM authenticated;
GRANT SELECT ON public.admins TO authenticated;
REVOKE INSERT, TRUNCATE, REFERENCES, TRIGGER ON public.commandes, public.commande_articles FROM authenticated;
REVOKE TRUNCATE, REFERENCES, TRIGGER ON public.codes_promo, public.reglages, public.produit_stocks FROM authenticated;
REVOKE INSERT, UPDATE, DELETE, TRUNCATE, REFERENCES, TRIGGER ON public.apparence, public.categories, public.textes, public.produits,
  public.produit_photos, public.packs, public.pack_lignes, public.bulles, public.bulle_photos, public.villes_retrait FROM anon;
REVOKE TRUNCATE, REFERENCES, TRIGGER ON public.apparence, public.categories, public.textes, public.produits,
  public.produit_photos, public.packs, public.pack_lignes, public.bulles, public.bulle_photos, public.villes_retrait FROM authenticated;
REVOKE ALL ON SEQUENCE public.commandes_numero_seq FROM anon, authenticated;

-- ===== Données de départ =====
INSERT INTO public.reglages (id) VALUES (true);
INSERT INTO public.apparence (id) VALUES (true);

INSERT INTO public.villes_retrait (nom, ordre) VALUES ('Bruxelles', 1), ('Anvers', 2);

INSERT INTO public.categories (id, nom_fr, nom_nl, mot_fr, mot_nl, prefixe, type_taille, tailles, filtre_modele, conseil_taille, ordre) VALUES
  ('00000000-0000-4000-8000-000000000001', 'Chaussures', 'Schoenen', 'une paire', 'een paar', 'CH', 'pointures', ARRAY['36','37','38','39','40','41','42','43','44','45'], true, true, 1),
  ('00000000-0000-4000-8000-000000000002', 'Sacs', 'Tassen', 'un sac', 'een tas', 'SA', 'unique', ARRAY['UNIQUE'], false, false, 2),
  ('00000000-0000-4000-8000-000000000003', 'Vêtements', 'Kleding', 'un vêtement', 'een kledingstuk', 'VE', 'tailles', ARRAY['S','M','L','XL'], false, false, 3);

INSERT INTO public.packs (id, nom, accroche, prix_centimes, actif, ordre) VALUES
  ('00000000-0000-4000-8000-000000000010', 'PACK FOLIE', 'Profite du', 12000, true, 1);
INSERT INTO public.pack_lignes (pack_id, categorie_id, quantite) VALUES
  ('00000000-0000-4000-8000-000000000010', '00000000-0000-4000-8000-000000000001', 1),
  ('00000000-0000-4000-8000-000000000010', '00000000-0000-4000-8000-000000000002', 1),
  ('00000000-0000-4000-8000-000000000010', '00000000-0000-4000-8000-000000000003', 1);

INSERT INTO public.bulles (type, pack_id, categorie_id, titre, sous_titre, prix_centimes, couleur, ordre) VALUES
  ('promo', '00000000-0000-4000-8000-000000000010', NULL, 'PACK FOLIE', 'Paire + sac + tracksuit', 12000, 'jaune_fluo', 1),
  ('categorie', NULL, '00000000-0000-4000-8000-000000000001', 'Chaussures', NULL, NULL, 'bleu_nuit', 2),
  ('categorie', NULL, '00000000-0000-4000-8000-000000000002', 'Sacs', NULL, NULL, 'bordeaux', 3),
  ('categorie', NULL, '00000000-0000-4000-8000-000000000003', 'Vêtements', NULL, NULL, 'vert', 4);

INSERT INTO public.produits (id, nom, categorie_id, modele, prix_centimes, visible, ordre) VALUES
  ('00000000-0000-4000-8000-000000000101', 'Exemple – Basket blanche basse', '00000000-0000-4000-8000-000000000001', 'Basse', 5500, true, 1),
  ('00000000-0000-4000-8000-000000000102', 'Exemple – Basket noire montante', '00000000-0000-4000-8000-000000000001', 'Montante', 6500, true, 2),
  ('00000000-0000-4000-8000-000000000103', 'Exemple – Sac bandoulière noir', '00000000-0000-4000-8000-000000000002', NULL, 4500, true, 1),
  ('00000000-0000-4000-8000-000000000104', 'Exemple – Sac à main beige', '00000000-0000-4000-8000-000000000002', NULL, 5000, true, 2),
  ('00000000-0000-4000-8000-000000000105', 'Exemple – Survêtement gris', '00000000-0000-4000-8000-000000000003', NULL, 6000, true, 1),
  ('00000000-0000-4000-8000-000000000106', 'Exemple – Survêtement noir', '00000000-0000-4000-8000-000000000003', NULL, 6000, true, 2);

INSERT INTO public.produit_stocks (produit_id, taille, quantite) VALUES
  ('00000000-0000-4000-8000-000000000101', '38', 2), ('00000000-0000-4000-8000-000000000101', '39', 12),
  ('00000000-0000-4000-8000-000000000101', '40', 4), ('00000000-0000-4000-8000-000000000101', '41', 1),
  ('00000000-0000-4000-8000-000000000102', '40', 3), ('00000000-0000-4000-8000-000000000102', '41', 6),
  ('00000000-0000-4000-8000-000000000102', '42', 0), ('00000000-0000-4000-8000-000000000102', '43', 2),
  ('00000000-0000-4000-8000-000000000103', 'UNIQUE', 8),
  ('00000000-0000-4000-8000-000000000104', 'UNIQUE', 1),
  ('00000000-0000-4000-8000-000000000105', 'S', 3), ('00000000-0000-4000-8000-000000000105', 'M', 5),
  ('00000000-0000-4000-8000-000000000105', 'L', 7), ('00000000-0000-4000-8000-000000000105', 'XL', 2),
  ('00000000-0000-4000-8000-000000000106', 'S', 0), ('00000000-0000-4000-8000-000000000106', 'M', 4),
  ('00000000-0000-4000-8000-000000000106', 'L', 4), ('00000000-0000-4000-8000-000000000106', 'XL', 1);
