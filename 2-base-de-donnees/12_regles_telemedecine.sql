-- 12_regles_telemedecine.sql : les règles du cours de télémédecine (CIGBS3, Dr Barki) appliquées
-- à la téléconsultation de Yaqadha. À exécuter APRÈS 11_teleconsultation_webrtc.sql.
-- Peut être relancé sans erreur.
--
-- Ce qu'il ajoute :
--   1. le numéro d'inscription du médecin (le PMA se présente avec son numéro d'enregistrement)
--   2. la table « teleconsultations » : le dossier de chaque séance, pour la TRAÇABILITÉ exigée par
--      la loi tunisienne (décret 2022-318, arrêté du 13 juin 2024) :
--        pré-acte  : consentement éclairé du patient, lieu où il se trouve, contact d'urgence,
--                    éligibilité vérifiée par le médecin (critères d'exclusion), identité du médecin
--        acte      : identité du patient vérifiée, heure de début et de fin
--        post-acte : compte-rendu partagé avec le patient, stratégie de suivi, évaluation de la séance
--   3. deux fonctions pour le patient (il ne peut écrire QUE son consentement et son évaluation)
--   4. la salle vidéo n'ouvre plus sans pré-acte : consentement du patient ET éligibilité validée
--      par le médecin (le contrôle est fait par la base, pas seulement par l'écran)

-- ---------- 1. Le numéro d'inscription du médecin (Conseil de l'Ordre) ----------
alter table public.medecins add column if not exists numero_inscription text;

-- ---------- 2. Le dossier de téléconsultation ----------
create table if not exists public.teleconsultations (
  rdv_id uuid primary key references public.rendez_vous(id) on delete cascade,
  patient_id uuid not null references public.patients(id) on delete cascade,
  -- Pré-acte, côté patient
  consentement_le timestamptz,
  consentement_version text,
  lieu_patient text check (lieu_patient is null or char_length(lieu_patient) <= 200),
  contact_urgence text check (contact_urgence is null or char_length(contact_urgence) <= 100),
  -- Pré-acte, côté médecin (copie de son identité au moment de la séance)
  medecin_user_id uuid,
  medecin_nom text,
  medecin_numero text,
  type_consultation text check (type_consultation is null or type_consultation in ('premiere', 'suivi')),
  eligibilite jsonb,
  eligibilite_le timestamptz,
  -- Acte
  identite_verifiee_le timestamptz,
  debut_le timestamptz,
  fin_le timestamptz,
  -- Post-acte
  compte_rendu jsonb,           -- { conclusion, conduite, suivi: aucun|teleconsultation|presentiel|urgence }
  compte_rendu_le timestamptz,
  satisfaction int check (satisfaction is null or satisfaction between 1 and 5),
  qualite_technique text check (qualite_technique is null or qualite_technique in ('bonne', 'moyenne', 'mauvaise')),
  evaluation_commentaire text check (evaluation_commentaire is null or char_length(evaluation_commentaire) <= 300),
  evaluation_le timestamptz
);
alter table public.teleconsultations enable row level security;

drop policy if exists lecture on public.teleconsultations;
drop policy if exists ecriture_medecin on public.teleconsultations;
-- Le patient lit SON dossier (il voit le compte-rendu et l'identité du médecin) ; le médecin lit tout
create policy lecture on public.teleconsultations for select to authenticated
  using (est_medecin() or patient_id = mon_patient_id());
-- Seul le médecin écrit directement ; le patient passe par les deux fonctions ci-dessous
create policy ecriture_medecin on public.teleconsultations for all to authenticated
  using (est_medecin()) with check (est_medecin());

-- ---------- 3. Ce que le patient a le droit d'écrire ----------
-- Consentement libre et éclairé, avec le lieu où il se trouve (pour le localiser en cas d'urgence)
create or replace function public.tc_consentir(p_rdv uuid, p_lieu text, p_contact text, p_version text)
returns void language plpgsql security definer set search_path = public as $$
declare v_patient uuid;
begin
  select patient_id into v_patient from rendez_vous
    where id = p_rdv and type = 'video' and statut = 'confirme';
  if v_patient is null or v_patient is distinct from mon_patient_id() then
    raise exception 'Rendez-vous vidéo introuvable';
  end if;
  if coalesce(trim(p_lieu), '') = '' then raise exception 'Le lieu est obligatoire'; end if;
  insert into teleconsultations (rdv_id, patient_id, consentement_le, consentement_version, lieu_patient, contact_urgence)
  values (p_rdv, v_patient, now(), p_version, left(trim(p_lieu), 200), left(nullif(trim(p_contact), ''), 100))
  on conflict (rdv_id) do update set
    consentement_le = now(), consentement_version = excluded.consentement_version,
    lieu_patient = excluded.lieu_patient, contact_urgence = excluded.contact_urgence;
end $$;

-- Évaluation de la séance par le patient (satisfaction et qualité technique)
create or replace function public.tc_evaluer(p_rdv uuid, p_note int, p_qualite text, p_commentaire text)
returns void language plpgsql security definer set search_path = public as $$
begin
  update teleconsultations set
    satisfaction = p_note, qualite_technique = p_qualite,
    evaluation_commentaire = left(nullif(trim(p_commentaire), ''), 300), evaluation_le = now()
  where rdv_id = p_rdv and patient_id = mon_patient_id();
  if not found then raise exception 'Séance introuvable'; end if;
end $$;

revoke execute on function public.tc_consentir(uuid, text, text, text), public.tc_evaluer(uuid, int, text, text) from anon, public;
grant execute on function public.tc_consentir(uuid, text, text, text), public.tc_evaluer(uuid, int, text, text) to authenticated;

-- ---------- 4. La salle vidéo n'ouvre qu'après le pré-acte ----------
-- Patient : seulement s'il a donné son consentement. Médecin : seulement s'il a validé l'éligibilité.
create or replace function public.peut_rejoindre_consultation(salle text) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (
    select 1 from rendez_vous r
    join teleconsultations t on t.rdv_id = r.id
    where 'consult-' || r.id::text = salle
      and r.type = 'video'
      and r.statut = 'confirme'
      and t.consentement_le is not null
      and t.eligibilite_le is not null
      and (est_medecin() or r.patient_id = mon_patient_id())
  );
$$;

-- ---------- Temps réel : le médecin voit arriver le consentement, le patient voit le compte-rendu ----------
do $$ begin
  alter publication supabase_realtime add table public.teleconsultations;
exception when duplicate_object then null; end $$;
