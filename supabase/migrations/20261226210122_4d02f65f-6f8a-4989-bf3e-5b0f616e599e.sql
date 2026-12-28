DROP POLICY marques_lire ON public.marques;
REVOKE ALL ON public.marques FROM anon;
CREATE POLICY marques_lecture_admin ON public.marques FOR SELECT TO authenticated USING ((SELECT interne.est_admin()));