-- Migration 1 (13/11/2026) : les 5 tables du dossier patient
create table patients (
  id uuid primary key default gen_random_uuid(),
  nom text not null,
  age int not null,
  sexe text check (sexe in ('H','F')),
  diabete boolean default false,
  hta boolean default false,
  created_at timestamptz default now()
);

create table bilans_labo (
  id uuid primary key default gen_random_uuid(),
  patient_id uuid references patients(id) on delete cascade,
  date_bilan date not null,
  creatinine numeric,
  dfg numeric,
  rac numeric,
  hba1c numeric
);

create table mesures_capteur (
  id uuid primary key default gen_random_uuid(),
  patient_id uuid references patients(id) on delete cascade,
  date_mesure timestamptz default now(),
  systolique int,
  diastolique int,
  glycemie numeric
);

create table prescriptions (
  id uuid primary key default gen_random_uuid(),
  patient_id uuid references patients(id) on delete cascade,
  medicament text not null,
  est_ains boolean default false,
  date_prescription date default current_date
);

create table alertes (
  id uuid primary key default gen_random_uuid(),
  patient_id uuid references patients(id) on delete cascade,
  type text not null,
  message text not null,
  score_ia numeric,
  facteurs text,
  statut text default 'en_attente'
    check (statut in ('en_attente','validee','rejetee')),
  created_at timestamptz default now(),
  decide_le timestamptz
);
