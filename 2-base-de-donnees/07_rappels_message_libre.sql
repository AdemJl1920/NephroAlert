-- Migration 7 (27/11/2026)
-- Le médecin peut aussi écrire un message libre au patient depuis sa fiche
alter table public.rappels drop constraint if exists rappels_type_check;
alter table public.rappels add constraint rappels_type_check check (type in ('bilan_retard', 'bilan_bientot', 'tension', 'message'));
alter table public.rappels add constraint rappels_detail_longueur check (char_length(detail) <= 600);
