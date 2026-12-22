-- ============================================================================
-- Doc-Vault : Secure Digital Document Management System
-- Migration 0002 : access control, audit chain, RPCs, views, storage
-- ============================================================================

-- ---------------------------------------------------------------------------
-- A. Identity & access helpers (all SECURITY DEFINER, fixed search_path)
-- ---------------------------------------------------------------------------
create or replace function public.safe_uuid(p text) returns uuid
language plpgsql immutable as $$
begin
  return p::uuid;
exception when others then
  return null;
end $$;

create or replace function public.app_is_active() returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.profiles where id = auth.uid() and status = 'active');
$$;

create or replace function public.app_role() returns text
language sql stable security definer set search_path = public as $$
  select role from public.profiles where id = auth.uid();
$$;

create or replace function public.app_clearance() returns integer
language sql stable security definer set search_path = public as $$
  select coalesce((select clearance_level from public.profiles where id = auth.uid()), 0);
$$;

create or replace function public.app_department() returns uuid
language sql stable security definer set search_path = public as $$
  select department_id from public.profiles where id = auth.uid();
$$;

create or replace function public.app_is_admin() returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.profiles where id = auth.uid() and status = 'active' and role = 'admin');
$$;

create or replace function public.app_can_view_all() returns boolean
language sql stable security definer set search_path = public as $$
  select exists (
    select 1 from public.profiles
    where id = auth.uid() and status = 'active' and role in ('admin', 'auditor', 'chief')
  );
$$;

create or replace function public.has_public_document(p_case uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (
    select 1 from public.documents d
    where d.case_id = p_case and d.is_public and d.confidentiality_level = 1
  );
$$;

create or replace function public.can_view_case(p_case uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (
    select 1
    from public.profiles p
    join public.cases c on c.id = p_case
    where p.id = auth.uid()
      and p.status = 'active'
      and p.role <> 'public'
      and (p.role = 'admin' or c.classification_level <= p.clearance_level)
      and (
        p.role in ('admin', 'auditor', 'chief')
        or c.lead_investigator_id = p.id
        or exists (select 1 from public.case_members m where m.case_id = c.id and m.user_id = p.id)
        or (p.role in ('inspector', 'io') and c.department_id = p.department_id)
      )
  );
$$;

create or replace function public.can_manage_case(p_case uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (
    select 1
    from public.profiles p
    join public.cases c on c.id = p_case
    where p.id = auth.uid()
      and p.status = 'active'
      and p.role <> 'public'
      and (
        p.role = 'admin'
        or c.lead_investigator_id = p.id
        or (p.role = 'inspector' and c.department_id is not null and c.department_id = p.department_id)
      )
  );
$$;

create or replace function public.can_upload_to_case(p_case uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (
    select 1
    from public.profiles p
    join public.cases c on c.id = p_case
    where p.id = auth.uid()
      and p.status = 'active'
      and p.role in ('admin', 'io', 'inspector', 'forensic', 'legal', 'judicial')
      and c.status <> 'closed'
      and (
        p.role = 'admin'
        or c.lead_investigator_id = p.id
        or exists (select 1 from public.case_members m where m.case_id = c.id and m.user_id = p.id)
        or (p.role in ('io', 'inspector') and c.department_id is not null and c.department_id = p.department_id)
      )
  );
$$;

create or replace function public.is_document_shared(p_doc uuid, p_min_level text default 'view') returns boolean
language sql stable security definer set search_path = public as $$
  select exists (
    select 1
    from public.document_shares s
    join public.profiles p on p.id = auth.uid() and p.status = 'active'
    where s.document_id = p_doc
      and s.revoked_at is null
      and (s.expires_at is null or s.expires_at > now())
      and (
        s.target_user_id = p.id
        or (
          s.target_department_id is not null
          and p.role <> 'public'
          and s.target_department_id = p.department_id
        )
      )
      and (p_min_level = 'view' or p.role = 'admin' or s.access_level = 'download')
  );
$$;

create or replace function public.can_view_document(p_doc uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (
    select 1
    from public.documents d
    join public.profiles p on p.id = auth.uid()
    where d.id = p_doc
      and p.status = 'active'
      and (p.role = 'admin' or d.confidentiality_level <= p.clearance_level)
      and (
        public.can_view_case(d.case_id)
        or public.is_document_shared(d.id)
        or (p.role = 'public' and d.is_public and d.confidentiality_level = 1)
      )
  );
$$;

create or replace function public.can_download_document(p_doc uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select public.can_view_document(p_doc) and exists (
    select 1
    from public.documents d
    join public.profiles p on p.id = auth.uid()
    where d.id = p_doc
      and p.status = 'active'
      and (
        p.role = 'admin'
        or public.can_view_case(d.case_id)
        or (p.role = 'public' and d.is_public and d.confidentiality_level = 1)
        or public.is_document_shared(d.id, 'download')
      )
  );
$$;

create or replace function public.can_act_on_document(p_doc uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select public.app_is_active()
    and public.app_role() <> 'public'
    and public.can_view_document(p_doc);
$$;

create or replace function public.can_view_evidence(p_evidence uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (
    select 1 from public.evidence_items e
    where e.id = p_evidence and public.can_view_case(e.case_id)
  );
$$;

-- ---------------------------------------------------------------------------
-- B. Audit chain
-- ---------------------------------------------------------------------------
create or replace function public.audit_entry_hash(
  p_prev text,
  p_action text,
  p_actor uuid,
  p_entity_type text,
  p_entity_id uuid,
  p_details jsonb,
  p_created_at timestamptz
) returns text
language sql stable set search_path = public, extensions as $$
  select encode(
    extensions.digest(
      coalesce(p_prev, 'GENESIS') || '|' || p_action || '|' || coalesce(p_actor::text, '') || '|' ||
      coalesce(p_entity_type, '') || '|' || coalesce(p_entity_id::text, '') || '|' ||
      coalesce(p_details::text, '{}') || '|' ||
      to_char(p_created_at at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.US"Z"'),
      'sha256'
    ),
    'hex'
  );
$$;

create or replace function public.write_audit(
  p_action text,
  p_entity_type text default null,
  p_entity_id uuid default null,
  p_case_id uuid default null,
  p_document_id uuid default null,
  p_details jsonb default '{}'::jsonb,
  p_actor uuid default null,
  p_actor_name text default null,
  p_actor_role text default null
) returns text
language plpgsql security definer set search_path = public, extensions as $$
declare
  v_actor uuid := coalesce(p_actor, auth.uid());
  v_name text := p_actor_name;
  v_role text := p_actor_role;
  v_prev text;
  v_now timestamptz := clock_timestamp();
  v_details jsonb := coalesce(p_details, '{}'::jsonb);
  v_hash text;
begin
  perform pg_advisory_xact_lock(918273645);

  select entry_hash into v_prev from public.audit_logs order by id desc limit 1;

  if v_name is null and v_actor is not null then
    select full_name, role into v_name, v_role from public.profiles where id = v_actor;
  end if;

  v_hash := public.audit_entry_hash(v_prev, p_action, v_actor, p_entity_type, p_entity_id, v_details, v_now);

  insert into public.audit_logs
    (created_at, actor_id, actor_name, actor_role, action, entity_type, entity_id,
     case_id, document_id, details, prev_hash, entry_hash)
  values
    (v_now, v_actor, coalesce(v_name, 'System'), v_role, p_action, p_entity_type, p_entity_id,
     p_case_id, p_document_id, v_details, v_prev, v_hash);

  return v_hash;
end $$;

create or replace function public.changed_fields(p_old jsonb, p_new jsonb) returns jsonb
language sql immutable as $$
  select coalesce(jsonb_agg(k order by k), '[]'::jsonb)
  from jsonb_object_keys(p_new) as k
  where k not in ('updated_at', 'last_login_at')
    and (p_old -> k) is distinct from (p_new -> k);
$$;

-- ---------------------------------------------------------------------------
-- C. Row triggers
-- ---------------------------------------------------------------------------
create or replace function public.set_updated_at() returns trigger
language plpgsql as $$
begin
  new.updated_at = now();
  return new;
end $$;

create or replace function public.audit_documents_row() returns trigger
language plpgsql security definer set search_path = public, extensions as $$
declare v_changed jsonb;
begin
  if tg_op = 'INSERT' then
    perform public.write_audit('DOCUMENT_CREATED', 'document', new.id, new.case_id, new.id,
      jsonb_build_object('document_number', new.document_number, 'title', new.title,
                         'document_type', new.document_type,
                         'confidentiality_level', new.confidentiality_level, 'is_public', new.is_public));
    return new;
  elsif tg_op = 'UPDATE' then
    v_changed := public.changed_fields(to_jsonb(old), to_jsonb(new));
    if jsonb_array_length(v_changed) > 0 then
      perform public.write_audit('DOCUMENT_UPDATED', 'document', new.id, new.case_id, new.id,
        jsonb_build_object('changed', v_changed, 'document_number', new.document_number, 'title', new.title));
    end if;
    return new;
  else
    perform public.write_audit('DOCUMENT_DELETED', 'document', old.id, old.case_id, old.id,
      jsonb_build_object('document_number', old.document_number, 'title', old.title));
    return old;
  end if;
end $$;

create or replace function public.audit_document_versions_row() returns trigger
language plpgsql security definer set search_path = public, extensions as $$
declare v_case uuid;
begin
  if new.version_number > 1 then
    select case_id into v_case from public.documents where id = new.document_id;
    perform public.write_audit('DOCUMENT_VERSION_ADDED', 'document_version', new.id, v_case, new.document_id,
      jsonb_build_object('version', new.version_number, 'file_name', new.file_name,
                         'size_bytes', new.file_size_bytes, 'sha256', new.sha256_checksum));
  end if;
  return new;
end $$;

create or replace function public.audit_signatures_row() returns trigger
language plpgsql security definer set search_path = public, extensions as $$
declare v_case uuid;
begin
  select case_id into v_case from public.documents where id = new.document_id;
  perform public.write_audit('DOCUMENT_SIGNED', 'document_version', new.version_id, v_case, new.document_id,
    jsonb_build_object('signature_id', new.id, 'version_id', new.version_id, 'signer_name', new.signer_name,
                       'algorithm', new.algorithm, 'signature_hash', new.signature_hash));
  return new;
end $$;

create or replace function public.audit_shares_row() returns trigger
language plpgsql security definer set search_path = public, extensions as $$
declare v_case uuid;
begin
  select case_id into v_case from public.documents where id = new.document_id;
  if tg_op = 'INSERT' then
    perform public.write_audit('DOCUMENT_SHARED', 'document_share', new.id, v_case, new.document_id,
      jsonb_build_object('share_id', new.id, 'target_department_id', new.target_department_id,
                         'target_user_id', new.target_user_id, 'access_level', new.access_level,
                         'expires_at', new.expires_at, 'reason', new.reason));
    return new;
  end if;
  if old.revoked_at is null and new.revoked_at is not null then
    perform public.write_audit('SHARE_REVOKED', 'document_share', new.id, v_case, new.document_id,
      jsonb_build_object('share_id', new.id));
  else
    perform public.write_audit('SHARE_UPDATED', 'document_share', new.id, v_case, new.document_id,
      jsonb_build_object('share_id', new.id, 'access_level', new.access_level, 'expires_at', new.expires_at));
  end if;
  return new;
end $$;

create or replace function public.audit_cases_row() returns trigger
language plpgsql security definer set search_path = public, extensions as $$
declare v_changed jsonb;
begin
  if tg_op = 'INSERT' then
    perform public.write_audit('CASE_CREATED', 'case', new.id, new.id, null,
      jsonb_build_object('case_number', new.case_number, 'title', new.title, 'status', new.status,
                         'classification_level', new.classification_level));
    return new;
  elsif tg_op = 'UPDATE' then
    v_changed := public.changed_fields(to_jsonb(old), to_jsonb(new));
    if jsonb_array_length(v_changed) > 0 then
      perform public.write_audit('CASE_UPDATED', 'case', new.id, new.id, null,
        jsonb_build_object('changed', v_changed, 'case_number', new.case_number, 'status', new.status));
    end if;
    return new;
  else
    perform public.write_audit('CASE_DELETED', 'case', old.id, old.id, null,
      jsonb_build_object('case_number', old.case_number, 'title', old.title));
    return old;
  end if;
end $$;

create or replace function public.audit_case_members_row() returns trigger
language plpgsql security definer set search_path = public, extensions as $$
begin
  if tg_op = 'INSERT' then
    perform public.write_audit('CASE_MEMBER_ADDED', 'case', new.case_id, new.case_id, null,
      jsonb_build_object('user_id', new.user_id, 'role_on_case', new.role_on_case));
    return new;
  else
    perform public.write_audit('CASE_MEMBER_REMOVED', 'case', old.case_id, old.case_id, null,
      jsonb_build_object('user_id', old.user_id, 'role_on_case', old.role_on_case));
    return old;
  end if;
end $$;

create or replace function public.audit_evidence_row() returns trigger
language plpgsql security definer set search_path = public, extensions as $$
declare v_changed jsonb;
begin
  if tg_op = 'INSERT' then
    perform public.write_audit('EVIDENCE_ADDED', 'evidence', new.id, new.case_id, null,
      jsonb_build_object('evidence_number', new.evidence_number, 'title', new.title,
                         'evidence_type', new.evidence_type, 'storage_location', new.storage_location));
    return new;
  elsif tg_op = 'UPDATE' then
    v_changed := public.changed_fields(to_jsonb(old), to_jsonb(new));
    if jsonb_array_length(v_changed) > 0 then
      perform public.write_audit('EVIDENCE_UPDATED', 'evidence', new.id, new.case_id, null,
        jsonb_build_object('changed', v_changed, 'evidence_number', new.evidence_number));
    end if;
    return new;
  else
    perform public.write_audit('EVIDENCE_REMOVED', 'evidence', old.id, old.case_id, null,
      jsonb_build_object('evidence_number', old.evidence_number, 'title', old.title));
    return old;
  end if;
end $$;

create or replace function public.audit_custody_row() returns trigger
language plpgsql security definer set search_path = public, extensions as $$
declare v_case uuid;
begin
  select case_id into v_case from public.evidence_items where id = new.evidence_id;
  perform public.write_audit('CUSTODY_TRANSFERRED', 'evidence', new.evidence_id, v_case, null,
    jsonb_build_object('transfer_id', new.id, 'from_custodian_id', new.from_custodian_id,
                       'to_custodian_id', new.to_custodian_id, 'purpose', new.purpose));
  return new;
end $$;

create or replace function public.audit_profiles_row() returns trigger
language plpgsql security definer set search_path = public, extensions as $$
declare
  v_changed jsonb;
  v_action text;
  v_details jsonb;
begin
  if tg_op = 'INSERT' then
    perform public.write_audit('USER_REGISTERED', 'profile', new.id, null, null,
      jsonb_build_object('email', new.email, 'full_name', new.full_name, 'role', new.role,
                         'department_id', new.department_id));
    return new;
  elsif tg_op = 'UPDATE' then
    if new.status is distinct from old.status then
      v_action := 'USER_' || upper(new.status);
      v_details := jsonb_build_object('previous_status', old.status, 'status', new.status,
                                      'reason', new.status_reason, 'role', new.role,
                                      'clearance_level', new.clearance_level, 'email', new.email);
    else
      v_changed := public.changed_fields(to_jsonb(old), to_jsonb(new));
      if jsonb_array_length(v_changed) = 0 then
        return new;
      end if;
      v_action := 'USER_PROFILE_UPDATED';
      if v_changed ? 'role' or v_changed ? 'clearance_level' or v_changed ? 'department_id' then
        v_action := 'USER_ACCESS_UPDATED';
      end if;
      v_details := jsonb_build_object('changed', v_changed, 'email', new.email);
    end if;
    perform public.write_audit(v_action, 'profile', new.id, null, null, v_details);
    return new;
  else
    perform public.write_audit('USER_DELETED', 'profile', old.id, null, null,
      jsonb_build_object('email', old.email));
    return old;
  end if;
end $$;

-- New auth user -> pending profile (role is requested, never admin)
create or replace function public.handle_new_user() returns trigger
language plpgsql security definer set search_path = public as $$
declare
  v_role text;
  v_dept uuid;
begin
  v_role := case
    when new.raw_user_meta_data ->> 'role' in ('io', 'inspector', 'forensic', 'chief', 'legal', 'judicial', 'auditor', 'public')
      then new.raw_user_meta_data ->> 'role'
    else 'io'
  end;
  v_dept := public.safe_uuid(new.raw_user_meta_data ->> 'department_id');
  if v_dept is not null and not exists (select 1 from public.departments where id = v_dept) then
    v_dept := null;
  end if;
  insert into public.profiles (id, email, full_name, phone, badge_number, role, department_id, clearance_level, status)
  values (
    new.id,
    new.email,
    coalesce(nullif(trim(new.raw_user_meta_data ->> 'full_name'), ''), split_part(new.email, '@', 1)),
    nullif(trim(new.raw_user_meta_data ->> 'phone'), ''),
    nullif(trim(new.raw_user_meta_data ->> 'badge_number'), ''),
    v_role,
    v_dept,
    2,
    'pending'
  )
  on conflict (id) do nothing;
  return new;
end $$;

-- Cases : fill owner fields before insert, add creator as member after insert
create or replace function public.cases_before_insert() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if new.created_by is null then
    new.created_by := auth.uid();
  end if;
  if new.lead_investigator_id is null then
    new.lead_investigator_id := new.created_by;
  end if;
  if new.department_id is null and new.created_by is not null then
    select department_id into new.department_id from public.profiles where id = new.created_by;
  end if;
  return new;
end $$;

create or replace function public.cases_after_insert() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if new.created_by is not null then
    insert into public.case_members (case_id, user_id, role_on_case, added_by)
    values (new.id, new.created_by, 'lead', new.created_by)
    on conflict (case_id, user_id) do nothing;
  end if;
  return new;
end $$;

-- ---------------------------------------------------------------------------
-- D. RPCs
-- ---------------------------------------------------------------------------
create or replace function public.signature_hash(p_checksum text, p_signer uuid, p_signed_at timestamptz) returns text
language sql stable set search_path = public, extensions as $$
  select encode(
    extensions.digest(
      p_checksum || '|' || p_signer::text || '|' ||
      to_char(p_signed_at at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.MS"Z"'),
      'sha256'
    ),
    'hex'
  );
$$;

create or replace function public.create_document(
  p_id uuid,
  p_case_id uuid,
  p_title text,
  p_document_type text,
  p_confidentiality integer,
  p_storage_path text,
  p_file_name text,
  p_file_size bigint,
  p_mime text,
  p_sha256 text,
  p_description text default null,
  p_evidence_item_id uuid default null,
  p_is_public boolean default false,
  p_notes text default null
) returns public.documents
language plpgsql security definer set search_path = public, extensions as $$
declare
  v_doc public.documents;
  v_uid uuid := auth.uid();
begin
  if v_uid is null then
    raise exception 'Authentication required.' using errcode = '42501';
  end if;
  if not public.can_upload_to_case(p_case_id) then
    raise exception 'You do not have permission to add documents to this case.' using errcode = '42501';
  end if;
  if p_confidentiality is null or p_confidentiality not between 1 and 5 then
    raise exception 'Invalid confidentiality level.';
  end if;
  if p_is_public and p_confidentiality <> 1 then
    raise exception 'Public documents must have confidentiality level 1.';
  end if;
  if public.app_role() <> 'admin' and p_confidentiality > public.app_clearance() then
    raise exception 'Confidentiality level exceeds your security clearance.';
  end if;
  if p_title is null or char_length(trim(p_title)) < 2 then
    raise exception 'Title is required.';
  end if;
  if p_sha256 is null or p_sha256 !~ '^[0-9a-f]{64}$' then
    raise exception 'Invalid SHA-256 checksum.';
  end if;
  if p_file_size is null or p_file_size < 0 then
    raise exception 'Invalid file size.';
  end if;
  if p_evidence_item_id is not null and not exists (
    select 1 from public.evidence_items e where e.id = p_evidence_item_id and e.case_id = p_case_id
  ) then
    raise exception 'Evidence item does not belong to this case.';
  end if;
  if p_storage_path not like 'cases/' || p_case_id::text || '/' || p_id::text || '/v1/%' then
    raise exception 'Invalid storage path.';
  end if;
  if exists (select 1 from public.documents where id = p_id) then
    raise exception 'Document id already exists.';
  end if;

  insert into public.documents
    (id, case_id, evidence_item_id, title, description, document_type,
     confidentiality_level, current_version, is_public, created_by)
  values
    (p_id, p_case_id, p_evidence_item_id, trim(p_title), p_description, p_document_type,
     p_confidentiality, 1, coalesce(p_is_public, false), v_uid)
  returning * into v_doc;

  insert into public.document_versions
    (document_id, version_number, storage_path, file_name, file_size_bytes, file_mime_type,
     sha256_checksum, notes, uploaded_by)
  values
    (p_id, 1, p_storage_path, p_file_name, p_file_size, coalesce(p_mime, 'application/octet-stream'),
     p_sha256, p_notes, v_uid);

  perform public.write_audit('DOCUMENT_UPLOADED', 'document', p_id, p_case_id, p_id,
    jsonb_build_object('document_number', v_doc.document_number, 'file_name', p_file_name,
                       'size_bytes', p_file_size, 'sha256', p_sha256, 'version', 1));

  return v_doc;
end $$;

create or replace function public.add_document_version(
  p_document_id uuid,
  p_storage_path text,
  p_file_name text,
  p_file_size bigint,
  p_mime text,
  p_sha256 text,
  p_notes text default null
) returns public.document_versions
language plpgsql security definer set search_path = public, extensions as $$
declare
  v_doc public.documents;
  v_next integer;
  v_ver public.document_versions;
  v_uid uuid := auth.uid();
begin
  if v_uid is null then
    raise exception 'Authentication required.' using errcode = '42501';
  end if;
  select * into v_doc from public.documents where id = p_document_id for update;
  if not found then
    raise exception 'Document not found.' using errcode = 'P0002';
  end if;
  if not public.can_upload_to_case(v_doc.case_id) then
    raise exception 'You do not have permission to add versions to this document.' using errcode = '42501';
  end if;
  if v_doc.is_locked then
    raise exception 'Document is locked and cannot be changed.';
  end if;
  if p_sha256 is null or p_sha256 !~ '^[0-9a-f]{64}$' then
    raise exception 'Invalid SHA-256 checksum.';
  end if;
  if p_file_size is null or p_file_size < 0 then
    raise exception 'Invalid file size.';
  end if;
  v_next := v_doc.current_version + 1;

  if p_storage_path not like 'cases/' || v_doc.case_id::text || '/' || p_document_id::text || '/v' || v_next::text || '/%' then
    raise exception 'Invalid storage path.';
  end if;

  insert into public.document_versions
    (document_id, version_number, storage_path, file_name, file_size_bytes, file_mime_type,
     sha256_checksum, notes, uploaded_by)
  values
    (p_document_id, v_next, p_storage_path, p_file_name, p_file_size,
     coalesce(p_mime, 'application/octet-stream'), p_sha256, p_notes, v_uid)
  returning * into v_ver;

  update public.documents set current_version = v_next, updated_at = now() where id = p_document_id;

  return v_ver;
end $$;

create or replace function public.sign_document_version(p_version_id uuid) returns public.digital_signatures
language plpgsql security definer set search_path = public, extensions as $$
declare
  v_ver public.document_versions;
  v_sig public.digital_signatures;
  v_uid uuid := auth.uid();
  v_name text;
  v_now timestamptz := date_trunc('milliseconds', clock_timestamp());
begin
  if v_uid is null then
    raise exception 'Authentication required.' using errcode = '42501';
  end if;
  select * into v_ver from public.document_versions where id = p_version_id;
  if not found then
    raise exception 'Document version not found.' using errcode = 'P0002';
  end if;
  if not public.can_act_on_document(v_ver.document_id) then
    raise exception 'You do not have permission to sign this document.' using errcode = '42501';
  end if;
  select full_name into v_name from public.profiles where id = v_uid;

  insert into public.digital_signatures
    (version_id, document_id, signer_id, signer_name, signature_hash, signed_at)
  values
    (p_version_id, v_ver.document_id, v_uid, coalesce(v_name, 'Unknown'), 
     public.signature_hash(v_ver.sha256_checksum, v_uid, v_now), v_now)
  on conflict (version_id, signer_id) do update
    set signature_hash = excluded.signature_hash,
        signed_at = excluded.signed_at,
        signer_name = excluded.signer_name
  returning * into v_sig;

  return v_sig;
end $$;

create or replace function public.verify_document_integrity(p_document_id uuid) returns jsonb
language plpgsql stable security definer set search_path = public, extensions as $$
declare
  v_doc public.documents;
  v_ver public.document_versions;
  v_sigs jsonb;
begin
  if not public.can_view_document(p_document_id) then
    raise exception 'Access denied.' using errcode = '42501';
  end if;
  select * into v_doc from public.documents where id = p_document_id;
  if not found then
    raise exception 'Document not found.' using errcode = 'P0002';
  end if;
  select * into v_ver from public.document_versions
    where document_id = p_document_id and version_number = v_doc.current_version;

  select coalesce(jsonb_agg(jsonb_build_object(
      'signature_id', s.id,
      'signer_id', s.signer_id,
      'signer_name', s.signer_name,
      'signed_at', s.signed_at,
      'stored_hash', s.signature_hash,
      'expected_hash', public.signature_hash(v_ver.sha256_checksum, s.signer_id, s.signed_at),
      'valid', s.signature_hash = public.signature_hash(v_ver.sha256_checksum, s.signer_id, s.signed_at)
    ) order by s.signed_at), '[]'::jsonb)
  into v_sigs
  from public.digital_signatures s
  where s.version_id = v_ver.id;

  return jsonb_build_object(
    'document_id', p_document_id,
    'version_number', v_ver.version_number,
    'sha256_checksum', v_ver.sha256_checksum,
    'file_name', v_ver.file_name,
    'uploaded_at', v_ver.uploaded_at,
    'signatures', v_sigs,
    'signature_count', jsonb_array_length(v_sigs)
  );
end $$;

create or replace function public.admin_update_user(
  p_user_id uuid,
  p_status text default null,
  p_role text default null,
  p_clearance integer default null,
  p_department_id uuid default null,
  p_reason text default null
) returns public.profiles
language plpgsql security definer set search_path = public as $$
declare v_profile public.profiles;
begin
  if not public.app_is_admin() then
    raise exception 'Only administrators can review accounts.' using errcode = '42501';
  end if;
  if p_user_id = auth.uid() and p_status is not null and p_status <> 'active' then
    raise exception 'You cannot deactivate your own account.';
  end if;
  if p_role is not null and p_role not in ('admin', 'io', 'inspector', 'forensic', 'chief', 'legal', 'judicial', 'auditor', 'public') then
    raise exception 'Invalid role.';
  end if;
  if p_clearance is not null and p_clearance not between 1 and 5 then
    raise exception 'Invalid clearance level.';
  end if;
  update public.profiles set
    status = coalesce(p_status, status),
    role = coalesce(p_role, role),
    clearance_level = coalesce(p_clearance, clearance_level),
    department_id = case when p_department_id is not null then p_department_id else department_id end,
    status_reason = case when p_status is not null then p_reason else status_reason end
  where id = p_user_id
  returning * into v_profile;
  if not found then
    raise exception 'User not found.' using errcode = 'P0002';
  end if;
  return v_profile;
end $$;

create or replace function public.log_activity(
  p_action text,
  p_entity_type text default null,
  p_entity_id uuid default null,
  p_case_id uuid default null,
  p_document_id uuid default null,
  p_details jsonb default '{}'::jsonb
) returns void
language plpgsql security definer set search_path = public, extensions as $$
begin
  if auth.uid() is null then
    return;
  end if;
  if p_action not in ('LOGIN', 'LOGOUT', 'PASSWORD_CHANGED', 'MFA_ENROLLED', 'MFA_UNENROLLED',
                      'DOCUMENT_VIEWED', 'DOCUMENT_DOWNLOADED', 'REPORT_VIEWED') then
    raise exception 'Unsupported activity action.';
  end if;
  if p_document_id is not null and not public.can_view_document(p_document_id) then
    raise exception 'Access denied.' using errcode = '42501';
  end if;
  if p_action = 'LOGIN' then
    update public.profiles set last_login_at = now() where id = auth.uid();
  end if;
  perform public.write_audit(p_action, p_entity_type, p_entity_id, p_case_id, p_document_id,
                             coalesce(p_details, '{}'::jsonb));
end $$;

create or replace function public.verify_audit_chain() returns jsonb
language plpgsql stable security definer set search_path = public, extensions as $$
declare
  r record;
  v_prev text := null;
  v_calc text;
  v_verified integer := 0;
  v_total integer := 0;
  v_broken bigint := null;
begin
  if not public.app_is_active() then
    raise exception 'Access denied.' using errcode = '42501';
  end if;
  select count(*) into v_total from public.audit_logs;
  for r in select * from public.audit_logs order by id asc loop
    v_calc := public.audit_entry_hash(v_prev, r.action, r.actor_id, r.entity_type, r.entity_id,
                                      r.details, r.created_at);
    if v_calc is distinct from r.entry_hash or r.prev_hash is distinct from v_prev then
      v_broken := r.id;
      exit;
    end if;
    v_prev := r.entry_hash;
    v_verified := v_verified + 1;
  end loop;
  return jsonb_build_object(
    'is_valid', v_broken is null,
    'total_entries', v_total,
    'verified_entries', v_verified,
    'broken_at', v_broken,
    'checked_at', now()
  );
end $$;

create or replace function public.transfer_evidence_custody(
  p_evidence_id uuid,
  p_to_user_id uuid,
  p_purpose text,
  p_condition text default null
) returns public.custody_transfers
language plpgsql security definer set search_path = public as $$
declare
  v_ev public.evidence_items;
  v_tr public.custody_transfers;
  v_uid uuid := auth.uid();
begin
  if v_uid is null then
    raise exception 'Authentication required.' using errcode = '42501';
  end if;
  select * into v_ev from public.evidence_items where id = p_evidence_id for update;
  if not found then
    raise exception 'Evidence item not found.' using errcode = 'P0002';
  end if;
  if not public.can_upload_to_case(v_ev.case_id) then
    raise exception 'You do not have permission to transfer this evidence.' using errcode = '42501';
  end if;
  if p_to_user_id is null then
    raise exception 'Select a custodian.';
  end if;
  if p_to_user_id = v_ev.current_custodian_id then
    raise exception 'Evidence is already with this custodian.';
  end if;
  if not exists (
    select 1 from public.profiles where id = p_to_user_id and status = 'active' and role <> 'public'
  ) then
    raise exception 'Custodian must be an active staff member.';
  end if;
  if p_purpose is null or char_length(trim(p_purpose)) < 3 then
    raise exception 'Purpose is required.';
  end if;
  insert into public.custody_transfers
    (evidence_id, from_custodian_id, to_custodian_id, purpose, condition_notes, transferred_by)
  values
    (p_evidence_id, v_ev.current_custodian_id, p_to_user_id, trim(p_purpose), p_condition, v_uid)
  returning * into v_tr;
  update public.evidence_items
    set current_custodian_id = p_to_user_id, updated_at = now()
    where id = p_evidence_id;
  return v_tr;
end $$;

-- ---------------------------------------------------------------------------
-- E. Views (owner bypasses RLS, explicit can_view_* predicate + security_barrier)
-- ---------------------------------------------------------------------------
create or replace view public.v_documents with (security_barrier = true) as
select
  d.id,
  d.case_id,
  c.case_number,
  c.title as case_title,
  c.status as case_status,
  c.court_name,
  c.police_station,
  d.document_number,
  d.title,
  d.description,
  d.document_type,
  d.confidentiality_level,
  d.current_version,
  d.is_public,
  d.is_locked,
  d.evidence_item_id,
  e.evidence_number,
  d.created_by,
  cp.full_name as created_by_name,
  d.created_at,
  d.updated_at,
  v.id as version_id,
  v.version_number,
  v.storage_path,
  v.file_name,
  v.file_size_bytes,
  v.file_mime_type,
  v.sha256_checksum,
  v.notes as version_notes,
  v.uploaded_at as version_uploaded_at,
  up.full_name as uploaded_by_name,
  (select count(*) from public.document_versions dv where dv.document_id = d.id) as version_count,
  (select count(*) from public.digital_signatures s where s.document_id = d.id) as signature_count,
  (select count(*) from public.digital_signatures s where s.version_id = v.id) as current_version_signature_count,
  (select count(*) from public.document_shares sh
     where sh.document_id = d.id and sh.revoked_at is null
       and (sh.expires_at is null or sh.expires_at > now())) as active_share_count,
  public.is_document_shared(d.id) as shared_with_me,
  (public.is_document_shared(d.id) and public.is_document_shared(d.id, 'download')) as shared_with_me_download
from public.documents d
join public.cases c on c.id = d.case_id
left join public.evidence_items e on e.id = d.evidence_item_id
left join public.profiles cp on cp.id = d.created_by
left join public.document_versions v on v.document_id = d.id and v.version_number = d.current_version
left join public.profiles up on up.id = v.uploaded_by
where public.can_view_document(d.id);

create or replace view public.v_cases with (security_barrier = true) as
select
  c.id,
  c.case_number,
  c.title,
  c.description,
  c.case_type,
  c.fir_number,
  c.police_station,
  c.court_name,
  c.status,
  c.classification_level,
  c.lead_investigator_id,
  c.department_id,
  c.created_by,
  c.created_at,
  c.updated_at,
  dep.name as department_name,
  dep.code as department_code,
  lead.full_name as lead_investigator_name,
  creator.full_name as created_by_name,
  (select count(*) from public.documents doc
     where doc.case_id = c.id and public.can_view_document(doc.id)) as document_count,
  (select count(*) from public.evidence_items ev where ev.case_id = c.id) as evidence_count,
  (select count(*) from public.case_members m where m.case_id = c.id) as member_count,
  (c.lead_investigator_id = auth.uid()
    or exists (select 1 from public.case_members m where m.case_id = c.id and m.user_id = auth.uid())) as is_my_case
from public.cases c
left join public.departments dep on dep.id = c.department_id
left join public.profiles lead on lead.id = c.lead_investigator_id
left join public.profiles creator on creator.id = c.created_by
where public.can_view_case(c.id)
   or (public.app_is_active() and public.app_role() = 'public' and public.has_public_document(c.id));

-- ---------------------------------------------------------------------------
-- F. Row level security
-- ---------------------------------------------------------------------------
alter table public.departments enable row level security;
alter table public.profiles enable row level security;
alter table public.cases enable row level security;
alter table public.case_members enable row level security;
alter table public.documents enable row level security;
alter table public.document_versions enable row level security;
alter table public.digital_signatures enable row level security;
alter table public.document_shares enable row level security;
alter table public.evidence_items enable row level security;
alter table public.custody_transfers enable row level security;
alter table public.audit_logs enable row level security;

drop policy if exists departments_select on public.departments;
create policy departments_select on public.departments
  for select to anon, authenticated using (true);

drop policy if exists profiles_select on public.profiles;
create policy profiles_select on public.profiles
  for select to authenticated
  using (id = auth.uid() or (public.app_is_active() and public.app_role() <> 'public'));

drop policy if exists profiles_update_self on public.profiles;
create policy profiles_update_self on public.profiles
  for update to authenticated
  using (id = auth.uid()) with check (id = auth.uid());

drop policy if exists cases_select on public.cases;
create policy cases_select on public.cases
  for select to authenticated
  using (
    public.can_view_case(id)
    or (public.app_is_active() and public.app_role() = 'public' and public.has_public_document(id))
  );

drop policy if exists cases_insert on public.cases;
create policy cases_insert on public.cases
  for insert to authenticated
  with check (
    public.app_is_active()
    and public.app_role() in ('admin', 'io', 'inspector', 'legal', 'judicial', 'chief')
    and (public.app_role() = 'admin' or classification_level <= public.app_clearance())
    and created_by = auth.uid()
  );

drop policy if exists cases_update on public.cases;
create policy cases_update on public.cases
  for update to authenticated
  using (public.can_manage_case(id))
  with check (public.can_manage_case(id));

drop policy if exists cases_delete on public.cases;
create policy cases_delete on public.cases
  for delete to authenticated using (public.app_is_admin());

drop policy if exists case_members_select on public.case_members;
create policy case_members_select on public.case_members
  for select to authenticated using (public.can_view_case(case_id));

drop policy if exists case_members_insert on public.case_members;
create policy case_members_insert on public.case_members
  for insert to authenticated with check (public.can_manage_case(case_id));

drop policy if exists case_members_delete on public.case_members;
create policy case_members_delete on public.case_members
  for delete to authenticated using (public.can_manage_case(case_id));

drop policy if exists documents_select on public.documents;
create policy documents_select on public.documents
  for select to authenticated using (public.can_view_document(id));

drop policy if exists documents_update on public.documents;
create policy documents_update on public.documents
  for update to authenticated
  using (public.can_upload_to_case(case_id) and (not is_locked or public.app_is_admin()))
  with check (public.can_upload_to_case(case_id));

drop policy if exists documents_delete on public.documents;
create policy documents_delete on public.documents
  for delete to authenticated using (public.app_is_admin());

drop policy if exists document_versions_select on public.document_versions;
create policy document_versions_select on public.document_versions
  for select to authenticated using (public.can_view_document(document_id));

drop policy if exists digital_signatures_select on public.digital_signatures;
create policy digital_signatures_select on public.digital_signatures
  for select to authenticated using (public.can_view_document(document_id));

drop policy if exists document_shares_select on public.document_shares;
create policy document_shares_select on public.document_shares
  for select to authenticated
  using (
    public.can_view_document(document_id)
    or shared_by = auth.uid()
    or target_user_id = auth.uid()
    or (target_department_id is not null and target_department_id = public.app_department())
  );

drop policy if exists document_shares_insert on public.document_shares;
create policy document_shares_insert on public.document_shares
  for insert to authenticated
  with check (
    shared_by = auth.uid()
    and public.can_act_on_document(document_id)
    and revoked_at is null
    and (target_user_id is null or target_user_id <> auth.uid())
    and (expires_at is null or expires_at > now())
  );

drop policy if exists document_shares_update on public.document_shares;
create policy document_shares_update on public.document_shares
  for update to authenticated
  using (shared_by = auth.uid() or public.app_is_admin())
  with check (shared_by = auth.uid() or public.app_is_admin());

drop policy if exists evidence_items_select on public.evidence_items;
create policy evidence_items_select on public.evidence_items
  for select to authenticated using (public.can_view_case(case_id));

drop policy if exists evidence_items_insert on public.evidence_items;
create policy evidence_items_insert on public.evidence_items
  for insert to authenticated
  with check (public.can_upload_to_case(case_id) and created_by = auth.uid());

drop policy if exists evidence_items_update on public.evidence_items;
create policy evidence_items_update on public.evidence_items
  for update to authenticated
  using (public.can_upload_to_case(case_id))
  with check (public.can_upload_to_case(case_id));

drop policy if exists custody_transfers_select on public.custody_transfers;
create policy custody_transfers_select on public.custody_transfers
  for select to authenticated using (public.can_view_evidence(evidence_id));

drop policy if exists audit_logs_select on public.audit_logs;
create policy audit_logs_select on public.audit_logs
  for select to authenticated
  using (
    public.app_can_view_all()
    or actor_id = auth.uid()
    or (document_id is not null and public.can_view_document(document_id))
    or (case_id is not null and public.can_view_case(case_id))
  );

-- ---------------------------------------------------------------------------
-- G. Storage bucket + object policies (private bucket, path based access)
--    path layout : cases/{case_id}/{document_id}/v{n}/{file_name}
-- ---------------------------------------------------------------------------
insert into storage.buckets (id, name, public, file_size_limit)
values ('documents', 'documents', false, 52428800)
on conflict (id) do update
  set public = excluded.public, file_size_limit = excluded.file_size_limit;

drop policy if exists docvault_objects_select on storage.objects;
create policy docvault_objects_select on storage.objects
  for select to authenticated
  using (
    bucket_id = 'documents'
    and public.can_view_document(public.safe_uuid((storage.foldername(name))[3]))
  );

drop policy if exists docvault_objects_insert on storage.objects;
create policy docvault_objects_insert on storage.objects
  for insert to authenticated
  with check (
    bucket_id = 'documents'
    and (storage.foldername(name))[1] = 'cases'
    and public.can_upload_to_case(public.safe_uuid((storage.foldername(name))[2]))
    and public.safe_uuid((storage.foldername(name))[3]) is not null
  );

drop policy if exists docvault_objects_delete on storage.objects;
create policy docvault_objects_delete on storage.objects
  for delete to authenticated
  using (bucket_id = 'documents' and public.app_is_admin());

-- ---------------------------------------------------------------------------
-- H. Grants
-- ---------------------------------------------------------------------------
revoke all on all tables in schema public from anon, authenticated;
revoke all on all sequences in schema public from anon, authenticated;

grant select on public.departments to anon, authenticated;

grant select on public.profiles to authenticated;
grant update (full_name, phone, badge_number) on public.profiles to authenticated;

grant select, insert, delete on public.cases to authenticated;
grant update (title, description, case_type, fir_number, police_station, court_name, status,
              classification_level, lead_investigator_id, department_id) on public.cases to authenticated;

grant select, insert, delete on public.case_members to authenticated;

grant select, delete on public.documents to authenticated;
grant update (title, description, document_type, confidentiality_level, is_public, is_locked,
              evidence_item_id) on public.documents to authenticated;

grant select on public.document_versions to authenticated;
grant select on public.digital_signatures to authenticated;

grant select, insert on public.document_shares to authenticated;
grant update (revoked_at, expires_at, access_level, reason) on public.document_shares to authenticated;

grant select, insert on public.evidence_items to authenticated;
grant update (title, description, evidence_type, storage_location, current_status) on public.evidence_items to authenticated;

grant select on public.custody_transfers to authenticated;
grant select on public.audit_logs to authenticated;
grant select on public.v_documents to authenticated;
grant select on public.v_cases to authenticated;
grant usage, select on all sequences in schema public to authenticated;

-- Function privileges: only signed-in users can call app functions / RPCs.
do $$
declare f record;
begin
  for f in
    select p.oid::regprocedure as sig
    from pg_proc p
    join pg_namespace n on n.oid = p.pronamespace
    where n.nspname = 'public'
  loop
    execute format('revoke all on function %s from public, anon', f.sig);
    execute format('grant execute on function %s to authenticated', f.sig);
  end loop;
end $$;

-- ---------------------------------------------------------------------------
-- Triggers
-- ---------------------------------------------------------------------------
drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();

drop trigger if exists profiles_updated_at on public.profiles;
create trigger profiles_updated_at before update on public.profiles
  for each row execute function public.set_updated_at();

drop trigger if exists profiles_audit on public.profiles;
create trigger profiles_audit after insert or update or delete on public.profiles
  for each row execute function public.audit_profiles_row();

drop trigger if exists cases_before_insert on public.cases;
create trigger cases_before_insert before insert on public.cases
  for each row execute function public.cases_before_insert();

drop trigger if exists cases_after_insert on public.cases;
create trigger cases_after_insert after insert on public.cases
  for each row execute function public.cases_after_insert();

drop trigger if exists cases_updated_at on public.cases;
create trigger cases_updated_at before update on public.cases
  for each row execute function public.set_updated_at();

drop trigger if exists cases_audit on public.cases;
create trigger cases_audit after insert or update or delete on public.cases
  for each row execute function public.audit_cases_row();

drop trigger if exists case_members_audit on public.case_members;
create trigger case_members_audit after insert or delete on public.case_members
  for each row execute function public.audit_case_members_row();

drop trigger if exists documents_updated_at on public.documents;
create trigger documents_updated_at before update on public.documents
  for each row execute function public.set_updated_at();

drop trigger if exists documents_audit on public.documents;
create trigger documents_audit after insert or update or delete on public.documents
  for each row execute function public.audit_documents_row();

drop trigger if exists document_versions_audit on public.document_versions;
create trigger document_versions_audit after insert on public.document_versions
  for each row execute function public.audit_document_versions_row();

drop trigger if exists digital_signatures_audit on public.digital_signatures;
create trigger digital_signatures_audit after insert or update on public.digital_signatures
  for each row execute function public.audit_signatures_row();

drop trigger if exists document_shares_audit on public.document_shares;
create trigger document_shares_audit after insert or update on public.document_shares
  for each row execute function public.audit_shares_row();

drop trigger if exists evidence_items_updated_at on public.evidence_items;
create trigger evidence_items_updated_at before update on public.evidence_items
  for each row execute function public.set_updated_at();

drop trigger if exists evidence_items_audit on public.evidence_items;
create trigger evidence_items_audit after insert or update or delete on public.evidence_items
  for each row execute function public.audit_evidence_row();

drop trigger if exists custody_transfers_audit on public.custody_transfers;
create trigger custody_transfers_audit after insert on public.custody_transfers
  for each row execute function public.audit_custody_row();

notify pgrst, 'reload schema';
