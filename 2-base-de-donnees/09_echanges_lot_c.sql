-- 09_echanges_lot_c.sql : les échanges entre le patient et le médecin (lot C)
-- À exécuter UNE fois dans Supabase : SQL Editor > New query > coller > Run.
-- Ce fichier peut être relancé sans erreur (if not exists / drop policy if exists).
--
-- Ce qu'il ajoute :
--   1. la table « messages » : le patient écrit à son médecin
--      (dans l'autre sens, le médecin écrit toujours par « rappels », qui existe depuis 06 :
--       c'est ce qui permet le SMS simulé pour un patient sans compte)
--   2. la table « rendez_vous » : le patient DEMANDE avec deux créneaux, le médecin CONFIRME l'un des deux
--      (au cabinet ou en vidéo ; pour la vidéo, l'application crée un lien Jitsi — démo seulement)
--   3. la table « demandes_renouvellement » : le patient demande de renouveler un traitement,
--      le médecin accepte ou refuse
--   4. le médecin peut mettre à jour une prescription (nouvelle date quand il la renouvelle)
--
-- Règles de sécurité (RLS), comme dans 03, 06 et 08 :
--   - le patient lit et crée seulement SES lignes (mon_patient_id())
--   - le médecin lit tout et décide (est_medecin())

-- ---------- 1. Les messages du patient vers le médecin ----------
create table if not exists public.messages (
  id uuid primary key default gen_random_uuid(),
  patient_id uuid not null references public.patients(id) on delete cascade,
  texte text not null check (char_length(texte) between 1 and 600),
  envoye_le timestamptz not null default now(),
  lu_le timestamptz                       -- rempli quand le médecin ouvre la conversation
);
alter table public.messages enable row level security;
drop policy if exists lecture on public.messages;
drop policy if exists envoi_patient on public.messages;
drop policy if exists lecture_medecin on public.messages;
create policy lecture on public.messages for select to authenticated
  using (est_medecin() or patient_id = mon_patient_id());
create policy envoi_patient on public.messages for insert to authenticated
  with check (patient_id = mon_patient_id());
-- Seul le médecin marque un message comme lu ; personne ne modifie le texte envoyé (dans l'app)
create policy lecture_medecin on public.messages for update to authenticated
  using (est_medecin()) with check (est_medecin());

-- ---------- 2. Les rendez-vous ----------
create table if not exists public.rendez_vous (
  id uuid primary key default gen_random_uuid(),
  patient_id uuid not null references public.patients(id) on delete cascade,
  motif text not null check (char_length(motif) between 1 and 300),
  type text not null check (type in ('cabinet', 'video')),
  creneau_1 timestamptz not null,         -- les deux créneaux proposés par le patient
  creneau_2 timestamptz not null,
  date_rdv timestamptz,                   -- le créneau retenu par le médecin (vide tant que c'est une demande)
  statut text not null default 'demande' check (statut in ('demande', 'confirme', 'annule')),
  lien_video text,                        -- lien Jitsi, créé à la confirmation d'un rendez-vous vidéo
  note_medecin text check (note_medecin is null or char_length(note_medecin) <= 300),
  cree_le timestamptz not null default now(),
  decide_le timestamptz,
  check (statut <> 'confirme' or date_rdv is not null)   -- un rendez-vous confirmé a toujours une date
);
-- « Passé » n'est pas stocké : l'application le déduit (date_rdv avant maintenant)
alter table public.rendez_vous enable row level security;
drop policy if exists lecture on public.rendez_vous;
drop policy if exists demande_patient on public.rendez_vous;
drop policy if exists annulation_patient on public.rendez_vous;
drop policy if exists decision_medecin on public.rendez_vous;
create policy lecture on public.rendez_vous for select to authenticated
  using (est_medecin() or patient_id = mon_patient_id());
-- Le patient ne crée qu'une DEMANDE : pas de date retenue, pas de lien
create policy demande_patient on public.rendez_vous for insert to authenticated
  with check (patient_id = mon_patient_id() and statut = 'demande' and date_rdv is null and lien_video is null);
-- Le patient peut seulement annuler son rendez-vous
create policy annulation_patient on public.rendez_vous for update to authenticated
  using (patient_id = mon_patient_id()) with check (patient_id = mon_patient_id() and statut = 'annule');
create policy decision_medecin on public.rendez_vous for update to authenticated
  using (est_medecin()) with check (est_medecin());

-- ---------- 3. Les demandes de renouvellement ----------
create table if not exists public.demandes_renouvellement (
  id uuid primary key default gen_random_uuid(),
  patient_id uuid not null references public.patients(id) on delete cascade,
  prescription_id uuid not null references public.prescriptions(id) on delete cascade,
  message text check (message is null or char_length(message) <= 300),
  statut text not null default 'en_attente' check (statut in ('en_attente', 'acceptee', 'refusee')),
  reponse text check (reponse is null or char_length(reponse) <= 300),
  cree_le timestamptz not null default now(),
  decide_le timestamptz
);
alter table public.demandes_renouvellement enable row level security;
drop policy if exists lecture on public.demandes_renouvellement;
drop policy if exists demande_patient on public.demandes_renouvellement;
drop policy if exists decision_medecin on public.demandes_renouvellement;
create policy lecture on public.demandes_renouvellement for select to authenticated
  using (est_medecin() or patient_id = mon_patient_id());
create policy demande_patient on public.demandes_renouvellement for insert to authenticated
  with check (patient_id = mon_patient_id() and statut = 'en_attente');
create policy decision_medecin on public.demandes_renouvellement for update to authenticated
  using (est_medecin()) with check (est_medecin());

-- ---------- 4. Le médecin renouvelle une prescription ----------
-- Renouveler = remettre la date de prescription à aujourd'hui (l'historique reste dans demandes_renouvellement)
drop policy if exists renouvellement_medecin on public.prescriptions;
create policy renouvellement_medecin on public.prescriptions for update to authenticated
  using (est_medecin()) with check (est_medecin());

-- ---------- Temps réel : chacun est prévenu tout de suite ----------
-- le médecin : nouveau message, nouvelle demande de rendez-vous ou de renouvellement
-- le patient : rendez-vous confirmé, renouvellement décidé
do $$ begin
  alter publication supabase_realtime add table public.messages;
exception when duplicate_object then null; end $$;
do $$ begin
  alter publication supabase_realtime add table public.rendez_vous;
exception when duplicate_object then null; end $$;
do $$ begin
  alter publication supabase_realtime add table public.demandes_renouvellement;
exception when duplicate_object then null; end $$;
