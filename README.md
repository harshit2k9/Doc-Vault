# Doc-Vault — Secure Digital Document Management System

A secure document management system for legal and investigation records: FIRs, case reports, evidence records,
forensic reports, witness statements, charge sheets, court filings, legal notices and judgments.

- **Web app (React + Vite + TypeScript):** deployed on Freebuff Sites at <https://doc-vault-3et311.freebuff.site>
- **Android app (React Native + Expo):** source in [`mobile/`](mobile/)
- **Backend:** Supabase (Postgres + Row Level Security, Auth, private Storage, RPC functions)

> The requested hostname `doc-vault.freebuff.site` was not available to Freebuff Sites for this account; the site
> named `doc-vault` was created with the assigned URL shown above (site id `5d7c9a2e-4b61-4f83-9a10-2c6e8f4b7d31`,
> also stored in [`site.json`](site.json)).

## Features

| Area | What it does |
| --- | --- |
| Secure access | Supabase Auth email/password, optional TOTP two-factor authentication, admin approval workflow, account suspend/reject, session checks on every request |
| Role + clearance RBAC | 9 roles, clearance levels L1–L5, department scoping, case teams (lead / member / observer) enforced in Postgres with RLS |
| Documents | Case-linked documents, unlimited versions, SHA-256 checksum of every file computed on the client before upload, private storage bucket with path-level policies |
| Integrity | Digital signature records bound to a version checksum, on-demand integrity verification RPC, tamper-evident hash-chained audit log with chain verification |
| Evidence & custody | Evidence register per case with custodian tracking and custody transfer RPC |
| Collaboration | Sharing documents with users/departments with view/download permissions, expiry and revoke; public publishing of L1 records (judgments, notices) |
| Audit | Every sensitive action is appended to `audit_logs` through a hash chain; auditors and admins can read and verify the chain |
| Search | Server-side document search across accessible documents (web), client-side filter (Android) |
| Forgot password | `resetPasswordForEmail` flow on web (`/forgot-password` → email link → `/reset-password`) and on Android login (email link opens the website reset page) |
| Android app | Login + MFA, pending-account screen, dashboard, cases, case detail with evidence, documents, document detail (open via 5-minute signed URL, sign, verify integrity, versions), upload with on-device SHA-256 hashing, profile/security, sign out, change server |

## Tech stack

| Layer | Technology |
| --- | --- |
| Web | React 19, Vite 8, TypeScript, React Router 7, `@supabase/supabase-js` v2 (PKCE), `lucide-react` |
| Website hosting | Freebuff Sites Worker (`frontend/worker.js`) serving the built SPA from `frontend/dist` with history fallback |
| Backend | Supabase Postgres 17 with RLS, Supabase Auth, Supabase Storage bucket `documents` (private) |
| Android | React Native 0.88, Expo SDK 58, TypeScript, `@supabase/supabase-js`, AsyncStorage session storage, `expo-crypto`, `expo-document-picker`, `expo-file-system` |
| DB tooling | Node `pg` script (`scripts/apply-migrations.mjs`) with automatic Supabase pooler fallback |

## Repository layout

```
frontend/                 React + Vite web app
  src/lib/                supabase client, auth provider, typed API wrapper, types, utils
  src/components/         Layout, AuthShell, UI primitives
  src/pages/              Landing, Login, Register, ForgotPassword, ResetPassword, Mfa, SetupScreen,
                          Dashboard, Cases, CaseDetail, Documents, DocumentDetail, Upload, Search,
                          Shared, Audit, Admin, Security, Profile
  worker.js               Worker: SPA fallback + optional runtime config injection
  .env.example            Build-time env template
mobile/                   Expo Android app (source in App.tsx and src/)
supabase/migrations/      0001 schema, 0002 security (functions, RLS, storage, RPCs, grants), 0003 seed
scripts/                  apply-migrations.mjs, pooler.mjs
freebuff-site.json        Freebuff Sites manifest
site.json                 Freebuff Sites id and URLs
```

## Supabase setup

1. Create your own Supabase project and use its project URL and publishable key in your local environment. Do not assume the maintainer's hosted demo project is available for your deployment.
2. Apply the migrations, in name order:

   ```bash
   cd scripts && npm install
   SUPABASE_DB_URL="postgresql://postgres:<password>@db.<ref>.supabase.co:5432/postgres" node apply-migrations.mjs
   ```

   - Use the **Session pooler** URI from Dashboard → Connect if your machine has no IPv6 route (the script also
     falls back to the pooler automatically).
   - Alternatively paste each file from `supabase/migrations/` into the Supabase SQL Editor and run them in order
     (`0001` → `0002` → `0003`).
3. Auth settings (Dashboard → Authentication):
   - **URL Configuration → Redirect URLs:** add `https://doc-vault-3et311.freebuff.site/reset-password` (and
     `http://localhost:3000/reset-password` for local development). Password reset links will not work until this
     URL is allowed.
   - **Providers → Email:** keep email confirmation enabled for real deployments. If you need frictionless demo accounts, do so only in an isolated project containing synthetic records.
   - **Multi-Factor Authentication:** enable TOTP if you want to demo the `/mfa` step and Security Center.
4. Migration `0003_seed.sql` inserts reference departments, four demo cases, evidence items and nine demo accounts.
   **Change or remove the demo accounts before any real use.**

### Seeded demonstration identities

The seed migration creates demonstration users with a shared, repository-documented password. The repository is public, so treat those identities as compromised examples: never reuse them in a live environment. Prefer a fresh Supabase project, remove or disable seeded identities before exposing the app, and provision unique credentials through the Auth dashboard. Do not publish working credentials in documentation.

## Web app

```bash
cd frontend
npm install
cp .env.example .env        # set VITE_SUPABASE_URL and VITE_SUPABASE_ANON_KEY
npm run dev                 # http://localhost:3000
npm run build               # tsc -b && vite build -> dist/
npm run lint
```

Environment variables (build time):

- `VITE_SUPABASE_URL` — `https://<ref>.supabase.co`
- `VITE_SUPABASE_ANON_KEY` — the publishable/anon key (public by design; never put the `service_role` key here)

Runtime fallback: if no build-time keys exist, the app shows a Setup screen where the URL and anon key can be entered
and are kept in `localStorage`. `worker.js` can also inject `window.__DOCVAULT_CONFIG__` from Worker secrets named
`SUPABASE_URL` and `SUPABASE_ANON_KEY` (Sites → Secrets).

Deploy (Freebuff Sites):

```bash
cd frontend && VITE_SUPABASE_URL=... VITE_SUPABASE_ANON_KEY=... npm run build
# then deploy freebuff-site.json with the sites tool (preview first, production needs publish)
```

The deployed demo build may contain a Supabase project URL and publishable/anon key. These are client-side configuration values, not authorization controls. Enforce access with reviewed RLS policies; never embed a service-role key in a browser or mobile build.

## Cloudflare Pages (static website deployment)

The web client is a static React + Vite SPA and can be hosted on Cloudflare Pages; Supabase remains the database, authentication and storage backend.

Configure the Pages project with:

- **Root directory:** `frontend`
- **Build command:** `npm ci && npm run build`
- **Build output directory:** `dist`
- **Environment variables:** `VITE_SUPABASE_URL` and `VITE_SUPABASE_ANON_KEY` (publishable/anon key only)

The `frontend/public/_redirects` file provides the SPA fallback for React Router routes. Do not put a Supabase service-role key in Pages environment variables exposed to the client.

## Android app (`mobile/`)

React Native + Expo TypeScript app. It talks directly to the same Supabase project; all access rules are the same
RLS policies and RPCs as the web app.

```bash
cd mobile
npm install
cp .env.example .env        # optional: EXPO_PUBLIC_SUPABASE_URL, EXPO_PUBLIC_SUPABASE_ANON_KEY
npx expo start              # scan the QR code with Expo Go, or press "a" for an emulator
npx tsc --noEmit            # typecheck
npx expo export --platform android   # verify the production JS bundle builds
```

- Without `EXPO_PUBLIC_*` variables the app opens a one-time **Connect Supabase** screen (project URL + anon key,
  stored with AsyncStorage on the device).
- GitHub Actions builds an installable Android APK from the repository using Expo prebuild + Android Gradle; no EAS token or paid build service is required. The workflow is `.github/workflows/android-apk.yml`.
- Pull requests and manual runs upload a `Doc-Vault.apk` workflow artifact. Pushing a version tag such as `v1.0.0` builds the APK and publishes it as a GitHub Release asset.
- Website download URL: <https://github.com/harshit2k9/Doc-Vault/releases/latest/download/Doc-Vault.apk>.
- The automated build currently uses Android's debug signing configuration for sideload testing. It is not a Play Store production signing setup; production distribution should use a persistent private signing key stored only in GitHub Actions secrets.
- Run `bash scripts/generate-icons.sh` in `mobile/` to regenerate the custom Doc-Vault app, adaptive, splash and favicon assets locally.
  `app.json` sets the Android package to `site.freebuff.docvault` and app name `Doc-Vault`.
- GitHub Actions builds an installable Android APK from the repository using the Expo prebuild + Android Gradle toolchain; no EAS token or paid build service is required. The workflow is `.github/workflows/android-apk.yml`.
- Pull requests and manual runs upload a `Doc-Vault.apk` workflow artifact. Pushing a version tag such as `v1.0.0` builds the APK and publishes it as a GitHub Release asset.
- Website download URL: <https://github.com/harshit2k9/Doc-Vault/releases/latest/download/Doc-Vault.apk>.
- The automated build currently uses Android's debug signing configuration for straightforward sideload testing. It is not a Play Store production signing setup; production distribution should use a persistent private signing key stored only in GitHub Actions secrets.
- Forgot password on Android sends the reset email (redirect to the web `/reset-password` page) and the user completes
  the reset in a browser.
- Uploads from Android: the file is read from the document picker, SHA-256 is computed on the device with
  `expo-crypto`, then the bytes are uploaded to the `documents` bucket at `cases/{caseId}/{docId}/v1/{file}` and
  registered with the `create_document` RPC. Limit 50 MB.

## Security model (summary)

- **No service-role key anywhere on the client.** All access goes through the anon/publishable key and the signed-in
  user's JWT.
- **SECURITY DEFINER helper functions** (`app_is_active`, `app_role`, `app_clearance`, `app_department`,
  `can_view_case`, `can_manage_case`, `can_upload_to_case`, `can_view_document`, `can_download_document`,
  `can_act_on_document`, `can_view_evidence`, …) drive every RLS policy, so policies never recurse.
- **Views** `v_documents` and `v_cases` are `security_barrier` with explicit predicates; documents are only visible
  to active users who own/collaborate on the case, admins, auditors, or recipients of a share / public L1 publication.
- **Storage:** bucket `documents` is private. Object paths are `cases/{caseId}/{documentId}/v{n}/{file}`; storage
  policies require `can_view_document` / `can_upload_to_case` and a valid version segment.
- **RPCs:** `create_document`, `add_document_version`, `sign_document_version`, `verify_document_integrity`,
  `transfer_evidence_custody`, `admin_update_user`, `log_activity`, `verify_audit_chain`.
- **Audit hash chain:** triggers write `audit_logs` rows whose `entry_hash` includes the previous entry hash;
  `verify_audit_chain()` recomputes the chain.
- **Integrity:** every uploaded version stores a SHA-256 checksum computed before upload. File downloads use
  short-lived signed URLs (5 minutes). Signatures bind signer, version, checksum and timestamp; verification checks
  the checksum and signature hash.

## Known limitations / next steps

- Run the migrations (step 2 above) before signing in; until then Auth works but the app tables do not exist.
- Replace or disable the seeded demo accounts and the shared demo password for any non-demo deployment.
- Sample document files are not seeded; upload real PDFs/documents from the web or Android app to demo the flow.
- The Android icons/splash are template placeholders, and no APK has been built here (EAS build is a cloud step).
- Deep-link password reset inside the Android app is not implemented; the email link opens the web reset page.


## Release and security gate

Doc-Vault models highly sensitive legal and investigative records. The current repository includes synthetic demo cases and seeded demonstration identities; it is a portfolio/demo implementation, not a certified case-management product. Before any real deployment:

- use a dedicated Supabase project and remove/disable all seeded demo identities;
- rotate any credentials that were ever shared or reused outside the demo;
- keep email confirmation and MFA policies appropriate to the deployment;
- independently review every RLS policy, SECURITY DEFINER function, storage policy and RPC grant against adversarial test cases;
- verify that audit-chain writes cannot be bypassed by privileged application paths;
- test backup, retention, incident response and access revocation procedures;
- never upload real case files, witness data or personal information to the public demo.

A publishable Supabase key is expected in client apps; it is not a substitute for database authorization. The service-role key must remain server-side.
