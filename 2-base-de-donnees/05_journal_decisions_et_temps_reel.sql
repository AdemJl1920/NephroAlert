-- Migration 5 (27/11/2026)
-- Journal des décisions : qui a validé/rejeté l'alerte, rempli par la base (impossible à falsifier depuis le navigateur)
alter table public.alertes add column if not exists decide_par_id uuid references auth.users(id);
alter table public.alertes add column if not exists decide_par text;

create or replace function public.tracer_decision() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if new.statut is distinct from old.statut then
    new.decide_le := now();
    new.decide_par_id := auth.uid();
    new.decide_par := coalesce((select nom from medecins where user_id = auth.uid()), 'inconnu');
  end if;
  return new;
end $$;

drop trigger if exists tracer_decision on public.alertes;
create trigger tracer_decision before update on public.alertes
for each row execute function public.tracer_decision();

-- Temps réel : le navigateur du médecin est prévenu dès qu'une mesure, un bilan ou une alerte arrive
alter publication supabase_realtime add table public.mesures_capteur, public.bilans_labo, public.alertes;
