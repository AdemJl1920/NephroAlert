-- Migration 4 (20/11/2026) : la cohorte réelle Tawam (Émirats), lisible par le médecin seulement.
-- Les 491 lignes ont été chargées ensuite (données publiques, Al-Shamsi et al., PLOS ONE 2018).
create table cohorte_tawam (
  id int primary key,
  sexe text check (sexe in ('H','F')),
  age int,
  diabete boolean,
  hta boolean,
  hba1c numeric,
  creatinine numeric,
  dfg numeric,
  systolique int,
  diastolique int,
  suivi_mois int,
  mrc boolean,
  groupe text check (groupe in ('apprentissage','test'))
);
alter table cohorte_tawam enable row level security;
create policy "lecture_medecin" on cohorte_tawam
  for select to authenticated using (est_medecin());
