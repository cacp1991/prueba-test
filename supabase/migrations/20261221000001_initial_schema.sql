-- =============================================================================
-- Saber Pro Practice & Exam Simulator — Initial Schema + RLS
-- =============================================================================

create extension if not exists pgcrypto;

-- 1. Profiles (extends auth.users)
create table if not exists public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  email text unique not null,
  full_name text not null default '',
  avatar_url text,
  role text not null default 'student' check (role in ('student', 'admin')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- 2. Exam Modules (9 configurable modules)
create table if not exists public.exam_modules (
  id uuid primary key default gen_random_uuid(),
  slug text unique not null,
  name text not null,
  category text not null check (category in ('generic', 'specific', 'integral')),
  description text not null,
  icon text not null default 'book-open',
  default_question_count integer not null check (default_question_count > 0),
  default_duration_minutes integer not null check (default_duration_minutes > 0),
  supports_essay boolean not null default false,
  is_active boolean not null default true,
  sort_order integer not null default 0,
  created_at timestamptz not null default now()
);

-- 3. Competencies (Competencia -> Afirmacion -> Evidencia)
create table if not exists public.competencies (
  id uuid primary key default gen_random_uuid(),
  module_id uuid not null references public.exam_modules(id) on delete cascade,
  name text not null,
  affirmation text not null,
  evidence text not null,
  unique (module_id, name)
);

-- 4. Stimuli (shared readings, tables, cases, prompts)
create table if not exists public.stimuli (
  id uuid primary key default gen_random_uuid(),
  module_id uuid not null references public.exam_modules(id) on delete cascade,
  title text not null,
  content_type text not null check (content_type in ('text', 'table', 'diagram', 'conversation', 'prompt')),
  body_markdown text not null,
  media_metadata jsonb not null default '{}'::jsonb,
  source_citation text,
  source_url text,
  license text,
  is_active boolean not null default true,
  created_at timestamptz not null default now()
);

-- 5. Questions
create table if not exists public.questions (
  id uuid primary key default gen_random_uuid(),
  module_id uuid not null references public.exam_modules(id) on delete cascade,
  competency_id uuid not null references public.competencies(id) on delete restrict,
  stimulus_id uuid references public.stimuli(id) on delete set null,
  question_type text not null check (question_type in ('single_choice', 'matching', 'cloze', 'essay')),
  difficulty text not null check (difficulty in ('low', 'medium', 'high')),
  prompt_markdown text not null,
  general_explanation text not null,
  study_tip text,
  origin text not null default 'curated' check (origin in ('curated', 'parametric', 'public_api')),
  fingerprint text unique not null,
  rubric_json jsonb,
  is_active boolean not null default true,
  created_at timestamptz not null default now()
);

-- 6. Question Options
create table if not exists public.question_options (
  id uuid primary key default gen_random_uuid(),
  question_id uuid not null references public.questions(id) on delete cascade,
  label text not null,
  content_markdown text not null,
  is_correct boolean not null default false,
  explanation text not null,
  sort_order integer not null default 0
);

-- 7. Study Resources (open readings, videos, audio, forums)
create table if not exists public.study_resources (
  id uuid primary key default gen_random_uuid(),
  module_id uuid not null references public.exam_modules(id) on delete cascade,
  competency_id uuid references public.competencies(id) on delete set null,
  title text not null,
  resource_type text not null check (resource_type in ('reading', 'video', 'audio', 'forum')),
  url text not null,
  author_or_source text not null,
  license text not null,
  summary text not null,
  is_official boolean not null default false,
  created_at timestamptz not null default now(),
  unique (module_id, url)
);

-- 8. Exam Attempts
create table if not exists public.exam_attempts (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id) on delete cascade,
  module_id uuid not null references public.exam_modules(id) on delete restrict,
  parent_attempt_id uuid references public.exam_attempts(id) on delete set null,
  mode text not null default 'random' check (mode in ('random', 'retry_full', 'retry_incorrect')),
  status text not null default 'in_progress' check (status in ('in_progress', 'completed', 'expired')),
  total_questions integer not null check (total_questions >= 0),
  correct_count integer not null default 0 check (correct_count >= 0),
  score_percentage numeric(5, 2) not null default 0,
  duration_seconds integer not null default 0 check (duration_seconds >= 0),
  time_limit_seconds integer not null check (time_limit_seconds > 0),
  started_at timestamptz not null default now(),
  completed_at timestamptz,
  created_at timestamptz not null default now()
);

-- 9. Attempt Items
create table if not exists public.attempt_items (
  id uuid primary key default gen_random_uuid(),
  attempt_id uuid not null references public.exam_attempts(id) on delete cascade,
  question_id uuid not null references public.questions(id) on delete restrict,
  item_order integer not null,
  option_order jsonb not null default '[]'::jsonb,
  selected_option_id uuid references public.question_options(id) on delete set null,
  essay_response text,
  essay_evaluation jsonb,
  is_correct boolean,
  time_spent_seconds integer not null default 0 check (time_spent_seconds >= 0),
  answered_at timestamptz,
  unique (attempt_id, item_order)
);

-- 10. Content Ingestion Logs
create table if not exists public.content_ingestion_logs (
  id uuid primary key default gen_random_uuid(),
  module_id uuid references public.exam_modules(id) on delete set null,
  source_name text not null,
  status text not null check (status in ('success', 'partial', 'failed')),
  items_created integer not null default 0,
  items_skipped integer not null default 0,
  metadata jsonb not null default '{}'::jsonb,
  triggered_by uuid references public.profiles(id) on delete set null,
  created_at timestamptz not null default now()
);

-- =============================================================================
-- Performance Indexes
-- =============================================================================
create index if not exists idx_competencies_module on public.competencies (module_id);
create index if not exists idx_stimuli_module_active on public.stimuli (module_id, is_active);
create index if not exists idx_questions_module_active on public.questions (module_id, is_active);
create index if not exists idx_questions_stimulus on public.questions (stimulus_id);
create index if not exists idx_question_options_question on public.question_options (question_id);
create index if not exists idx_study_resources_module on public.study_resources (module_id);
create index if not exists idx_attempts_user_created on public.exam_attempts (user_id, created_at desc);
create index if not exists idx_attempts_user_module on public.exam_attempts (user_id, module_id);
create index if not exists idx_attempt_items_attempt_order on public.attempt_items (attempt_id, item_order);

-- =============================================================================
-- Triggers
-- =============================================================================
create or replace function public.set_updated_at()
returns trigger
language plpgsql
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

drop trigger if exists trg_profiles_updated_at on public.profiles;
create trigger trg_profiles_updated_at
  before update on public.profiles
  for each row execute function public.set_updated_at();

create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  insert into public.profiles (id, email, full_name, avatar_url, role)
  values (
    new.id,
    coalesce(new.email, ''),
    coalesce(new.raw_user_meta_data ->> 'full_name', new.raw_user_meta_data ->> 'name', split_part(coalesce(new.email, ''), '@', 1)),
    new.raw_user_meta_data ->> 'avatar_url',
    'student'
  )
  on conflict (id) do nothing;
  return new;
end;
$$;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();

-- =============================================================================
-- Row Level Security (RLS)
-- =============================================================================
alter table public.profiles enable row level security;
alter table public.exam_modules enable row level security;
alter table public.competencies enable row level security;
alter table public.stimuli enable row level security;
alter table public.questions enable row level security;
alter table public.question_options enable row level security;
alter table public.study_resources enable row level security;
alter table public.exam_attempts enable row level security;
alter table public.attempt_items enable row level security;
alter table public.content_ingestion_logs enable row level security;

-- Profiles: user can read and update own profile, cannot escalate role
create policy "profiles_select_own" on public.profiles
  for select to authenticated using (auth.uid() = id);

create policy "profiles_update_own" on public.profiles
  for update to authenticated
  using (auth.uid() = id)
  with check (
    auth.uid() = id
    and role = (select p.role from public.profiles p where p.id = auth.uid())
  );

-- Public catalog (authenticated read-only)
create policy "exam_modules_select_active" on public.exam_modules
  for select to authenticated using (is_active = true);

create policy "competencies_select_all" on public.competencies
  for select to authenticated using (true);

create policy "study_resources_select_all" on public.study_resources
  for select to authenticated using (true);

-- Attempts: strictly scoped to owning user
create policy "attempts_select_own" on public.exam_attempts
  for select to authenticated using (auth.uid() = user_id);

create policy "attempts_insert_own" on public.exam_attempts
  for insert to authenticated with check (auth.uid() = user_id);

create policy "attempts_update_own" on public.exam_attempts
  for update to authenticated using (auth.uid() = user_id) with check (auth.uid() = user_id);

-- Attempt items: scoped through owning attempt
create policy "attempt_items_select_own" on public.attempt_items
  for select to authenticated using (
    exists (
      select 1 from public.exam_attempts a
      where a.id = attempt_items.attempt_id and a.user_id = auth.uid()
    )
  );

create policy "attempt_items_insert_own" on public.attempt_items
  for insert to authenticated with check (
    exists (
      select 1 from public.exam_attempts a
      where a.id = attempt_items.attempt_id and a.user_id = auth.uid()
    )
  );

create policy "attempt_items_update_own" on public.attempt_items
  for update to authenticated using (
    exists (
      select 1 from public.exam_attempts a
      where a.id = attempt_items.attempt_id and a.user_id = auth.uid()
    )
  );

-- Note: stimuli, questions, question_options and content_ingestion_logs have RLS
-- enabled with NO client policies intentionally. They are accessed exclusively by
-- the NestJS backend via service_role so answers/explanations can never leak to
-- clients during an in-progress exam.
