-- ===== Commandes : le site ne demande ni téléphone, ni code postal, ni adresse =====
ALTER TABLE public.commandes ALTER COLUMN telephone DROP NOT NULL;

COMMENT ON COLUMN public.codes_promo.valeur IS 'type euros : montant en euros entiers ; type pourcent : de 1 à 100';

-- ===== Essais de codes promo : pour empêcher de deviner un code =====
CREATE TABLE public.essais_code (
  id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  origine text NOT NULL CHECK (char_length(origine) BETWEEN 8 AND 64),
  cree_le timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX essais_code_origine_idx ON public.essais_code (origine, cree_le DESC);
CREATE INDEX essais_code_date_idx ON public.essais_code (cree_le);
GRANT SELECT ON public.essais_code TO authenticated;
GRANT ALL ON public.essais_code TO service_role;
ALTER TABLE public.essais_code ENABLE ROW LEVEL SECURITY;
CREATE POLICY essais_code_lecture_admin ON public.essais_code
  FOR SELECT TO authenticated USING ((SELECT interne.est_admin()));

-- Compte l'essai puis vérifie le code. Réservée au serveur : la liste des codes ne sort jamais.
-- Limites : 8 essais par quart d'heure pour une même origine, 200 pour tout le site.
CREATE FUNCTION public.essai_code_promo(p_origine text, p_code text)
RETURNS TABLE (etat text, code text, type text, valeur integer, cumul_pack boolean)
LANGUAGE plpgsql VOLATILE SECURITY DEFINER SET search_path = public AS $$
DECLARE
  v_origine integer;
  v_site integer;
  v_code public.codes_promo%ROWTYPE;
BEGIN
  DELETE FROM public.essais_code e WHERE e.cree_le < now() - interval '1 day';
  SELECT count(*) FILTER (WHERE e.origine = p_origine), count(*)
    INTO v_origine, v_site
    FROM public.essais_code e
    WHERE e.cree_le > now() - interval '15 minutes';
  IF v_origine >= 8 OR v_site >= 200 THEN
    RETURN QUERY SELECT 'trop'::text, NULL::text, NULL::text, NULL::integer, NULL::boolean;
    RETURN;
  END IF;
  INSERT INTO public.essais_code (origine) VALUES (p_origine);
  SELECT cp.* INTO v_code
    FROM public.codes_promo cp
    WHERE cp.code = upper(btrim(p_code))
      AND cp.actif
      AND (cp.fin IS NULL OR cp.fin > now())
      AND (cp.max_utilisations IS NULL OR cp.utilisations < cp.max_utilisations);
  IF NOT FOUND THEN
    RETURN QUERY SELECT 'inconnu'::text, NULL::text, NULL::text, NULL::integer, NULL::boolean;
    RETURN;
  END IF;
  RETURN QUERY SELECT 'ok'::text, v_code.code, v_code.type, v_code.valeur, v_code.cumul_pack;
END $$;
REVOKE EXECUTE ON FUNCTION public.essai_code_promo(text, text) FROM public, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.essai_code_promo(text, text) TO service_role;

-- ===== Textes de la page du panier et de la fenêtre de choix =====
INSERT INTO public.textes (cle, page, fr, nl, fr_depart, nl_depart)
SELECT t.cle, 'panier', t.fr, t.nl, t.fr, t.nl FROM (VALUES
  ('panier.titre', 'Ton panier', 'Je winkelmandje'),
  ('panier.fermer', 'Fermer le panier', 'Winkelmandje sluiten'),
  ('panier.vide.titre', 'Ton panier est vide', 'Je winkelmandje is leeg'),
  ('panier.vide.texte', 'Ajoute un article pour commander.', 'Voeg een artikel toe om te bestellen.'),
  ('panier.vide.bouton', 'Voir le catalogue', 'Bekijk de catalogus'),
  ('panier.erreur', 'Ton panier ne s''est pas chargé.', 'Je winkelmandje is niet geladen.'),
  ('panier.pointure', 'Pointure {taille}', 'Maat {taille}'),
  ('panier.taille', 'Taille {taille}', 'Maat {taille}'),
  ('panier.quantite', 'quantité {n}', 'aantal {n}'),
  ('panier.retirer', 'Retirer {nom}', '{nom} verwijderen'),
  ('panier.retire', '{nom} : retiré', '{nom}: verwijderd'),
  ('panier.annuler', 'Annuler', 'Ongedaan maken'),
  ('panier.vendu', 'Vient d''être vendu', 'Net verkocht'),
  ('panier.remplacer', 'Remplacer', 'Vervangen'),
  ('panier.prix_change', 'Nouveau prix : {prix} (avant {avant})', 'Nieuwe prijs: {prix} (was {avant})'),
  ('panier.prix_ok', 'OK', 'OK'),
  ('panier.pack_debut', '{accroche} {nom} · {prix}', '{accroche} {nom} · {prix}'),
  ('panier.pack_reste', 'Plus qu''{mot} pour le {nom}', 'Nog {mot} voor de {nom}'),
  ('panier.pack_complet', '{nom} ✓', '{nom} ✓'),
  ('panier.pack_choisir', 'Choisir', 'Kiezen'),
  ('panier.pack_rond', '{nom} : choisir', '{nom}: kiezen'),
  ('panier.pack_rond_ok', '{nom} : ajouté', '{nom}: toegevoegd'),
  ('panier.recuperer', 'Comment tu récupères ?', 'Hoe krijg je je bestelling?'),
  ('panier.retrait', 'Retrait', 'Afhalen'),
  ('panier.livraison', 'Livraison', 'Levering'),
  ('panier.retrait_note', 'Lieu exact et heure fixés sur WhatsApp.', 'Exacte plaats en uur spreken we af via WhatsApp.'),
  ('panier.livraison_note', 'Adresse, prix et heure de livraison fixés sur WhatsApp.', 'Adres, prijs en uur van de levering spreken we af via WhatsApp.'),
  ('panier.livraison_min', 'Livraison à partir de {n} articles.', 'Levering vanaf {n} artikelen.'),
  ('panier.nom', 'À quel nom ?', 'Op welke naam?'),
  ('panier.prenom', 'Ton prénom', 'Je voornaam'),
  ('panier.precision_ouvrir', 'Ajouter une précision', 'Een opmerking toevoegen'),
  ('panier.precision', 'Précision (facultatif)', 'Opmerking (optioneel)'),
  ('panier.precision_exemple', 'Exemple : dispo après 18h', 'Bijvoorbeeld: beschikbaar na 18u'),
  ('panier.code_ouvrir', 'Tu as un code promo ?', 'Heb je een promocode?'),
  ('panier.code', 'Code promo', 'Promocode'),
  ('panier.code_ok', 'OK', 'OK'),
  ('panier.code_retirer', 'Retirer le code promo', 'Promocode verwijderen'),
  ('panier.code_inconnu', 'Ce code n''existe pas ou n''est plus valable.', 'Deze code bestaat niet of is niet meer geldig.'),
  ('panier.code_trop', 'Trop d''essais. Réessaie dans quelques minutes.', 'Te veel pogingen. Probeer het over enkele minuten opnieuw.'),
  ('panier.code_erreur', 'Le code n''a pas pu être vérifié. Réessaie.', 'De code kon niet worden gecontroleerd. Probeer opnieuw.'),
  ('panier.code_sans_cumul', 'Ce code ne s''ajoute pas au {nom}. Tu gardes la remise du pack.', 'Deze code kan niet samen met de {nom}. Je houdt de korting van het pack.'),
  ('panier.code_ligne', 'Code {code}', 'Code {code}'),
  ('panier.commander', 'Commander', 'Bestellen'),
  ('panier.envoyer', 'Envoyer sur WhatsApp', 'Versturen via WhatsApp'),
  ('panier.choisis_ville', 'Choisis ta ville', 'Kies je stad'),
  ('panier.ecris_prenom', 'Écris ton prénom', 'Vul je voornaam in'),
  ('panier.ajouter_article', 'Ajouter un article', 'Een artikel toevoegen'),
  ('panier.remplace_epuise', 'Remplace l''article épuisé', 'Vervang het uitverkochte artikel'),
  ('panier.voir_prix', 'Vois le nouveau prix', 'Bekijk de nieuwe prijs'),
  ('panier.verification', 'On vérifie ton panier…', 'We controleren je winkelmandje…'),
  ('panier.stock_change', 'Le stock vient de changer. Vérifie ton panier.', 'De voorraad is net gewijzigd. Controleer je winkelmandje.'),
  ('panier.ajoute', '{nom} : ajouté', '{nom}: toegevoegd'),
  ('panier.derniere_piece', 'C''était la dernière pièce.', 'Dat was het laatste stuk.'),
  ('choix.titre', 'Choisis {mot}', 'Kies {mot}'),
  ('choix.fermer', 'Fermer', 'Sluiten'),
  ('choix.remplacer', 'Pour remplacer l''article épuisé', 'Om het uitverkochte artikel te vervangen'),
  ('choix.economie', '{prix} d''économie avec le {nom}', '{prix} korting met de {nom}'),
  ('choix.economie_max', 'Jusqu''à {prix} d''économie avec le {nom}', 'Tot {prix} korting met de {nom}'),
  ('choix.tous', 'Tous', 'Alle'),
  ('choix.toutes', 'Toutes', 'Alle'),
  ('choix.nombre', '{n} en stock', '{n} op voorraad'),
  ('choix.nombre_taille', '{n} en stock en {taille}', '{n} op voorraad in {taille}'),
  ('choix.rien', 'Rien en stock avec ces filtres. Essaie une autre taille.', 'Niets op voorraad met deze filters. Probeer een andere maat.'),
  ('choix.ajouter', 'Ajouter {nom}, {prix}', '{nom} toevoegen, {prix}'),
  ('choix.taille_titre', 'Choisir la taille', 'Kies de maat')
) AS t(cle, fr, nl)
ON CONFLICT (cle) DO NOTHING;