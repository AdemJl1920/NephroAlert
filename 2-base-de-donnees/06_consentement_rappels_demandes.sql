-- Migration 6 (27/11/2026)
-- 1. Consentement du patient (loi tunisienne 2004-63, RGPD) : une ligne par acceptation
create table if not exists public.consentements (
  id uuid primary key default gen_random_uuid(),
  patient_id uuid not null references public.patients(id) on delete cascade,
  version text not null default '1.0',
  accepte_le timestamptz not null default now()
);
alter table public.consentements enable row level security;
create policy lecture on public.consentements for select using (est_medecin() or patient_id = mon_patient_id());
create policy ajout_patient on public.consentements for insert with check (patient_id = mon_patient_id());

-- 2. Demandes du patient sur ses données (suppression) : enregistrées, traitées par l'équipe
create table if not exists public.demandes_donnees (
  id uuid primary key default gen_random_uuid(),
  patient_id uuid not null references public.patients(id) on delete cascade,
  type text not null check (type in ('suppression', 'rectification')),
  commentaire text,
  cree_le timestamptz not null default now(),
  statut text not null default 'recue' check (statut in ('recue', 'traitee'))
);
alter table public.demandes_donnees enable row level security;
create policy lecture on public.demandes_donnees for select using (est_medecin() or patient_id = mon_patient_id());
create policy ajout_patient on public.demandes_donnees for insert with check (patient_id = mon_patient_id());
create policy traitement_medecin on public.demandes_donnees for update using (est_medecin()) with check (est_medecin());

-- 3. Rappels envoyés par le médecin au patient (messages dans l'application ; SMS simulé)
create table if not exists public.rappels (
  id uuid primary key default gen_random_uuid(),
  patient_id uuid not null references public.patients(id) on delete cascade,
  type text not null check (type in ('bilan_retard', 'bilan_bientot', 'tension')),
  detail text,
  canal text not null default 'application' check (canal in ('application', 'sms', 'email')),
  envoye_le timestamptz not null default now(),
  lu_le timestamptz
);
alter table public.rappels enable row level security;
create policy lecture on public.rappels for select using (est_medecin() or patient_id = mon_patient_id());
create policy envoi_medecin on public.rappels for insert with check (est_medecin());
create policy lecture_patient on public.rappels for update using (patient_id = mon_patient_id()) with check (patient_id = mon_patient_id());

-- Le patient voit ses nouveaux messages en direct
alter publication supabase_realtime add table public.rappels;
