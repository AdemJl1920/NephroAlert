-- 10_reseau_de_soins_lot_d.sql : le réseau de soins autour du patient (lot D)
-- À exécuter UNE fois dans Supabase, APRÈS 08 et 09 : SQL Editor > New query > coller > Run.
-- Ce fichier peut être relancé sans erreur (if not exists / drop … if exists / create or replace).
--
-- Ce qu'il ajoute :
--   1. trois nouveaux types de comptes, chacun dans sa table (comme « medecins » dans 03) :
--      pharmacies, nephrologues, aidants
--   2. quatre fonctions pour les règles d'accès (comme est_medecin() et mon_patient_id())
--   3. la pharmacie habituelle du patient (patients.pharmacie_id), choisie par le patient
--   4. les ordonnances électroniques : le médecin signe, la pharmacie délivre ou refuse
--   5. les demandes d'avis au néphrologue (télé-expertise)
--   6. ce que chaque nouveau compte a le droit de lire (et rien de plus)
--
-- Principe : chaque compte voit le MINIMUM utile.
--   - le pharmacien voit seulement les ordonnances envoyées à SA pharmacie ; le nom, l'âge et le DFG
--     y sont recopiés au moment de la signature : il n'a pas accès au dossier du patient
--   - le néphrologue voit seulement les patients pour lesquels un avis lui est demandé, en lecture
--   - l'aidant voit seulement le patient qui l'a désigné (tension, médicaments, prises, rendez-vous),
--     coche les prises à sa place, et perd l'accès dès que le patient le retire
--
-- Créer un compte (comme pour un médecin) : Authentication > Users > Add user, puis copier son UID et :
--   insert into pharmacies (nom, adresse, user_id) values ('Pharmacie Centrale', 'Tunis', '<UID>');
--   insert into nephrologues (user_id, nom) values ('<UID>', 'Dr Néphro');
--   insert into aidants (user_id, patient_id, nom, lien) values ('<UID>', '<id du patient>', 'Sami', 'fils');

-- ---------- 1. Les nouveaux comptes ----------
create table if not exists public.pharmacies (
  id uuid primary key default gen_random_uuid(),
  nom text not null,
  adresse text,
  telephone text,
  user_id uuid unique references auth.users(id) on delete set null   -- vide = pharmacie listée sans compte
);
create table if not exists public.nephrologues (
  user_id uuid primary key references auth.users(id) on delete cascade,
  nom text not null
);
create table if not exists public.aidants (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  patient_id uuid not null references public.patients(id) on delete cascade,
  nom text not null,
  lien text,                              -- fils, épouse, voisin…
  accorde_le timestamptz not null default now(),
  revoque_le timestamptz,                 -- rempli quand le patient retire l'accès
  unique (user_id, patient_id)
);

-- ---------- 2. Les fonctions des règles d'accès ----------
-- « security definer » : elles lisent les tables de comptes sans repasser par leurs propres règles
create or replace function public.ma_pharmacie_id() returns uuid
language sql stable security definer set search_path = public as $$
  select id from pharmacies where user_id = auth.uid();
$$;
create or replace function public.est_nephrologue() returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from nephrologues where user_id = auth.uid());
$$;
-- L'aidant voit ce patient tant que l'accès n'est pas retiré
create or replace function public.est_aidant_de(p uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from aidants where user_id = auth.uid() and patient_id = p and revoque_le is null);
$$;

-- ---------- 3. La pharmacie habituelle du patient ----------
alter table public.patients add column if not exists pharmacie_id uuid references public.pharmacies(id) on delete set null;
-- Le patient n'a pas le droit de modifier sa ligne « patients » : cette fonction change SEULEMENT sa pharmacie
create or replace function public.choisir_pharmacie(p_pharmacie uuid) returns void
language sql security definer set search_path = public as $$
  update patients set pharmacie_id = p_pharmacie where id = mon_patient_id();
$$;

-- ---------- 4. Les ordonnances électroniques ----------
create table if not exists public.ordonnances (
  id uuid primary key default gen_random_uuid(),
  patient_id uuid not null references public.patients(id) on delete cascade,
  pharmacie_id uuid not null references public.pharmacies(id),
  -- recopiés à la signature : le pharmacien n'a besoin que de ça pour contrôler l'ordonnance
  patient_nom text not null,
  patient_age int,
  dfg_au_moment numeric,
  alertes text[] not null default '{}',   -- les avertissements néphrotoxiques vus par le médecin à la signature
  medecin_id uuid references auth.users(id) default auth.uid(),
  statut text not null default 'envoyee' check (statut in ('envoyee', 'delivree', 'refusee')),
  motif_refus text check (motif_refus is null or char_length(motif_refus) <= 300),
  cree_le timestamptz not null default now(),
  traitee_le timestamptz,
  check (statut <> 'refusee' or motif_refus is not null)   -- un refus est toujours expliqué
);
create table if not exists public.ordonnance_lignes (
  id uuid primary key default gen_random_uuid(),
  ordonnance_id uuid not null references public.ordonnances(id) on delete cascade,
  medicament text not null,
  posologie text not null,
  duree_jours int check (duree_jours between 1 and 365),
  prescription_id uuid references public.prescriptions(id) on delete set null  -- la ligne ajoutée aux traitements
);

-- ---------- 5. Les demandes d'avis au néphrologue ----------
create table if not exists public.avis_nephro (
  id uuid primary key default gen_random_uuid(),
  patient_id uuid not null references public.patients(id) on delete cascade,
  question text not null check (char_length(question) between 1 and 1000),
  reponse text check (reponse is null or char_length(reponse) <= 2000),
  statut text not null default 'en_attente' check (statut in ('en_attente', 'repondu')),
  demande_le timestamptz not null default now(),
  repondu_le timestamptz,
  repondu_par uuid references auth.users(id)
);
-- Le néphrologue voit un patient seulement si un avis est demandé pour lui
create or replace function public.nephro_peut_voir(p uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select est_nephrologue() and exists (select 1 from avis_nephro where patient_id = p);
$$;

revoke execute on function public.ma_pharmacie_id(), public.est_nephrologue(), public.est_aidant_de(uuid),
  public.nephro_peut_voir(uuid), public.choisir_pharmacie(uuid) from anon, public;
grant execute on function public.ma_pharmacie_id(), public.est_nephrologue(), public.est_aidant_de(uuid),
  public.nephro_peut_voir(uuid), public.choisir_pharmacie(uuid) to authenticated;

-- ---------- 6. Les règles d'accès (RLS) ----------
alter table public.pharmacies enable row level security;
alter table public.nephrologues enable row level security;
alter table public.aidants enable row level security;
alter table public.ordonnances enable row level security;
alter table public.ordonnance_lignes enable row level security;
alter table public.avis_nephro enable row level security;

-- Comptes : la liste des pharmacies est visible de tous les comptes (le patient choisit la sienne)
drop policy if exists lecture on public.pharmacies;
create policy lecture on public.pharmacies for select to authenticated using (true);
drop policy if exists se_lit on public.nephrologues;
create policy se_lit on public.nephrologues for select to authenticated using (user_id = auth.uid() or est_medecin());
-- Aidants : l'aidant voit sa ligne, le patient voit ses aidants et peut retirer l'accès, le médecin voit tout
drop policy if exists lecture on public.aidants;
drop policy if exists retrait_patient on public.aidants;
create policy lecture on public.aidants for select to authenticated
  using (user_id = auth.uid() or patient_id = mon_patient_id() or est_medecin());
create policy retrait_patient on public.aidants for update to authenticated
  using (patient_id = mon_patient_id()) with check (patient_id = mon_patient_id() and revoque_le is not null);

-- Ordonnances : le médecin rédige ; la pharmacie lit et traite les siennes ; le patient lit les siennes
drop policy if exists lecture on public.ordonnances;
drop policy if exists redaction_medecin on public.ordonnances;
drop policy if exists traitement_pharmacie on public.ordonnances;
create policy lecture on public.ordonnances for select to authenticated
  using (est_medecin() or patient_id = mon_patient_id() or (pharmacie_id = ma_pharmacie_id()));
create policy redaction_medecin on public.ordonnances for insert to authenticated with check (est_medecin());
create policy traitement_pharmacie on public.ordonnances for update to authenticated
  using (pharmacie_id = ma_pharmacie_id()) with check (pharmacie_id = ma_pharmacie_id() and statut in ('delivree', 'refusee'));
-- Les lignes suivent leur ordonnance (la règle de « ordonnances » s'applique dans le sous-select)
drop policy if exists lecture on public.ordonnance_lignes;
drop policy if exists redaction_medecin on public.ordonnance_lignes;
create policy lecture on public.ordonnance_lignes for select to authenticated
  using (exists (select 1 from ordonnances o where o.id = ordonnance_id));
create policy redaction_medecin on public.ordonnance_lignes for insert to authenticated with check (est_medecin());

-- À la signature, le médecin ajoute les lignes aux traitements du patient (observance, renouvellement)
drop policy if exists ajout_medecin on public.prescriptions;
create policy ajout_medecin on public.prescriptions for insert to authenticated with check (est_medecin());

-- Avis : le généraliste demande, le néphrologue répond
drop policy if exists lecture on public.avis_nephro;
drop policy if exists demande_medecin on public.avis_nephro;
drop policy if exists reponse_nephro on public.avis_nephro;
create policy lecture on public.avis_nephro for select to authenticated using (est_medecin() or est_nephrologue());
create policy demande_medecin on public.avis_nephro for insert to authenticated with check (est_medecin());
create policy reponse_nephro on public.avis_nephro for update to authenticated
  using (est_nephrologue()) with check (est_nephrologue() and statut = 'repondu');

-- Le néphrologue lit le dossier des patients qu'on lui adresse (en plus des règles existantes)
drop policy if exists lecture_nephro on public.patients;
drop policy if exists lecture_nephro on public.bilans_labo;
drop policy if exists lecture_nephro on public.mesures_capteur;
drop policy if exists lecture_nephro on public.prescriptions;
create policy lecture_nephro on public.patients for select to authenticated using (nephro_peut_voir(id));
create policy lecture_nephro on public.bilans_labo for select to authenticated using (nephro_peut_voir(patient_id));
create policy lecture_nephro on public.mesures_capteur for select to authenticated using (nephro_peut_voir(patient_id));
create policy lecture_nephro on public.prescriptions for select to authenticated using (nephro_peut_voir(patient_id));

-- L'aidant : tension (et ses cibles), traitements, prises (il peut les cocher), rendez-vous. Pas les bilans, pas les messages.
drop policy if exists lecture_aidant on public.patients;
drop policy if exists lecture_aidant on public.mesures_capteur;
drop policy if exists lecture_aidant on public.prescriptions;
drop policy if exists lecture_aidant on public.prises;
drop policy if exists ajout_aidant on public.prises;
drop policy if exists correction_aidant on public.prises;
drop policy if exists lecture_aidant on public.rendez_vous;
drop policy if exists lecture_aidant on public.seuils;
create policy lecture_aidant on public.patients for select to authenticated using (est_aidant_de(id));
create policy lecture_aidant on public.mesures_capteur for select to authenticated using (est_aidant_de(patient_id));
create policy lecture_aidant on public.prescriptions for select to authenticated using (est_aidant_de(patient_id));
create policy lecture_aidant on public.prises for select to authenticated using (est_aidant_de(patient_id));
create policy ajout_aidant on public.prises for insert to authenticated with check (est_aidant_de(patient_id));
create policy correction_aidant on public.prises for update to authenticated
  using (est_aidant_de(patient_id)) with check (est_aidant_de(patient_id));
create policy lecture_aidant on public.rendez_vous for select to authenticated using (est_aidant_de(patient_id));
-- (les cibles de tension, pour savoir si une mesure est au-dessus de l'objectif)
create policy lecture_aidant on public.seuils for select to authenticated using (est_aidant_de(patient_id));

-- ---------- 7. Le consentement version 2.0 ----------
-- Rien à changer dans la table : l'application demande maintenant la version '2.0'
-- (qui mentionne la pharmacie, le néphrologue et l'aidant) ; un patient qui n'a accepté que la 1.0 la revoit.

-- ---------- Temps réel ----------
do $$ begin alter publication supabase_realtime add table public.ordonnances; exception when duplicate_object then null; end $$;
do $$ begin alter publication supabase_realtime add table public.avis_nephro; exception when duplicate_object then null; end $$;

-- ---------- Données de démo : deux pharmacies sans compte (à compléter avec un user_id) ----------
insert into public.pharmacies (nom, adresse, telephone)
select * from (values ('Pharmacie Centrale', 'Avenue Habib Bourguiba, Tunis', '71 000 000'),
                      ('Pharmacie El Menzah', 'El Menzah 6, Ariana', '71 000 001')) v(nom, adresse, telephone)
where not exists (select 1 from public.pharmacies);
