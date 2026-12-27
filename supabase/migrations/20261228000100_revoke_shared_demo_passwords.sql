-- Revoke the publicly documented shared password for seeded Doc-Vault demo users.
-- Run this migration before exposing the application to untrusted users.
-- Each account must be assigned a unique password through the normal recovery flow.

update auth.users
set encrypted_password = extensions.crypt(extensions.gen_random_uuid()::text, extensions.gen_salt('bf')),
    updated_at = now()
where id in (
  'b1000000-0000-4000-8000-000000000001'::uuid,
  'b1000000-0000-4000-8000-000000000002'::uuid,
  'b1000000-0000-4000-8000-000000000003'::uuid,
  'b1000000-0000-4000-8000-000000000004'::uuid,
  'b1000000-0000-4000-8000-000000000005'::uuid,
  'b1000000-0000-4000-8000-000000000006'::uuid,
  'b1000000-0000-4000-8000-000000000007'::uuid,
  'b1000000-0000-4000-8000-000000000008'::uuid,
  'b1000000-0000-4000-8000-000000000009'::uuid
);

delete from auth.sessions
where user_id in (
  'b1000000-0000-4000-8000-000000000001'::uuid,
  'b1000000-0000-4000-8000-000000000002'::uuid,
  'b1000000-0000-4000-8000-000000000003'::uuid,
  'b1000000-0000-4000-8000-000000000004'::uuid,
  'b1000000-0000-4000-8000-000000000005'::uuid,
  'b1000000-0000-4000-8000-000000000006'::uuid,
  'b1000000-0000-4000-8000-000000000007'::uuid,
  'b1000000-0000-4000-8000-000000000008'::uuid,
  'b1000000-0000-4000-8000-000000000009'::uuid
);
