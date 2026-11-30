-- Migration 3 (14/11/2026) : vrais comptes (Supabase Auth) et règles d'accès par rôle

-- 1. Lier chaque patient à un compte, et déclarer les médecins
alter table patients add column user_id uuid unique references auth.users(id) on delete set null;

create table medecins (
  user_id uuid primary key references auth.users(id) on delete cascade,
  nom text not null
);
alter table medecins enable row level security;

-- 2. Deux fonctions utilisées par les règles d'accès
create function public.est_medecin() returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from medecins where user_id = auth.uid());
$$;

create function public.mon_patient_id() returns uuid
language sql stable security definer set search_path = public as $$
  select id from patients where user_id = auth.uid();
$$;

revoke execute on function public.est_medecin() from anon, public;
revoke execute on function public.mon_patient_id() from anon, public;
grant execute on function public.est_medecin() to authenticated;
grant execute on function public.mon_patient_id() to authenticated;

-- 3. Supprimer les règles ouvertes du mode démo
drop policy "demo_lecture" on patients;
drop policy "demo_lecture" on bilans_labo;
drop policy "demo_lecture" on mesures_capteur;
drop policy "demo_lecture" on prescriptions;
drop policy "demo_lecture" on alertes;
drop policy "demo_ajout" on bilans_labo;
drop policy "demo_ajout" on mesures_capteur;
drop policy "demo_ajout" on alertes;
drop policy "demo_decision" on alertes;

-- 4. Nouvelles règles : le médecin voit tout, le patient seulement ses lignes
create policy "medecin_se_lit" on medecins for select to authenticated using (user_id = auth.uid());

create policy "lecture" on patients for select to authenticated
  using (est_medecin() or user_id = auth.uid());

create policy "lecture" on bilans_labo for select to authenticated
  using (est_medecin() or patient_id = mon_patient_id());
create policy "ajout_medecin" on bilans_labo for insert to authenticated
  with check (est_medecin());

create policy "lecture" on mesures_capteur for select to authenticated
  using (est_medecin() or patient_id = mon_patient_id());
create policy "ajout_patient" on mesures_capteur for insert to authenticated
  with check (patient_id = mon_patient_id());

create policy "lecture" on prescriptions for select to authenticated
  using (est_medecin() or patient_id = mon_patient_id());

-- Les alertes (interprétation clinique) sont réservées au médecin
create policy "lecture_medecin" on alertes for select to authenticated using (est_medecin());
create policy "ajout_medecin" on alertes for insert to authenticated with check (est_medecin());
create policy "decision_medecin" on alertes for update to authenticated
  using (est_medecin()) with check (est_medecin());
