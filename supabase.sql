create table vaults (
  user_id uuid primary key default auth.uid() references auth.users on delete cascade,
  data jsonb not null
);
alter table vaults enable row level security;
create policy "own data" on vaults for all
  using (auth.uid() = user_id) with check (auth.uid() = user_id);
