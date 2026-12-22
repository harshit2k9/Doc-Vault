-- ============================================================================
-- Doc-Vault : Secure Digital Document Management System
-- Migration 0001 : core tables
-- ============================================================================

create schema if not exists extensions;
create extension if not exists pgcrypto with schema extensions;

-- ---------------------------------------------------------------------------
-- Reference / org
-- ---------------------------------------------------------------------------
create table public.departments (
  id uuid primary key default gen_random_uuid(),
  name text not null unique,
  code text not null unique,
  kind text not null default 'police'
    check (kind in ('police', 'forensic', 'prosecution', 'court', 'oversight', 'other')),
  created_at timestamptz not null default now()
);

create table public.profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  email text not null,
  full_name text not null default '',
  phone text,
  badge_number text,
  role text not null default 'io'
    check (role in ('admin', 'io', 'inspector', 'forensic', 'chief', 'legal', 'judicial', 'auditor', 'public')),
  department_id uuid references public.departments (id) on delete set null,
  clearance_level integer not null default 2 check (clearance_level between 1 and 5),
  status text not null default 'pending'
    check (status in ('pending', 'active', 'rejected', 'suspended')),
  status_reason text,
  last_login_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- ---------------------------------------------------------------------------
-- Cases
-- ---------------------------------------------------------------------------
create sequence public.case_number_seq start 1;
create sequence public.document_number_seq start 1;
create sequence public.evidence_number_seq start 1;

create table public.cases (
  id uuid primary key default gen_random_uuid(),
  case_number text not null unique
    default ('CR-' || to_char(now(), 'YYYY') || '-' || lpad(nextval('public.case_number_seq')::text, 4, '0')),
  title text not null check (char_length(trim(title)) between 2 and 200),
  description text,
  case_type text not null default 'Criminal',
  fir_number text,
  police_station text,
  court_name text,
  status text not null default 'open'
    check (status in ('open', 'investigating', 'chargesheet_filed', 'in_court', 'closed')),
  classification_level integer not null default 2 check (classification_level between 1 and 5),
  lead_investigator_id uuid references public.profiles (id) on delete set null,
  department_id uuid references public.departments (id) on delete set null,
  created_by uuid default auth.uid() references public.profiles (id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.case_members (
  case_id uuid not null references public.cases (id) on delete cascade,
  user_id uuid not null references public.profiles (id) on delete cascade,
  role_on_case text not null default 'member' check (role_on_case in ('lead', 'member', 'observer')),
  added_by uuid default auth.uid() references public.profiles (id) on delete set null,
  added_at timestamptz not null default now(),
  primary key (case_id, user_id)
);

-- ---------------------------------------------------------------------------
-- Evidence & chain of custody
-- ---------------------------------------------------------------------------
create table public.evidence_items (
  id uuid primary key default gen_random_uuid(),
  case_id uuid not null references public.cases (id) on delete cascade,
  evidence_number text not null unique
    default ('EVD-' || to_char(now(), 'YYYY') || '-' || lpad(nextval('public.evidence_number_seq')::text, 4, '0')),
  title text not null check (char_length(trim(title)) between 2 and 200),
  evidence_type text not null default 'Physical',
  description text,
  storage_location text,
  current_status text not null default 'in_custody'
    check (current_status in ('in_custody', 'with_forensic', 'in_court', 'returned', 'disposed')),
  seized_at timestamptz,
  seized_by_name text,
  current_custodian_id uuid references public.profiles (id) on delete set null,
  created_by uuid default auth.uid() references public.profiles (id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.custody_transfers (
  id uuid primary key default gen_random_uuid(),
  evidence_id uuid not null references public.evidence_items (id) on delete cascade,
  from_custodian_id uuid references public.profiles (id) on delete set null,
  to_custodian_id uuid references public.profiles (id) on delete set null,
  purpose text not null,
  condition_notes text,
  transferred_by uuid default auth.uid() references public.profiles (id) on delete set null,
  created_at timestamptz not null default now()
);

-- ---------------------------------------------------------------------------
-- Documents, versions, signatures, shares
-- ---------------------------------------------------------------------------
create table public.documents (
  id uuid primary key default gen_random_uuid(),
  case_id uuid not null references public.cases (id) on delete cascade,
  evidence_item_id uuid references public.evidence_items (id) on delete set null,
  document_number text not null unique
    default ('DOC-' || to_char(now(), 'YYYY') || '-' || lpad(nextval('public.document_number_seq')::text, 5, '0')),
  title text not null check (char_length(trim(title)) between 2 and 200),
  description text,
  document_type text not null
    check (document_type in ('FIR', 'Case Report', 'Evidence', 'Forensic Report', 'Witness Statement',
                             'Charge Sheet', 'Court Filing', 'Legal Notice', 'Judgment', 'Other')),
  confidentiality_level integer not null default 2 check (confidentiality_level between 1 and 5),
  current_version integer not null default 0 check (current_version >= 0),
  is_public boolean not null default false,
  is_locked boolean not null default false,
  created_by uuid default auth.uid() references public.profiles (id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.document_versions (
  id uuid primary key default gen_random_uuid(),
  document_id uuid not null references public.documents (id) on delete cascade,
  version_number integer not null check (version_number >= 1),
  storage_path text not null unique,
  file_name text not null,
  file_size_bytes bigint not null check (file_size_bytes >= 0),
  file_mime_type text not null default 'application/octet-stream',
  sha256_checksum text not null check (sha256_checksum ~ '^[0-9a-f]{64}$'),
  notes text,
  uploaded_by uuid default auth.uid() references public.profiles (id) on delete set null,
  uploaded_at timestamptz not null default now(),
  unique (document_id, version_number)
);

create table public.digital_signatures (
  id uuid primary key default gen_random_uuid(),
  version_id uuid not null references public.document_versions (id) on delete cascade,
  document_id uuid not null references public.documents (id) on delete cascade,
  signer_id uuid not null references public.profiles (id) on delete cascade,
  signer_name text not null,
  signature_hash text not null,
  algorithm text not null default 'SHA-256',
  signed_at timestamptz not null default now(),
  unique (version_id, signer_id)
);

create table public.document_shares (
  id uuid primary key default gen_random_uuid(),
  document_id uuid not null references public.documents (id) on delete cascade,
  shared_by uuid not null default auth.uid() references public.profiles (id) on delete cascade,
  target_department_id uuid references public.departments (id) on delete cascade,
  target_user_id uuid references public.profiles (id) on delete cascade,
  access_level text not null default 'view' check (access_level in ('view', 'download')),
  reason text,
  expires_at timestamptz,
  revoked_at timestamptz,
  created_at timestamptz not null default now(),
  check (target_department_id is not null or target_user_id is not null)
);

-- ---------------------------------------------------------------------------
-- Audit trail (append-only, hash chained)
-- ---------------------------------------------------------------------------
create table public.audit_logs (
  id bigint generated always as identity primary key,
  created_at timestamptz not null default now(),
  actor_id uuid,
  actor_name text not null default 'System',
  actor_role text,
  action text not null,
  entity_type text,
  entity_id uuid,
  case_id uuid,
  document_id uuid,
  details jsonb not null default '{}'::jsonb,
  prev_hash text,
  entry_hash text not null default ''
);

-- ---------------------------------------------------------------------------
-- Indexes
-- ---------------------------------------------------------------------------
create index cases_department_idx on public.cases (department_id);
create index cases_status_idx on public.cases (status);
create index case_members_user_idx on public.case_members (user_id);
create index documents_case_idx on public.documents (case_id);
create index documents_type_idx on public.documents (document_type);
create index documents_created_by_idx on public.documents (created_by);
create index document_versions_document_idx on public.document_versions (document_id);
create index digital_signatures_document_idx on public.digital_signatures (document_id);
create index document_shares_document_idx on public.document_shares (document_id);
create index document_shares_target_user_idx on public.document_shares (target_user_id);
create index document_shares_target_department_idx on public.document_shares (target_department_id);
create index evidence_items_case_idx on public.evidence_items (case_id);
create index custody_transfers_evidence_idx on public.custody_transfers (evidence_id);
create index audit_logs_created_idx on public.audit_logs (created_at desc);
create index audit_logs_document_idx on public.audit_logs (document_id);
create index audit_logs_case_idx on public.audit_logs (case_id);
create index audit_logs_actor_idx on public.audit_logs (actor_id);
create index audit_logs_action_idx on public.audit_logs (action);
create index profiles_status_idx on public.profiles (status);
create index profiles_department_idx on public.profiles (department_id);
