DELETE FROM public.commandes WHERE prenom IN ('Essai compteur','Essai navigateur') AND statut='a_valider';
DELETE FROM public.compteur_commandes WHERE cree_le >= '2026-12-25 13:35:00+00' AND cree_le <= now();
DELETE FROM public.essais_code WHERE origine=repeat('e',64);
DELETE FROM public.codes_promo WHERE code='ESSAI5';
UPDATE public.reglages SET numero_whatsapp='' WHERE numero_whatsapp IN ('32470000000','32499111222');
DO $$ BEGIN IF NOT EXISTS(SELECT 1 FROM public.commandes) THEN PERFORM setval('public.commandes_numero_seq',1001,false); END IF; END $$;