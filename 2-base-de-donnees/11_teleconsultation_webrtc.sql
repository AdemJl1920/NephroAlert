-- 11_teleconsultation_webrtc.sql : la salle vidéo privée de chaque rendez-vous (remplace Jitsi)
-- À exécuter UNE fois dans Supabase : SQL Editor > New query > coller > Run.
-- Ce fichier peut être relancé sans erreur (create or replace / drop policy if exists).
--
-- Le principe :
--   - la vidéo passe directement entre les deux navigateurs (WebRTC) : elle ne touche PAS Supabase
--   - Supabase Realtime transporte seulement les petits messages de mise en relation,
--     dans un canal nommé « consult-<id du rendez-vous> »
--   - ce canal est PRIVÉ : Realtime vérifie les règles ci-dessous (RLS sur realtime.messages)
--     avant de laisser quelqu'un écouter (select) ou envoyer (insert)
--
-- Qui entre dans la salle ? Seulement si le rendez-vous est EN VIDÉO et CONFIRMÉ, et que l'on est :
--   - un médecin (est_medecin()), ou
--   - le patient de CE rendez-vous (mon_patient_id())
-- Un patient qui devinerait l'id du rendez-vous d'un autre est refusé.

create or replace function public.peut_rejoindre_consultation(salle text) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (
    select 1 from rendez_vous r
    where 'consult-' || r.id::text = salle
      and r.type = 'video'
      and r.statut = 'confirme'
      and (est_medecin() or r.patient_id = mon_patient_id())
  );
$$;
revoke execute on function public.peut_rejoindre_consultation(text) from anon, public;
grant execute on function public.peut_rejoindre_consultation(text) to authenticated;

-- Écouter la salle (recevoir les messages et voir qui est présent)
drop policy if exists teleconsult_ecouter on realtime.messages;
create policy teleconsult_ecouter on realtime.messages for select to authenticated
  using (
    realtime.messages.extension in ('broadcast', 'presence')
    and public.peut_rejoindre_consultation(realtime.topic())
  );

-- Parler dans la salle (envoyer offre / réponse / candidats, annoncer sa présence)
drop policy if exists teleconsult_envoyer on realtime.messages;
create policy teleconsult_envoyer on realtime.messages for insert to authenticated
  with check (
    realtime.messages.extension in ('broadcast', 'presence')
    and public.peut_rejoindre_consultation(realtime.topic())
  );

-- Les rendez-vous vidéo déjà confirmés avec un ancien lien Jitsi passent à la salle Yaqadha
update public.rendez_vous set lien_video = 'webrtc'
  where type = 'video' and statut = 'confirme' and lien_video like 'https://meet.jit.si/%';
