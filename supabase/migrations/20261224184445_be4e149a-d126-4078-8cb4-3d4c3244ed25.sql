-- ===== Anglais =====
ALTER TABLE public.textes
  ADD COLUMN en text NOT NULL DEFAULT '' CHECK (char_length(en) <= 500),
  ADD COLUMN en_depart text NOT NULL DEFAULT '' CHECK (char_length(en_depart) <= 500);

CREATE OR REPLACE FUNCTION public.textes_valeur_depart() RETURNS trigger
LANGUAGE plpgsql SET search_path = public AS $$
BEGIN
  IF btrim(COALESCE(NEW.fr, '')) = '' THEN NEW.fr := NEW.fr_depart; END IF;
  IF btrim(COALESCE(NEW.nl, '')) = '' THEN NEW.nl := NEW.nl_depart; END IF;
  IF btrim(COALESCE(NEW.en, '')) = '' THEN NEW.en := COALESCE(NEW.en_depart, ''); END IF;
  RETURN NEW;
END $$;
REVOKE EXECUTE ON FUNCTION public.textes_valeur_depart() FROM public, anon, authenticated;

ALTER TABLE public.categories
  ADD COLUMN nom_en text NOT NULL DEFAULT '' CHECK (char_length(nom_en) <= 30),
  ADD COLUMN mot_en text NOT NULL DEFAULT '' CHECK (char_length(mot_en) <= 40),
  ADD COLUMN pluriel_en text NOT NULL DEFAULT '' CHECK (char_length(pluriel_en) <= 40);

ALTER TABLE public.bulles
  ADD COLUMN titre_en text NOT NULL DEFAULT '' CHECK (char_length(titre_en) <= 30),
  ADD COLUMN sous_titre_en text NOT NULL DEFAULT '' CHECK (char_length(sous_titre_en) <= 50);

ALTER TABLE public.villes_retrait
  ADD COLUMN nom_nl text NOT NULL DEFAULT '' CHECK (char_length(nom_nl) <= 40),
  ADD COLUMN nom_en text NOT NULL DEFAULT '' CHECK (char_length(nom_en) <= 40);

-- ===== Numéro WhatsApp : format international, chiffres seulement, ou vide =====
ALTER TABLE public.reglages
  ADD CONSTRAINT reglages_numero_whatsapp_format CHECK (numero_whatsapp ~ '^([1-9][0-9]{7,14})?$');

-- ===== Commandes =====
ALTER TABLE public.commandes
  ADD COLUMN langue text NOT NULL DEFAULT 'fr' CHECK (langue IN ('fr', 'nl', 'en')),
  ADD COLUMN message text NOT NULL DEFAULT '' CHECK (char_length(message) <= 6000),
  ADD COLUMN origine text CHECK (char_length(origine) <= 64);
CREATE INDEX commandes_origine_idx ON public.commandes (origine, cree_le DESC);
COMMENT ON COLUMN public.commandes.origine IS 'Empreinte secrète de la connexion du client (jamais son adresse), pour limiter le nombre de commandes par heure.';
COMMENT ON COLUMN public.commandes.message IS 'Message WhatsApp écrit par le serveur au moment de la commande, dans la langue du client.';

-- Crée une commande en une seule opération. Réservée au serveur du site.
-- Le stock ne baisse pas ici : il baisse quand le propriétaire valide.
CREATE FUNCTION public.creer_commande(p_cle text, p_origine text, p_commande jsonb, p_articles jsonb, p_message text)
RETURNS TABLE (etat text, numero integer)
LANGUAGE plpgsql VOLATILE SECURITY DEFINER SET search_path = public AS $$
DECLARE
  v_numero integer;
  v_id uuid;
  v_code text := NULLIF(p_commande->>'code', '');
BEGIN
  -- Deux envois de la même commande attendent l'un derrière l'autre.
  PERFORM pg_advisory_xact_lock(hashtextextended(p_cle, 0));
  SELECT c.numero INTO v_numero FROM public.commandes c WHERE c.cle_unique = p_cle;
  IF FOUND THEN
    RETURN QUERY SELECT 'ok'::text, v_numero;
    RETURN;
  END IF;
  IF NOT interne.boutique_est_ouverte()
     OR NOT EXISTS (SELECT 1 FROM public.reglages r WHERE r.numero_whatsapp <> '') THEN
    RETURN QUERY SELECT 'ferme'::text, NULL::integer;
    RETURN;
  END IF;
  IF (SELECT count(*) FROM public.commandes c
      WHERE c.origine = p_origine AND c.cree_le > now() - interval '1 hour') >= 5 THEN
    RETURN QUERY SELECT 'trop'::text, NULL::integer;
    RETURN;
  END IF;
  -- Chaque article doit encore être visible, au même prix, avec assez de stock.
  IF jsonb_typeof(p_articles) <> 'array' OR jsonb_array_length(p_articles) = 0 OR EXISTS (
    SELECT 1
    FROM jsonb_to_recordset(p_articles) AS x(produit_id uuid, taille text, prix_centimes integer, quantite integer)
    LEFT JOIN public.produits p ON p.id = x.produit_id AND p.visible
    LEFT JOIN public.produit_stocks s ON s.produit_id = x.produit_id AND s.taille = x.taille
    WHERE p.id IS NULL OR p.prix_centimes <> x.prix_centimes OR x.quantite < 1
       OR COALESCE(s.quantite, 0) < x.quantite
  ) THEN
    RETURN QUERY SELECT 'change'::text, NULL::integer;
    RETURN;
  END IF;
  -- Une utilisation du code promo, sans dépasser sa limite.
  IF v_code IS NOT NULL THEN
    UPDATE public.codes_promo cp SET utilisations = cp.utilisations + 1
      WHERE cp.code = v_code AND cp.actif
        AND (cp.fin IS NULL OR cp.fin > now())
        AND (cp.max_utilisations IS NULL OR cp.utilisations < cp.max_utilisations);
    IF NOT FOUND THEN
      RETURN QUERY SELECT 'code'::text, NULL::integer;
      RETURN;
    END IF;
  END IF;
  v_numero := nextval('public.commandes_numero_seq');
  INSERT INTO public.commandes (numero, cle_unique, statut, prenom, mode, ville, "precision", langue,
      sous_total, remise_pack, pack_copie, code, code_copie, remise_code, total, message, origine)
    VALUES (v_numero, p_cle, 'a_valider', p_commande->>'prenom', p_commande->>'mode',
      NULLIF(p_commande->>'ville', ''), NULLIF(p_commande->>'precision', ''), p_commande->>'langue',
      (p_commande->>'sous_total')::integer, (p_commande->>'remise_pack')::integer,
      p_commande->'pack_copie', v_code, p_commande->'code_copie',
      (p_commande->>'remise_code')::integer, (p_commande->>'total')::integer,
      regexp_replace(p_message, '\{numero\}', v_numero::text), p_origine)
    RETURNING id INTO v_id;
  INSERT INTO public.commande_articles (commande_id, produit_id, nom, reference, taille, prix_centimes, quantite, photo)
    SELECT v_id, x.produit_id, x.nom, x.reference, x.taille, x.prix_centimes, x.quantite, x.photo
    FROM jsonb_to_recordset(p_articles)
      AS x(produit_id uuid, nom text, reference text, taille text, prix_centimes integer, quantite integer, photo text);
  RETURN QUERY SELECT 'ok'::text, v_numero;
END $$;
REVOKE EXECUTE ON FUNCTION public.creer_commande(text, text, jsonb, jsonb, text) FROM public, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.creer_commande(text, text, jsonb, jsonb, text) TO service_role;