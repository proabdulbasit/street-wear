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