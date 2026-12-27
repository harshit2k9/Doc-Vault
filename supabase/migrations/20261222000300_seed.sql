-- ============================================================================
-- Doc-Vault : Secure Digital Document Management System
-- Migration 0003 : reference data + demo accounts / cases
-- Seeded demo users receive random, undisclosed passwords. Provision access separately.
-- ============================================================================

insert into public.departments (id, name, code, kind) values
  ('a1000000-0000-4000-8000-000000000001', 'Crime Investigation Unit', 'CIU', 'police'),
  ('a1000000-0000-4000-8000-000000000002', 'Central Police Station', 'CPS', 'police'),
  ('a1000000-0000-4000-8000-000000000003', 'Forensic Science Laboratory', 'FSL', 'forensic'),
  ('a1000000-0000-4000-8000-000000000004', 'District Prosecution Office', 'DPO', 'prosecution'),
  ('a1000000-0000-4000-8000-000000000005', 'Cyber Crime Court', 'COURT', 'court'),
  ('a1000000-0000-4000-8000-000000000006', 'Audit & Compliance Cell', 'AUDIT', 'oversight')
on conflict (id) do nothing;

-- Demo auth users (random password hashes; provision access separately) -------
insert into auth.users
  (instance_id, id, aud, role, email, encrypted_password, email_confirmed_at,
   raw_app_meta_data, raw_user_meta_data, created_at, updated_at,
   confirmation_token, recovery_token, email_change_token_new, email_change)
select
  '00000000-0000-0000-0000-000000000000'::uuid,
  v.id,
  'authenticated',
  'authenticated',
  v.email,
  extensions.crypt(extensions.gen_random_uuid()::text, extensions.gen_salt('bf')),
  now(),
  '{"provider":"email","providers":["email"]}'::jsonb,
  jsonb_build_object(
    'full_name', v.full_name,
    'role', v.role,
    'phone', v.phone,
    'badge_number', v.badge_number,
    'department_id', v.department_id
  ),
  now(), now(), '', '', '', ''
from (values
  ('b1000000-0000-4000-8000-000000000001'::uuid, 'admin@docvault.gov.in',     'Aarav Mehta',     'admin',     '+91 98100 10001', 'ADM-001', 'a1000000-0000-4000-8000-000000000001'::uuid),
  ('b1000000-0000-4000-8000-000000000002'::uuid, 'io@docvault.gov.in',        'Priya Nair',      'io',        '+91 98100 10002', 'IO-101',  'a1000000-0000-4000-8000-000000000001'::uuid),
  ('b1000000-0000-4000-8000-000000000003'::uuid, 'inspector@docvault.gov.in', 'Rohan Kapoor',    'inspector', '+91 98100 10003', 'INS-201', 'a1000000-0000-4000-8000-000000000002'::uuid),
  ('b1000000-0000-4000-8000-000000000004'::uuid, 'forensic@docvault.gov.in',  'Ananya Rao',      'forensic',  '+91 98100 10004', 'FSL-301', 'a1000000-0000-4000-8000-000000000003'::uuid),
  ('b1000000-0000-4000-8000-000000000005'::uuid, 'legal@docvault.gov.in',     'Vikram Singh',    'legal',     '+91 98100 10005', 'LGL-401', 'a1000000-0000-4000-8000-000000000004'::uuid),
  ('b1000000-0000-4000-8000-000000000006'::uuid, 'judicial@docvault.gov.in',  'Meera Iyer',      'judicial',  '+91 98100 10006', 'JUD-501', 'a1000000-0000-4000-8000-000000000005'::uuid),
  ('b1000000-0000-4000-8000-000000000007'::uuid, 'auditor@docvault.gov.in',   'Kabir Sethi',     'auditor',   '+91 98100 10007', 'AUD-601', 'a1000000-0000-4000-8000-000000000006'::uuid),
  ('b1000000-0000-4000-8000-000000000008'::uuid, 'public@docvault.gov.in',    'Citizen Portal',  'public',    null,              null,      null),
  ('b1000000-0000-4000-8000-000000000009'::uuid, 'pending@docvault.gov.in',   'Neha Joshi',      'io',        '+91 98100 10009', 'IO-109',  'a1000000-0000-4000-8000-000000000001'::uuid)
) as v(id, email, full_name, role, phone, badge_number, department_id)
on conflict (id) do nothing;

insert into auth.identities (id, provider_id, user_id, identity_data, provider, last_sign_in_at, created_at, updated_at)
select gen_random_uuid(), u.id::text, u.id,
       jsonb_build_object('sub', u.id::text, 'email', u.email, 'email_verified', true, 'phone_verified', false),
       'email', now(), now(), now()
from auth.users u
where u.email like '%@docvault.gov.in'
on conflict (provider_id, provider) do nothing;

-- Activate the demo accounts (pending@ stays pending for the admin review demo)
update public.profiles p
set role = v.role,
    clearance_level = v.clearance,
    department_id = v.department_id,
    badge_number = v.badge_number,
    status = 'active',
    status_reason = null
from (values
  ('b1000000-0000-4000-8000-000000000001'::uuid, 'admin',     5, 'a1000000-0000-4000-8000-000000000001'::uuid, 'ADM-001'),
  ('b1000000-0000-4000-8000-000000000002'::uuid, 'io',        4, 'a1000000-0000-4000-8000-000000000001'::uuid, 'IO-101'),
  ('b1000000-0000-4000-8000-000000000003'::uuid, 'inspector', 4, 'a1000000-0000-4000-8000-000000000002'::uuid, 'INS-201'),
  ('b1000000-0000-4000-8000-000000000004'::uuid, 'forensic',  3, 'a1000000-0000-4000-8000-000000000003'::uuid, 'FSL-301'),
  ('b1000000-0000-4000-8000-000000000005'::uuid, 'legal',     3, 'a1000000-0000-4000-8000-000000000004'::uuid, 'LGL-401'),
  ('b1000000-0000-4000-8000-000000000006'::uuid, 'judicial',  5, 'a1000000-0000-4000-8000-000000000005'::uuid, 'JUD-501'),
  ('b1000000-0000-4000-8000-000000000007'::uuid, 'auditor',   5, 'a1000000-0000-4000-8000-000000000006'::uuid, 'AUD-601'),
  ('b1000000-0000-4000-8000-000000000008'::uuid, 'public',    1, null, null)
) as v(id, role, clearance, department_id, badge_number)
where p.id = v.id;

-- Demo cases ----------------------------------------------------------------
insert into public.cases
  (id, title, description, case_type, fir_number, police_station, court_name, status,
   classification_level, department_id, lead_investigator_id, created_by)
values
  ('c1000000-0000-4000-8000-000000000001',
   'Digital Payment Fraud Network',
   'Investigation into a coordinated UPI and net-banking fraud network operating across three states. Multiple complaint statements, bank statements and device forensic reports are on record.',
   'Cyber Crime', 'FIR-2026-0142', 'Central Police Station', 'Cyber Crime Court', 'investigating',
   3, 'a1000000-0000-4000-8000-000000000001', 'b1000000-0000-4000-8000-000000000002', 'b1000000-0000-4000-8000-000000000002'),
  ('c1000000-0000-4000-8000-000000000002',
   'Chain Snatching Investigation',
   'Two-wheeler borne chain snatching incidents reported in the central market area. Recovered gold chain and eyewitness statements attached.',
   'Criminal', 'FIR-2026-0157', 'Central Police Station', null, 'open',
   2, 'a1000000-0000-4000-8000-000000000002', 'b1000000-0000-4000-8000-000000000003', 'b1000000-0000-4000-8000-000000000003'),
  ('c1000000-0000-4000-8000-000000000003',
   'Corporate Document Forgery',
   'Forged property agreements and board resolutions presented to a nationalised bank for loan sanctions. Forensic examination of ink and signatures completed.',
   'Economic Offence', 'FIR-2025-0891', 'Central Police Station', 'District & Sessions Court', 'in_court',
   4, 'a1000000-0000-4000-8000-000000000001', 'b1000000-0000-4000-8000-000000000002', 'b1000000-0000-4000-8000-000000000002'),
  ('c1000000-0000-4000-8000-000000000004',
   'Consumer Dispute - Public Judgment',
   'Consumer complaint regarding deficient banking services. The final judgment is published for public reference.',
   'Civil', null, null, 'District Consumer Forum', 'closed',
   1, 'a1000000-0000-4000-8000-000000000005', 'b1000000-0000-4000-8000-000000000006', 'b1000000-0000-4000-8000-000000000006')
on conflict (id) do nothing;

-- Case team (creator is added automatically as lead by trigger)
insert into public.case_members (case_id, user_id, role_on_case, added_by) values
  ('c1000000-0000-4000-8000-000000000001', 'b1000000-0000-4000-8000-000000000004', 'member', 'b1000000-0000-4000-8000-000000000002'),
  ('c1000000-0000-4000-8000-000000000001', 'b1000000-0000-4000-8000-000000000005', 'member', 'b1000000-0000-4000-8000-000000000002'),
  ('c1000000-0000-4000-8000-000000000003', 'b1000000-0000-4000-8000-000000000004', 'member', 'b1000000-0000-4000-8000-000000000002'),
  ('c1000000-0000-4000-8000-000000000003', 'b1000000-0000-4000-8000-000000000005', 'member', 'b1000000-0000-4000-8000-000000000002'),
  ('c1000000-0000-4000-8000-000000000003', 'b1000000-0000-4000-8000-000000000006', 'observer', 'b1000000-0000-4000-8000-000000000002')
on conflict (case_id, user_id) do nothing;

-- Demo evidence -------------------------------------------------------------
insert into public.evidence_items
  (id, case_id, title, evidence_type, description, storage_location, current_status,
   seized_at, seized_by_name, current_custodian_id, created_by)
values
  ('d1000000-0000-4000-8000-000000000001', 'c1000000-0000-4000-8000-000000000001',
   'Seized Mobile Phone - Accused 1', 'Digital Device',
   'Android handset used for fraudulent UPI transactions. Screen locked with pattern.',
   'Evidence Locker A-12', 'with_forensic', now() - interval '12 days', 'Insp. Rohan Kapoor',
   'b1000000-0000-4000-8000-000000000004', 'b1000000-0000-4000-8000-000000000002'),
  ('d1000000-0000-4000-8000-000000000002', 'c1000000-0000-4000-8000-000000000002',
   'Recovered Gold Chain (22 KT)', 'Physical', 'Recovered from the accused during arrest. Sealed in cloth bag.',
   'Malkhana Shelf B-04', 'in_custody', now() - interval '5 days', 'SI Rohan Kapoor',
   'b1000000-0000-4000-8000-000000000003', 'b1000000-0000-4000-8000-000000000003'),
  ('d1000000-0000-4000-8000-000000000003', 'c1000000-0000-4000-8000-000000000003',
   'Forged Property Agreement - Original', 'Document', 'Original agreement with disputed signatures.',
   'Court Record Room', 'in_court', now() - interval '40 days', 'Insp. Rohan Kapoor',
   'b1000000-0000-4000-8000-000000000006', 'b1000000-0000-4000-8000-000000000002')
on conflict (id) do nothing;

notify pgrst, 'reload schema';
