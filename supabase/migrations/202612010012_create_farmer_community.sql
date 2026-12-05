-- ============================================================================
-- OleraiRanchly: Farmer Community & Learning Schema Migration
-- Target Schema: public
-- Tables:
--   community_posts, community_replies,
--   community_post_upvotes, community_reply_upvotes,
--   community_events, community_event_rsvps,
--   community_learning_guides,
--   community_groups, community_group_members,
--   community_user_preferences
-- ============================================================================

create extension if not exists "pgcrypto" schema extensions;

-- ----------------------------------------------------------------------------
-- 1. COMMUNITY POSTS (FORUM DISCUSSIONS)
-- ----------------------------------------------------------------------------
create table if not exists public.community_posts (
  id uuid primary key default gen_random_uuid(),
  author_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  author_name text not null check (length(btrim(author_name)) between 1 and 120),
  author_email text not null,
  author_role text not null default 'Farmer Member',
  county text not null default '',
  title text not null check (length(btrim(title)) between 1 and 240),
  body text not null check (length(btrim(body)) between 1 and 5000),
  topic text not null check (topic in (
    'Animal Health',
    'Dairy & Milk',
    'Feeds & Nutrition',
    'Goats & Sheep',
    'Breeding & AI',
    'Farm Business'
  )),
  species_tag text not null default 'Livestock',
  upvotes integer not null default 0 check (upvotes >= 0),
  has_vet_reply boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists idx_community_posts_created_at on public.community_posts(created_at desc);
create index if not exists idx_community_posts_topic on public.community_posts(topic);
create index if not exists idx_community_posts_author_id on public.community_posts(author_id);

-- ----------------------------------------------------------------------------
-- 2. COMMUNITY REPLIES (FORUM ANSWERS)
-- ----------------------------------------------------------------------------
create table if not exists public.community_replies (
  id uuid primary key default gen_random_uuid(),
  post_id uuid not null references public.community_posts(id) on delete cascade,
  author_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  author_name text not null check (length(btrim(author_name)) between 1 and 120),
  author_email text not null,
  author_role text not null default 'Farmer Member',
  county text not null default '',
  is_verified_vet boolean not null default false,
  body text not null check (length(btrim(body)) between 1 and 4000),
  upvotes integer not null default 0 check (upvotes >= 0),
  created_at timestamptz not null default now()
);

create index if not exists idx_community_replies_post_id on public.community_replies(post_id, created_at asc);
create index if not exists idx_community_replies_author_id on public.community_replies(author_id);

-- ----------------------------------------------------------------------------
-- 3. UPVOTES (POSTS & REPLIES)
-- ----------------------------------------------------------------------------
create table if not exists public.community_post_upvotes (
  post_id uuid not null references public.community_posts(id) on delete cascade,
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (post_id, user_id)
);

create table if not exists public.community_reply_upvotes (
  reply_id uuid not null references public.community_replies(id) on delete cascade,
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (reply_id, user_id)
);

-- ----------------------------------------------------------------------------
-- 4. COMMUNITY EVENTS & RSVPS
-- ----------------------------------------------------------------------------
create table if not exists public.community_events (
  id uuid primary key default gen_random_uuid(),
  created_by uuid not null default auth.uid() references auth.users(id) on delete cascade,
  created_by_email text not null,
  title text not null check (length(btrim(title)) between 1 and 240),
  category text not null check (category in (
    'Trade Fair',
    'Vet Camp',
    'Workshop',
    'Livestock Auction'
  )),
  organizer text not null,
  venue text not null check (length(btrim(venue)) between 1 and 200),
  county text not null default '',
  event_date date not null,
  end_date date,
  start_time text not null default '09:00',
  end_time text not null default '16:00',
  spots_total integer check (spots_total is null or spots_total > 0),
  spots_used integer not null default 0 check (spots_used >= 0),
  is_open_capacity boolean not null default true,
  entry_fee_label text not null default 'Free Entry',
  summary text not null default '',
  highlights text[] not null default '{}',
  agenda jsonb not null default '[]'::jsonb,
  what_to_bring text[] not null default '{}',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists idx_community_events_date on public.community_events(event_date asc);
create index if not exists idx_community_events_category on public.community_events(category);

create table if not exists public.community_event_rsvps (
  event_id uuid not null references public.community_events(id) on delete cascade,
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (event_id, user_id)
);

-- ----------------------------------------------------------------------------
-- 5. COMMUNITY LEARNING GUIDES
-- ----------------------------------------------------------------------------
create table if not exists public.community_learning_guides (
  id uuid primary key default gen_random_uuid(),
  created_by uuid not null default auth.uid() references auth.users(id) on delete cascade,
  created_by_email text not null,
  author_name text not null,
  title text not null check (length(btrim(title)) between 1 and 240),
  category text not null check (category in (
    'Herd Health',
    'Dairy Yield',
    'Feeds & Fodder',
    'Small Ruminants',
    'Biosecurity'
  )),
  format text not null default 'Playbook' check (format in ('Playbook', 'Checklist', 'Seasonal Guide')),
  difficulty text not null default 'Field Guide' check (difficulty in ('Beginner', 'Intermediate', 'Field Guide')),
  read_minutes integer not null default 5 check (read_minutes between 1 and 120),
  species text not null default 'All Livestock',
  summary text not null check (length(btrim(summary)) between 1 and 2000),
  key_takeaways text[] not null default '{}',
  checklist text[] not null default '{}',
  safety_note text not null default '',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists idx_community_guides_category on public.community_learning_guides(category);

-- ----------------------------------------------------------------------------
-- 6. FARMER GROUPS & MEMBERSHIPS
-- ----------------------------------------------------------------------------
create table if not exists public.community_groups (
  id uuid primary key default gen_random_uuid(),
  created_by uuid not null default auth.uid() references auth.users(id) on delete cascade,
  created_by_email text not null,
  name text not null check (length(btrim(name)) between 1 and 180),
  county text not null default '',
  focus text not null check (length(btrim(focus)) between 1 and 180),
  mentor_name text not null default '',
  description text not null default '',
  members_count integer not null default 0 check (members_count >= 0),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.community_group_members (
  group_id uuid not null references public.community_groups(id) on delete cascade,
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  joined_at timestamptz not null default now(),
  primary key (group_id, user_id)
);

-- ----------------------------------------------------------------------------
-- 7. PER-USER COMMUNITY PREFERENCES (BOOKMARKS, PROGRESS, ALERT SETTINGS)
-- ----------------------------------------------------------------------------
create table if not exists public.community_user_preferences (
  user_id uuid primary key default auth.uid() references auth.users(id) on delete cascade,
  saved_post_ids uuid[] not null default '{}',
  saved_guide_ids uuid[] not null default '{}',
  completed_guide_ids uuid[] not null default '{}',
  checked_guide_items jsonb not null default '{}'::jsonb,
  event_alerts_enabled boolean not null default false,
  event_alert_categories text[] not null default array['Trade Fair', 'Vet Camp', 'Workshop', 'Livestock Auction'],
  updated_at timestamptz not null default now()
);

-- ----------------------------------------------------------------------------
-- 8. TRIGGERS FOR ACCURATE COUNTERS & VET-VERIFIED FLAGS
-- ----------------------------------------------------------------------------
create or replace function public.community_touch_updated_at()
returns trigger
language plpgsql
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

drop trigger if exists tr_community_posts_updated_at on public.community_posts;
create trigger tr_community_posts_updated_at
  before update on public.community_posts
  for each row execute function public.community_touch_updated_at();

drop trigger if exists tr_community_events_updated_at on public.community_events;
create trigger tr_community_events_updated_at
  before update on public.community_events
  for each row execute function public.community_touch_updated_at();

drop trigger if exists tr_community_guides_updated_at on public.community_learning_guides;
create trigger tr_community_guides_updated_at
  before update on public.community_learning_guides
  for each row execute function public.community_touch_updated_at();

drop trigger if exists tr_community_groups_updated_at on public.community_groups;
create trigger tr_community_groups_updated_at
  before update on public.community_groups
  for each row execute function public.community_touch_updated_at();

drop trigger if exists tr_community_user_prefs_updated_at on public.community_user_preferences;
create trigger tr_community_user_prefs_updated_at
  before update on public.community_user_preferences
  for each row execute function public.community_touch_updated_at();

-- Post upvotes counter trigger
create or replace function public.sync_community_post_upvotes()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if tg_op = 'INSERT' then
    update public.community_posts
      set upvotes = upvotes + 1
      where id = new.post_id;
    return new;
  elsif tg_op = 'DELETE' then
    update public.community_posts
      set upvotes = greatest(0, upvotes - 1)
      where id = old.post_id;
    return old;
  end if;
  return null;
end;
$$;

drop trigger if exists tr_community_post_upvotes_sync on public.community_post_upvotes;
create trigger tr_community_post_upvotes_sync
  after insert or delete on public.community_post_upvotes
  for each row execute function public.sync_community_post_upvotes();

-- Reply upvotes counter trigger
create or replace function public.sync_community_reply_upvotes()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if tg_op = 'INSERT' then
    update public.community_replies
      set upvotes = upvotes + 1
      where id = new.reply_id;
    return new;
  elsif tg_op = 'DELETE' then
    update public.community_replies
      set upvotes = greatest(0, upvotes - 1)
      where id = old.reply_id;
    return old;
  end if;
  return null;
end;
$$;

drop trigger if exists tr_community_reply_upvotes_sync on public.community_reply_upvotes;
create trigger tr_community_reply_upvotes_sync
  after insert or delete on public.community_reply_upvotes
  for each row execute function public.sync_community_reply_upvotes();

-- Verified vet reply flag trigger
create or replace function public.sync_community_post_vet_reply()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  v_post_id uuid;
begin
  v_post_id := coalesce(new.post_id, old.post_id);
  update public.community_posts p
    set has_vet_reply = exists (
      select 1
      from public.community_replies r
      where r.post_id = v_post_id and r.is_verified_vet = true
    )
    where p.id = v_post_id;
  return coalesce(new, old);
end;
$$;

drop trigger if exists tr_community_replies_vet_flag on public.community_replies;
create trigger tr_community_replies_vet_flag
  after insert or update of is_verified_vet or delete on public.community_replies
  for each row execute function public.sync_community_post_vet_reply();

-- Event RSVP capacity & counter trigger
create or replace function public.sync_community_event_rsvps()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  v_open boolean;
  v_total integer;
  v_used integer;
begin
  if tg_op = 'INSERT' then
    select is_open_capacity, spots_total, spots_used
      into v_open, v_total, v_used
      from public.community_events
      where id = new.event_id
      for update;

    if not v_open and v_total is not null and v_used >= v_total then
      raise exception 'Event capacity reached';
    end if;

    update public.community_events
      set spots_used = spots_used + 1
      where id = new.event_id;
    return new;
  elsif tg_op = 'DELETE' then
    update public.community_events
      set spots_used = greatest(0, spots_used - 1)
      where id = old.event_id;
    return old;
  end if;
  return null;
end;
$$;

drop trigger if exists tr_community_event_rsvps_sync on public.community_event_rsvps;
create trigger tr_community_event_rsvps_sync
  after insert or delete on public.community_event_rsvps
  for each row execute function public.sync_community_event_rsvps();

-- Group membership counter trigger
create or replace function public.sync_community_group_members()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if tg_op = 'INSERT' then
    update public.community_groups
      set members_count = members_count + 1
      where id = new.group_id;
    return new;
  elsif tg_op = 'DELETE' then
    update public.community_groups
      set members_count = greatest(0, members_count - 1)
      where id = old.group_id;
    return old;
  end if;
  return null;
end;
$$;

drop trigger if exists tr_community_group_members_sync on public.community_group_members;
create trigger tr_community_group_members_sync
  after insert or delete on public.community_group_members
  for each row execute function public.sync_community_group_members();

-- ----------------------------------------------------------------------------
-- 9. ROW LEVEL SECURITY (AUTHENTICATED ONLY, CREATOR-SCOPED WRITES)
-- ----------------------------------------------------------------------------
alter table public.community_posts enable row level security;
alter table public.community_replies enable row level security;
alter table public.community_post_upvotes enable row level security;
alter table public.community_reply_upvotes enable row level security;
alter table public.community_events enable row level security;
alter table public.community_event_rsvps enable row level security;
alter table public.community_learning_guides enable row level security;
alter table public.community_groups enable row level security;
alter table public.community_group_members enable row level security;
alter table public.community_user_preferences enable row level security;

-- Posts
drop policy if exists "Community posts read authenticated" on public.community_posts;
create policy "Community posts read authenticated"
  on public.community_posts for select to authenticated using (true);

drop policy if exists "Community posts insert own" on public.community_posts;
create policy "Community posts insert own"
  on public.community_posts for insert to authenticated
  with check (author_id = (select auth.uid()));

drop policy if exists "Community posts update own" on public.community_posts;
create policy "Community posts update own"
  on public.community_posts for update to authenticated
  using (author_id = (select auth.uid()))
  with check (author_id = (select auth.uid()));

drop policy if exists "Community posts delete own" on public.community_posts;
create policy "Community posts delete own"
  on public.community_posts for delete to authenticated
  using (author_id = (select auth.uid()));

-- Replies
drop policy if exists "Community replies read authenticated" on public.community_replies;
create policy "Community replies read authenticated"
  on public.community_replies for select to authenticated using (true);

drop policy if exists "Community replies insert own" on public.community_replies;
create policy "Community replies insert own"
  on public.community_replies for insert to authenticated
  with check (author_id = (select auth.uid()));

drop policy if exists "Community replies delete own" on public.community_replies;
create policy "Community replies delete own"
  on public.community_replies for delete to authenticated
  using (author_id = (select auth.uid()));

-- Post Upvotes
drop policy if exists "Post upvotes read own" on public.community_post_upvotes;
create policy "Post upvotes read own"
  on public.community_post_upvotes for select to authenticated
  using (user_id = (select auth.uid()));

drop policy if exists "Post upvotes insert own" on public.community_post_upvotes;
create policy "Post upvotes insert own"
  on public.community_post_upvotes for insert to authenticated
  with check (user_id = (select auth.uid()));

drop policy if exists "Post upvotes delete own" on public.community_post_upvotes;
create policy "Post upvotes delete own"
  on public.community_post_upvotes for delete to authenticated
  using (user_id = (select auth.uid()));

-- Reply Upvotes
drop policy if exists "Reply upvotes read own" on public.community_reply_upvotes;
create policy "Reply upvotes read own"
  on public.community_reply_upvotes for select to authenticated
  using (user_id = (select auth.uid()));

drop policy if exists "Reply upvotes insert own" on public.community_reply_upvotes;
create policy "Reply upvotes insert own"
  on public.community_reply_upvotes for insert to authenticated
  with check (user_id = (select auth.uid()));

drop policy if exists "Reply upvotes delete own" on public.community_reply_upvotes;
create policy "Reply upvotes delete own"
  on public.community_reply_upvotes for delete to authenticated
  using (user_id = (select auth.uid()));

-- Events
drop policy if exists "Community events read authenticated" on public.community_events;
create policy "Community events read authenticated"
  on public.community_events for select to authenticated using (true);

drop policy if exists "Community events insert own" on public.community_events;
create policy "Community events insert own"
  on public.community_events for insert to authenticated
  with check (created_by = (select auth.uid()));

drop policy if exists "Community events update own" on public.community_events;
create policy "Community events update own"
  on public.community_events for update to authenticated
  using (created_by = (select auth.uid()))
  with check (created_by = (select auth.uid()));

drop policy if exists "Community events delete own" on public.community_events;
create policy "Community events delete own"
  on public.community_events for delete to authenticated
  using (created_by = (select auth.uid()));

-- Event RSVPs
drop policy if exists "Event rsvps read own" on public.community_event_rsvps;
create policy "Event rsvps read own"
  on public.community_event_rsvps for select to authenticated
  using (user_id = (select auth.uid()));

drop policy if exists "Event rsvps insert own" on public.community_event_rsvps;
create policy "Event rsvps insert own"
  on public.community_event_rsvps for insert to authenticated
  with check (user_id = (select auth.uid()));

drop policy if exists "Event rsvps delete own" on public.community_event_rsvps;
create policy "Event rsvps delete own"
  on public.community_event_rsvps for delete to authenticated
  using (user_id = (select auth.uid()));

-- Learning Guides
drop policy if exists "Learning guides read authenticated" on public.community_learning_guides;
create policy "Learning guides read authenticated"
  on public.community_learning_guides for select to authenticated using (true);

drop policy if exists "Learning guides insert own" on public.community_learning_guides;
create policy "Learning guides insert own"
  on public.community_learning_guides for insert to authenticated
  with check (created_by = (select auth.uid()));

drop policy if exists "Learning guides update own" on public.community_learning_guides;
create policy "Learning guides update own"
  on public.community_learning_guides for update to authenticated
  using (created_by = (select auth.uid()))
  with check (created_by = (select auth.uid()));

drop policy if exists "Learning guides delete own" on public.community_learning_guides;
create policy "Learning guides delete own"
  on public.community_learning_guides for delete to authenticated
  using (created_by = (select auth.uid()));

-- Farmer Groups
drop policy if exists "Community groups read authenticated" on public.community_groups;
create policy "Community groups read authenticated"
  on public.community_groups for select to authenticated using (true);

drop policy if exists "Community groups insert own" on public.community_groups;
create policy "Community groups insert own"
  on public.community_groups for insert to authenticated
  with check (created_by = (select auth.uid()));

drop policy if exists "Community groups update own" on public.community_groups;
create policy "Community groups update own"
  on public.community_groups for update to authenticated
  using (created_by = (select auth.uid()))
  with check (created_by = (select auth.uid()));

drop policy if exists "Community groups delete own" on public.community_groups;
create policy "Community groups delete own"
  on public.community_groups for delete to authenticated
  using (created_by = (select auth.uid()));

-- Group Memberships
drop policy if exists "Group members read own" on public.community_group_members;
create policy "Group members read own"
  on public.community_group_members for select to authenticated
  using (user_id = (select auth.uid()));

drop policy if exists "Group members insert own" on public.community_group_members;
create policy "Group members insert own"
  on public.community_group_members for insert to authenticated
  with check (user_id = (select auth.uid()));

drop policy if exists "Group members delete own" on public.community_group_members;
create policy "Group members delete own"
  on public.community_group_members for delete to authenticated
  using (user_id = (select auth.uid()));

-- Per-User Preferences
drop policy if exists "Community prefs read own" on public.community_user_preferences;
create policy "Community prefs read own"
  on public.community_user_preferences for select to authenticated
  using (user_id = (select auth.uid()));

drop policy if exists "Community prefs insert own" on public.community_user_preferences;
create policy "Community prefs insert own"
  on public.community_user_preferences for insert to authenticated
  with check (user_id = (select auth.uid()));

drop policy if exists "Community prefs update own" on public.community_user_preferences;
create policy "Community prefs update own"
  on public.community_user_preferences for update to authenticated
  using (user_id = (select auth.uid()))
  with check (user_id = (select auth.uid()));

-- ----------------------------------------------------------------------------
-- 10. EXPLICIT GRANTS FOR AUTHENTICATED DATA API ACCESS
-- ----------------------------------------------------------------------------
grant usage on schema public to authenticated;
grant select, insert, update, delete on
  public.community_posts,
  public.community_replies,
  public.community_post_upvotes,
  public.community_reply_upvotes,
  public.community_events,
  public.community_event_rsvps,
  public.community_learning_guides,
  public.community_groups,
  public.community_group_members,
  public.community_user_preferences
  to authenticated;
