-- Migration 2 (13/11/2026) : sécurité RLS en mode démo (accès ouvert, sans connexion).
-- Remplacée dès le lendemain par la migration 3 (vrais comptes).
alter table patients enable row level security;
alter table bilans_labo enable row level security;
alter table mesures_capteur enable row level security;
alter table prescriptions enable row level security;
alter table alertes enable row level security;

create policy "demo_lecture" on patients for select using (true);
create policy "demo_lecture" on bilans_labo for select using (true);
create policy "demo_lecture" on mesures_capteur for select using (true);
create policy "demo_lecture" on prescriptions for select using (true);
create policy "demo_lecture" on alertes for select using (true);

create policy "demo_ajout" on bilans_labo for insert with check (true);
create policy "demo_ajout" on mesures_capteur for insert with check (true);
create policy "demo_ajout" on alertes for insert with check (true);
create policy "demo_decision" on alertes for update using (true) with check (true);
