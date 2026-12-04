-- 08_suivi_patient_lot_b.sql : le suivi à domicile (lot B)
-- À exécuter UNE fois dans Supabase : SQL Editor > New query > coller > Run.
-- Ce fichier peut être relancé sans erreur (if not exists / drop policy if exists).
--
-- Ce qu'il ajoute :
--   1. le poids dans les mesures du patient (la glycémie existe déjà)
--   2. les moments de prise de chaque médicament (matin, midi, soir)
--   3. la table « prises » : le patient coche « pris » ou « oublié » (observance)
--   4. la table « questionnaires » : 6 questions oui/non sur les symptômes, chaque semaine
--   5. la table « seuils » : les cibles propres à chaque patient, réglées par le médecin
--
-- Règles de sécurité (RLS), comme dans 03 et 06 :
--   - le patient lit et écrit seulement SES lignes (mon_patient_id())
--   - le médecin lit tout (est_medecin())
--   - seuls les médecins règlent les seuils

-- ---------- 1. Le poids ----------
alter table public.mesures_capteur add column if not exists poids numeric
  check (poids is null or poids between 20 and 300);

-- ---------- 2. Les moments de prise des médicaments ----------
-- Un tableau de mots : {matin}, {matin,soir}… Vide = un rappel le matin par défaut (géré dans l'application).
alter table public.prescriptions add column if not exists moments text[] not null default '{}'
  check (moments <@ array['matin', 'midi', 'soir']::text[]);

-- ---------- 3. Les prises (observance) ----------
create table if not exists public.prises (
  id uuid primary key default gen_random_uuid(),
  patient_id uuid not null references public.patients(id) on delete cascade,
  prescription_id uuid not null references public.prescriptions(id) on delete cascade,
  jour date not null default current_date,
  moment text not null check (moment in ('matin', 'midi', 'soir')),
  statut text not null check (statut in ('pris', 'oublie')),
  note_le timestamptz not null default now(),
  unique (prescription_id, jour, moment)   -- une seule réponse par médicament, par jour et par moment
);
alter table public.prises enable row level security;
drop policy if exists lecture on public.prises;
drop policy if exists ajout_patient on public.prises;
drop policy if exists correction_patient on public.prises;
create policy lecture on public.prises for select to authenticated
  using (est_medecin() or patient_id = mon_patient_id());
create policy ajout_patient on public.prises for insert to authenticated
  with check (patient_id = mon_patient_id());
-- Le patient peut corriger sa réponse (il avait coché « oublié » puis l'a pris)
create policy correction_patient on public.prises for update to authenticated
  using (patient_id = mon_patient_id()) with check (patient_id = mon_patient_id());

-- ---------- 4. Le questionnaire de symptômes ----------
create table if not exists public.questionnaires (
  id uuid primary key default gen_random_uuid(),
  patient_id uuid not null references public.patients(id) on delete cascade,
  rempli_le timestamptz not null default now(),
  oedemes boolean not null,              -- jambes ou chevilles gonflées
  urines_mousseuses boolean not null,
  urines_rares boolean not null,         -- urine beaucoup moins que d'habitude
  fatigue boolean not null,              -- fatigue inhabituelle
  essoufflement boolean not null,
  ains_sans_ordonnance boolean not null  -- anti-inflammatoire pris sans ordonnance
);
alter table public.questionnaires enable row level security;
drop policy if exists lecture on public.questionnaires;
drop policy if exists ajout_patient on public.questionnaires;
create policy lecture on public.questionnaires for select to authenticated
  using (est_medecin() or patient_id = mon_patient_id());
create policy ajout_patient on public.questionnaires for insert to authenticated
  with check (patient_id = mon_patient_id());
-- Pas de modification ni de suppression : une réponse envoyée reste telle quelle (traçabilité)

-- ---------- 5. Les seuils propres à chaque patient ----------
-- Une ligne par patient, seulement si le médecin a changé les cibles.
-- Sans ligne, l'application garde les valeurs par défaut (seuilsDefaut.json).
create table if not exists public.seuils (
  patient_id uuid primary key references public.patients(id) on delete cascade,
  systolique_max int not null check (systolique_max between 100 and 180),
  diastolique_max int not null check (diastolique_max between 60 and 110),
  glycemie_max numeric not null check (glycemie_max between 0.8 and 3),  -- en g/L, à jeun
  modifie_par uuid references auth.users(id) default auth.uid(),
  modifie_le timestamptz not null default now()
);
alter table public.seuils enable row level security;
drop policy if exists lecture on public.seuils;
drop policy if exists reglage_medecin on public.seuils;
create policy lecture on public.seuils for select to authenticated
  using (est_medecin() or patient_id = mon_patient_id());
create policy reglage_medecin on public.seuils for all to authenticated
  using (est_medecin()) with check (est_medecin());

-- ---------- Temps réel : le médecin est prévenu d'un questionnaire envoyé ----------
-- (comme pour mesures_capteur et bilans_labo dans 05)
do $$ begin
  alter publication supabase_realtime add table public.questionnaires;
exception when duplicate_object then null; end $$;
