grant select on public.marques to anon, authenticated;
drop policy if exists "marques_lecture" on public.marques;
create policy "marques_lecture" on public.marques for select using (true);
revoke insert, update, delete, truncate on public.marques from anon;