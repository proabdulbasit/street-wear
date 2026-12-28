ALTER TABLE public.bulles
  ADD COLUMN titre_nl text NOT NULL DEFAULT '' CHECK (char_length(titre_nl) <= 30),
  ADD COLUMN sous_titre_nl text NOT NULL DEFAULT '' CHECK (char_length(sous_titre_nl) <= 50);

UPDATE public.bulles b SET titre_nl = c.nom_nl
  FROM public.categories c WHERE b.type = 'categorie' AND b.categorie_id = c.id AND b.titre = c.nom_fr;

ALTER TABLE public.bulle_photos
  ADD COLUMN largeur integer CHECK (largeur BETWEEN 1 AND 20000),
  ADD COLUMN hauteur integer CHECK (hauteur BETWEEN 1 AND 20000),
  ADD COLUMN ordre integer NOT NULL DEFAULT 0;

ALTER TABLE public.pack_lignes ADD COLUMN ordre integer NOT NULL DEFAULT 0;
UPDATE public.pack_lignes l SET ordre = c.ordre FROM public.categories c WHERE c.id = l.categorie_id;

INSERT INTO public.textes (cle, page, fr, nl, fr_depart, nl_depart)
SELECT t.cle, 'accueil', t.fr, t.nl, t.fr, t.nl FROM (VALUES
  ('accueil.promos', 'Promotions', 'Promoties'),
  ('accueil.categories', 'Catégories', 'Categorieën'),
  ('accueil.promo_precedente', 'Promo précédente', 'Vorige promo'),
  ('accueil.promo_suivante', 'Promo suivante', 'Volgende promo'),
  ('accueil.promo_numero', 'Promo {n} : {titre}', 'Promo {n}: {titre}')
) AS t(cle, fr, nl);