-- Splitwise AI schema
create extension if not exists "pgcrypto";

-- Profiles
create table if not exists public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  email text unique,
  full_name text not null default '',
  avatar_url text,
  default_currency text not null default 'INR',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- Friendships
create table if not exists public.friendships (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id) on delete cascade,
  friend_id uuid not null references public.profiles(id) on delete cascade,
  status text not null check (status in ('pending', 'accepted', 'blocked')) default 'pending',
  created_at timestamptz not null default now(),
  unique (user_id, friend_id),
  check (user_id <> friend_id)
);

-- Groups
create table if not exists public.groups (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  type text not null check (type in ('home', 'trip', 'couple', 'other')) default 'other',
  simplify_debts boolean not null default true,
  avatar_url text,
  invite_code text unique not null default encode(gen_random_bytes(6), 'hex'),
  created_by uuid not null references public.profiles(id) on delete cascade,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.group_members (
  group_id uuid not null references public.groups(id) on delete cascade,
  user_id uuid not null references public.profiles(id) on delete cascade,
  role text not null check (role in ('owner', 'member')) default 'member',
  joined_at timestamptz not null default now(),
  primary key (group_id, user_id)
);

-- Expenses
create table if not exists public.expenses (
  id uuid primary key default gen_random_uuid(),
  group_id uuid references public.groups(id) on delete cascade,
  description text not null,
  amount numeric(12,2) not null check (amount >= 0),
  currency text not null default 'INR',
  category text not null default 'general',
  paid_by uuid not null references public.profiles(id),
  split_type text not null check (split_type in ('equal', 'exact', 'shares', 'percent')) default 'equal',
  expense_date date not null default current_date,
  notes text,
  receipt_url text,
  created_by uuid not null references public.profiles(id),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  deleted_at timestamptz
);

create table if not exists public.expense_shares (
  id uuid primary key default gen_random_uuid(),
  expense_id uuid not null references public.expenses(id) on delete cascade,
  user_id uuid not null references public.profiles(id) on delete cascade,
  owed_amount numeric(12,2) not null default 0,
  share_value numeric(12,4) not null default 1,
  unique (expense_id, user_id)
);

-- Settlements / payments
create table if not exists public.settlements (
  id uuid primary key default gen_random_uuid(),
  group_id uuid references public.groups(id) on delete set null,
  from_user uuid not null references public.profiles(id),
  to_user uuid not null references public.profiles(id),
  amount numeric(12,2) not null check (amount > 0),
  currency text not null default 'INR',
  notes text,
  created_by uuid not null references public.profiles(id),
  created_at timestamptz not null default now(),
  check (from_user <> to_user)
);

-- Comments
create table if not exists public.expense_comments (
  id uuid primary key default gen_random_uuid(),
  expense_id uuid not null references public.expenses(id) on delete cascade,
  user_id uuid not null references public.profiles(id) on delete cascade,
  body text not null,
  created_at timestamptz not null default now()
);

-- Activity feed
create table if not exists public.activities (
  id uuid primary key default gen_random_uuid(),
  actor_id uuid not null references public.profiles(id) on delete cascade,
  type text not null,
  entity_type text,
  entity_id uuid,
  group_id uuid references public.groups(id) on delete cascade,
  summary text not null,
  metadata jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);

-- AI chat threads
create table if not exists public.chat_threads (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id) on delete cascade,
  title text not null default 'AI Chat',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.chat_messages (
  id uuid primary key default gen_random_uuid(),
  thread_id uuid not null references public.chat_threads(id) on delete cascade,
  role text not null check (role in ('user', 'assistant', 'tool', 'system')),
  content text not null default '',
  tool_name text,
  metadata jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);

create index if not exists idx_friendships_user on public.friendships(user_id);
create index if not exists idx_friendships_friend on public.friendships(friend_id);
create index if not exists idx_group_members_user on public.group_members(user_id);
create index if not exists idx_expenses_group on public.expenses(group_id) where deleted_at is null;
create index if not exists idx_expenses_paid_by on public.expenses(paid_by);
create index if not exists idx_expense_shares_user on public.expense_shares(user_id);
create index if not exists idx_settlements_from on public.settlements(from_user);
create index if not exists idx_settlements_to on public.settlements(to_user);
create index if not exists idx_activities_created on public.activities(created_at desc);
create index if not exists idx_chat_messages_thread on public.chat_messages(thread_id, created_at);

-- Auto profile on signup
create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  insert into public.profiles (id, email, full_name, avatar_url)
  values (
    new.id,
    new.email,
    coalesce(new.raw_user_meta_data->>'full_name', split_part(coalesce(new.email, 'user'), '@', 1)),
    new.raw_user_meta_data->>'avatar_url'
  )
  on conflict (id) do update set
    email = excluded.email,
    full_name = coalesce(nullif(excluded.full_name, ''), public.profiles.full_name),
    updated_at = now();
  return new;
end;
$$;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();

-- Helpers for RLS
create or replace function public.is_group_member(gid uuid)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1 from public.group_members gm
    where gm.group_id = gid and gm.user_id = auth.uid()
  );
$$;

create or replace function public.are_friends(a uuid, b uuid)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1 from public.friendships f
    where f.status = 'accepted'
      and ((f.user_id = a and f.friend_id = b) or (f.user_id = b and f.friend_id = a))
  );
$$;

-- RLS
alter table public.profiles enable row level security;
alter table public.friendships enable row level security;
alter table public.groups enable row level security;
alter table public.group_members enable row level security;
alter table public.expenses enable row level security;
alter table public.expense_shares enable row level security;
alter table public.settlements enable row level security;
alter table public.expense_comments enable row level security;
alter table public.activities enable row level security;
alter table public.chat_threads enable row level security;
alter table public.chat_messages enable row level security;

-- Profiles policies
drop policy if exists "profiles_select" on public.profiles;
create policy "profiles_select" on public.profiles for select to authenticated
using (
  id = auth.uid()
  or public.are_friends(auth.uid(), id)
  or exists (
    select 1 from public.group_members gm1
    join public.group_members gm2 on gm1.group_id = gm2.group_id
    where gm1.user_id = auth.uid() and gm2.user_id = profiles.id
  )
  or exists (
    select 1 from public.friendships f
    where f.status = 'pending' and (
      (f.user_id = auth.uid() and f.friend_id = profiles.id)
      or (f.friend_id = auth.uid() and f.user_id = profiles.id)
    )
  )
);

drop policy if exists "profiles_update_own" on public.profiles;
create policy "profiles_update_own" on public.profiles for update to authenticated
using (id = auth.uid()) with check (id = auth.uid());

drop policy if exists "profiles_insert_own" on public.profiles;
create policy "profiles_insert_own" on public.profiles for insert to authenticated
with check (id = auth.uid());

-- Friendships
drop policy if exists "friendships_select" on public.friendships;
create policy "friendships_select" on public.friendships for select to authenticated
using (user_id = auth.uid() or friend_id = auth.uid());

drop policy if exists "friendships_insert" on public.friendships;
create policy "friendships_insert" on public.friendships for insert to authenticated
with check (user_id = auth.uid());

drop policy if exists "friendships_update" on public.friendships;
create policy "friendships_update" on public.friendships for update to authenticated
using (user_id = auth.uid() or friend_id = auth.uid());

drop policy if exists "friendships_delete" on public.friendships;
create policy "friendships_delete" on public.friendships for delete to authenticated
using (user_id = auth.uid() or friend_id = auth.uid());

-- Groups
drop policy if exists "groups_select" on public.groups;
create policy "groups_select" on public.groups for select to authenticated
using (public.is_group_member(id));

drop policy if exists "groups_insert" on public.groups;
create policy "groups_insert" on public.groups for insert to authenticated
with check (created_by = auth.uid());

drop policy if exists "groups_update" on public.groups;
create policy "groups_update" on public.groups for update to authenticated
using (public.is_group_member(id));

drop policy if exists "groups_delete" on public.groups;
create policy "groups_delete" on public.groups for delete to authenticated
using (created_by = auth.uid());

-- Group members
drop policy if exists "group_members_select" on public.group_members;
create policy "group_members_select" on public.group_members for select to authenticated
using (public.is_group_member(group_id) or user_id = auth.uid());

drop policy if exists "group_members_insert" on public.group_members;
create policy "group_members_insert" on public.group_members for insert to authenticated
with check (
  user_id = auth.uid()
  or exists (
    select 1 from public.groups g where g.id = group_id and g.created_by = auth.uid()
  )
  or public.is_group_member(group_id)
);

drop policy if exists "group_members_delete" on public.group_members;
create policy "group_members_delete" on public.group_members for delete to authenticated
using (
  user_id = auth.uid()
  or exists (
    select 1 from public.group_members gm
    where gm.group_id = group_members.group_id and gm.user_id = auth.uid() and gm.role = 'owner'
  )
);

-- Expenses
drop policy if exists "expenses_select" on public.expenses;
create policy "expenses_select" on public.expenses for select to authenticated
using (
  (group_id is not null and public.is_group_member(group_id))
  or (group_id is null and (
    paid_by = auth.uid()
    or created_by = auth.uid()
    or exists (
      select 1 from public.expense_shares es where es.expense_id = expenses.id and es.user_id = auth.uid()
    )
  ))
);

drop policy if exists "expenses_insert" on public.expenses;
create policy "expenses_insert" on public.expenses for insert to authenticated
with check (
  created_by = auth.uid()
  and (
    group_id is null
    or public.is_group_member(group_id)
  )
);

drop policy if exists "expenses_update" on public.expenses;
create policy "expenses_update" on public.expenses for update to authenticated
using (
  created_by = auth.uid()
  or paid_by = auth.uid()
  or (group_id is not null and public.is_group_member(group_id))
);

drop policy if exists "expenses_delete" on public.expenses;
create policy "expenses_delete" on public.expenses for delete to authenticated
using (created_by = auth.uid() or paid_by = auth.uid());

-- Expense shares
drop policy if exists "expense_shares_select" on public.expense_shares;
create policy "expense_shares_select" on public.expense_shares for select to authenticated
using (
  user_id = auth.uid()
  or exists (
    select 1 from public.expenses e
    where e.id = expense_id and (
      e.paid_by = auth.uid()
      or e.created_by = auth.uid()
      or (e.group_id is not null and public.is_group_member(e.group_id))
      or exists (
        select 1 from public.expense_shares es2
        where es2.expense_id = e.id and es2.user_id = auth.uid()
      )
    )
  )
);

drop policy if exists "expense_shares_insert" on public.expense_shares;
create policy "expense_shares_insert" on public.expense_shares for insert to authenticated
with check (
  exists (
    select 1 from public.expenses e
    where e.id = expense_id and (e.created_by = auth.uid() or e.paid_by = auth.uid()
      or (e.group_id is not null and public.is_group_member(e.group_id)))
  )
);

drop policy if exists "expense_shares_update" on public.expense_shares;
create policy "expense_shares_update" on public.expense_shares for update to authenticated
using (
  exists (
    select 1 from public.expenses e
    where e.id = expense_id and (e.created_by = auth.uid() or e.paid_by = auth.uid()
      or (e.group_id is not null and public.is_group_member(e.group_id)))
  )
);

drop policy if exists "expense_shares_delete" on public.expense_shares;
create policy "expense_shares_delete" on public.expense_shares for delete to authenticated
using (
  exists (
    select 1 from public.expenses e
    where e.id = expense_id and (e.created_by = auth.uid() or e.paid_by = auth.uid()
      or (e.group_id is not null and public.is_group_member(e.group_id)))
  )
);

-- Settlements
drop policy if exists "settlements_select" on public.settlements;
create policy "settlements_select" on public.settlements for select to authenticated
using (
  from_user = auth.uid() or to_user = auth.uid() or created_by = auth.uid()
  or (group_id is not null and public.is_group_member(group_id))
);

drop policy if exists "settlements_insert" on public.settlements;
create policy "settlements_insert" on public.settlements for insert to authenticated
with check (
  created_by = auth.uid()
  and (from_user = auth.uid() or to_user = auth.uid())
  and (group_id is null or public.is_group_member(group_id))
);

-- Comments
drop policy if exists "comments_select" on public.expense_comments;
create policy "comments_select" on public.expense_comments for select to authenticated
using (
  exists (
    select 1 from public.expenses e
    where e.id = expense_id and (
      e.paid_by = auth.uid() or e.created_by = auth.uid()
      or (e.group_id is not null and public.is_group_member(e.group_id))
      or exists (select 1 from public.expense_shares es where es.expense_id = e.id and es.user_id = auth.uid())
    )
  )
);

drop policy if exists "comments_insert" on public.expense_comments;
create policy "comments_insert" on public.expense_comments for insert to authenticated
with check (user_id = auth.uid());

-- Activities
drop policy if exists "activities_select" on public.activities;
create policy "activities_select" on public.activities for select to authenticated
using (
  actor_id = auth.uid()
  or (group_id is not null and public.is_group_member(group_id))
  or exists (
    select 1 from public.friendships f
    where f.status = 'accepted'
      and ((f.user_id = auth.uid() and f.friend_id = actor_id) or (f.friend_id = auth.uid() and f.user_id = actor_id))
  )
);

drop policy if exists "activities_insert" on public.activities;
create policy "activities_insert" on public.activities for insert to authenticated
with check (actor_id = auth.uid());

-- Chat
drop policy if exists "chat_threads_all" on public.chat_threads;
create policy "chat_threads_all" on public.chat_threads for all to authenticated
using (user_id = auth.uid()) with check (user_id = auth.uid());

drop policy if exists "chat_messages_all" on public.chat_messages;
create policy "chat_messages_all" on public.chat_messages for all to authenticated
using (
  exists (select 1 from public.chat_threads t where t.id = thread_id and t.user_id = auth.uid())
) with check (
  exists (select 1 from public.chat_threads t where t.id = thread_id and t.user_id = auth.uid())
);

-- Storage bucket for receipts/avatars
insert into storage.buckets (id, name, public)
values ('receipts', 'receipts', true)
on conflict (id) do nothing;

insert into storage.buckets (id, name, public)
values ('avatars', 'avatars', true)
on conflict (id) do nothing;

drop policy if exists "receipts_read" on storage.objects;
create policy "receipts_read" on storage.objects for select to public
using (bucket_id in ('receipts', 'avatars'));

drop policy if exists "receipts_write" on storage.objects;
create policy "receipts_write" on storage.objects for insert to authenticated
with check (bucket_id in ('receipts', 'avatars') and (storage.foldername(name))[1] = auth.uid()::text);

drop policy if exists "receipts_update" on storage.objects;
create policy "receipts_update" on storage.objects for update to authenticated
using (bucket_id in ('receipts', 'avatars') and (storage.foldername(name))[1] = auth.uid()::text);

drop policy if exists "receipts_delete" on storage.objects;
create policy "receipts_delete" on storage.objects for delete to authenticated
using (bucket_id in ('receipts', 'avatars') and (storage.foldername(name))[1] = auth.uid()::text);
