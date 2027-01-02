# AutoBiz — Production Security Fix & AWS Readiness: Phase-Wise Implementation Plan

> Status: **PLAN ONLY — no code modified yet.** Approval required before Phase 1 begins.
> This plan was built by auditing the current codebase (137 backend files, 42 frontend pages, 24 test files).
> Every "Confirmed" finding below was read directly from the code, with file:line cited.

---

## 0. Audit Basis — What Already Exists (do not rebuild)

AutoBiz is **not** a blank slate. The codebase already has substantial security scaffolding. The plan
extends it instead of replacing it.

| Existing asset                                  | File                                               | Meaning for the plan                                                                                           |
| ----------------------------------------------- | -------------------------------------------------- | -------------------------------------------------------------------------------------------------------------- |
| Verified-membership workspace gate              | `backend/src/middleware/requireWorkspace.js`       | Tenant anchor already exists; weaknesses are in _how_ it is mounted, not whether it exists                     |
| Permission middleware                           | `backend/src/middleware/authorize.js`              | Role derived from membership — good; add granular permission map + owner-within-owned-workspace rule           |
| RBAC definitions                                | `backend/src/security/permissions.js`              | Extend to granular actions; keep `hasPermission`                                                               |
| Membership + JoinRequest models                 | `membership.model.js`, `joinRequest.model.js`      | Already has `membershipStatus: active/suspended/revoked`, unique `{workspaceId,userId}`                        |
| Invitations (hashed tokens, expiry, single-use) | `invitation.service.js`, `invitation.model.js`     | Strong base; needs atomic accept, email match, verified-email gate                                             |
| Meta webhook signature (timing-safe)            | `webhooks/metaSignature.js`                        | Already implemented. Needs replay protection + event dedup                                                     |
| SSRF guard                                      | `security/safeHttpClient.js`                       | Strong IPv4/IPv6 blocking; needs response-size cap + redirect header stripping                                 |
| Audit model + service + route                   | `modules/audit/*`                                  | Model/service/routes exist but `auditService.log()` is **only called in its own route** → not wired to actions |
| Secret redaction                                | `security/secretRedaction.js`                      | Exists; extend key list (otp, refreshToken, cookie, etc.)                                                      |
| Socket auth + room authorization                | `sockets/socketAuth.js`, `sockets/socketServer.js` | `canJoinExecution` exists; needs live membership re-check on revocation                                        |
| Password hashing                                | `security/password.js`                             | Keep as-is                                                                                                     |
| Existing tests (24 files)                       | `backend/tests/**`                                 | Extend, but **fix their DB targeting first** (see §9)                                                          |

---

## 1. Confirmed Findings (evidence-backed) — grouped by prompt area

### Critical — Tenant Isolation / Authorization

| #   | Finding                                                                                                                                                                                                                                                                                                                                                  | Evidence                                                                                                         |
| --- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------- |
| C1  | **Global role overrides workspace role.** `resolveRoleScope()` treats global `owner`/`admin` as workspace owner/admin. A staff user whose global role is `owner` (e.g., an owner of their own company who is a `sales` member elsewhere) gets **full owner access in another org**. This is the exact issue the prompt names for `resolveRoleScope()`.   | `modules/tasks/task.service.js:9-27` — `isOwnerOrAdmin` ORs workspace role with `normalizedGlobal===owner/admin` |
| C2  | Same global-role override propagates to enquiries, WhatsApp chat access, and AI.                                                                                                                                                                                                                                                                         | `enquiry.service.js:215-231`; `whatsapp.service.js:19-36`; `ai.service.js:71-74`                                 |
| C3  | **Owner auto-heal in `requireWorkspace`** creates an `active owner` membership for a user whose `ownerId` matches — even if the membership was explicitly `revoked`. A revoked owner can re-heal their access.                                                                                                                                           | `middleware/requireWorkspace.js:34-44`                                                                           |
| C4  | **Registration role escalation**: `authController.register` passes `req.body` straight to service; `registerSchema` doesn't strip unknown keys → a client can send `role:'admin'` and it flows through, though `registerSchema` (zod) has no `role` field (strict? needs check). `authService.register` reads `role` from input and defaults to `owner`. | `auth.controller.js:6`; `auth.service.js:19,25,33-54`; `auth.validation.js:3-10`                                 |
| C5  | **`isEmailVerified` is set to `true` at registration** and there is no verification step at all. `verifyEmail` returns **501**.                                                                                                                                                                                                                          | `auth.service.js:33`; `auth.controller.js:45-51`                                                                 |
| C6  | **Workspace is created immediately at owner registration**, before any email verification.                                                                                                                                                                                                                                                               | `auth.service.js:36-54`                                                                                          |
| C7  | **`getMe` / `login` auto-create a workspace** for any user with global `role==='owner'` who lacks membership — including on login — and re-activate memberships from stale approved JoinRequests (potential revived access).                                                                                                                             | `auth.service.js:110-143, 244-265, 149-199`                                                                      |
| C8  | **`resolveRoleScope` treats `manager` as owner/admin** at workspace level.                                                                                                                                                                                                                                                                               | `task.service.js:13`                                                                                             |

### High — Auth / Sessions / OTP

| #   | Finding                                                                                                                                                                                                        | Evidence                                                                                              |
| --- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------- |
| H1  | **No refresh tokens, no cookies, no CSRF, no logout/logout-all.** JWT (7d) returned in JSON and stored in `localStorage` (XSS-exposed). Only `Bearer` header auth.                                             | `auth.service.js:56-60`; `authStore.js:3-8`; grep for refresh/cookie/logout = only a redaction string |
| H2  | **No OTP model/service/routes** at all.                                                                                                                                                                        | `auth.routes.js` has only 5 routes                                                                    |
| H3  | Password policy is **6 chars everywhere**, inconsistent (register, acceptInvitation, reset).                                                                                                                   | `auth.validation.js:6,28`; `auth.service.js:375`; `invitation.service.js:295`                         |
| H4  | `resetPassword` **does not revoke sessions** (no session store exists yet).                                                                                                                                    | `auth.service.js:371-396`                                                                             |
| H5  | `acceptAndRegister` sets `isEmailVerified:true` without any verification and creates an **immediately active** membership (bypassing owner approval) — while the QR/join flow requires approval. Inconsistent. | `invitation.service.js:322-338`                                                                       |

### High — Workflow Engine

| #   | Finding                                                                                                                                                                                                                 | Evidence                                                                 |
| --- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------ |
| W1  | **Worker falls back to a hardcoded "Mock Workflow"** when the DB workflow isn't found — a real, silent fake execution.                                                                                                  | `workers/workflow.worker.js:28-34`                                       |
| W2  | **Queue is in-memory** (`InMemoryQueue`), not durable; jobs lost on restart; `Math.random` job ids; no retry/backoff/idempotency.                                                                                       | `queues/workflow.queue.js:3-39`                                          |
| W3  | Job payload carries `workflowData` (whole doc) and a `context` that isn't tenant-scoped; **no `workspaceId` in job data**; worker `Execution.findById(executionId)` / `Workflow.findById(workflowId)` are **unscoped**. | `execution.service.js:35-40`; `workflow.worker.js:15,23`                 |
| W4  | `trigger.routes` has **no `authorize()`** — any authenticated member (any role) can create/list triggers.                                                                                                               | `trigger.routes.js:9-19`                                                 |
| W5  | Execution/trigger queries: some scoped (`Workflow.findOne({_id,workspaceId})`), but worker and webhook paths are not.                                                                                                   | `execution.service.js:16` (scoped) vs `workflow.worker.js:23` (unscoped) |

### High — Invitations / QR Join

| #   | Finding                                                                                                                                                                                                                                | Evidence                                                        |
| --- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------- |
| I1  | `acceptInvitation` / `acceptAndRegister` are **not atomic**: read → create membership → update invitation as separate writes. Two concurrent accepts can both succeed.                                                                 | `invitation.service.js:204-289, 291-373`                        |
| I2  | **No verified-email check** before accepting an invitation or submitJoinRequest.                                                                                                                                                       | `invitation.service.js:237-245`; `workspace.service.js:150-211` |
| I3  | **No QR token model/expiry/regenerate/disable** — the "QR join" is actually a public slug join (`submitJoinRequest`) with no token. The prompt's "cryptographically secure QR joining token + expiry + regenerate" does not exist yet. | `workspace.service.js:150-211`; `router.jsx:86-93`              |
| I4  | `submitJoinRequest` has **no verified-email requirement**, and lets a user join by slug without any secret (only owner approval gates it).                                                                                             | `workspace.service.js:150-211`                                  |
| I5  | `approveJoinRequest` can flip a `rejected` request → `approved` (no status guard on rejected).                                                                                                                                         | `workspace.service.js:263-303`                                  |
| I6  | Recipient email match exists in `acceptInvitation` but **not** in `acceptAndRegister` (that path creates the user from invitation email, so ok) and not in `submitJoinRequest` (by design).                                            | —                                                               |

### High — WhatsApp / Webhooks / Integrations / Storefront

| #   | Finding                                                                                                                                                                      | Evidence                                            |
| --- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------- |
| X1  | **Simulated WhatsApp send returns `status:'sent', simulated:true`** even in production when creds missing.                                                                   | `whatsapp.provider.js:32-39`                        |
| X2  | **Simulated email returns `success:true, simulated:true`** even in production when SMTP/Resend unset.                                                                        | `email.provider.js:79-88`                           |
| X3  | **Disabled storefront still accepts public enquiries**: `getStorefront` checks `storeEnabled`, but `createPublicEnquiry` does not.                                           | `store.service.js:35` vs `store.service.js:62-74`   |
| X4  | **No webhook replay protection / event dedup**: each Meta/WhatsApp delivery enqueues a fresh execution.                                                                      | `webhook.service.js:75-84`; `webhook.controller.js` |
| X5  | WhatsApp phone-number-ID → workspace mapping is env-global (single number), not per-workspace map; one workspace. Acceptable for single-number today; plan to make explicit. | `env.js:68-69`; `whatsapp.provider.js:21-26`        |
| X6  | Webhook secrets and integration credentials: check no API response echoes `encryptedPageAccessToken`. Projection `select('-')` used in places; verify in Phase 6.            | workspace.model.js:53-61                            |

### Medium — Crypto / SSRF / Uploads / Logs / Errors

| #   | Finding                                                                                                                                                                                                                                                                | Evidence                                                                            |
| --- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------- |
| M1  | **Encryption key derivation is wrong**: `key = Buffer.from(env.ENCRYPTION_KEY.padEnd(32,'0').slice(0,32))` takes the raw string's first 32 _bytes_; a 64-hex-char key is sliced to 32 chars (not hex-decoded). Mismatch between intended 256-bit key and actual bytes. | `security/encryption.js:9,25`                                                       |
| M2  | **Decrypt swallows auth-tag failure** and returns the ciphertext as if decrypted (`catch { return cipherText }`) — silent corruption.                                                                                                                                  | `encryption.js:33-35`                                                               |
| M3  | SSRF: `safeFetch` follows redirects and **does not strip Authorization/Cookie**; no **response size cap/stream limit**; timeout only aborts the initial fetch, redirect loop re-arms.                                                                                  | `safeHttpClient.js:165-204`                                                         |
| M4  | Upload: MIME check only; **no magic-byte signature validation, no decoded-dimension check** before Cloudinary.                                                                                                                                                         | `middleware/uploadImage.js:5-20`                                                    |
| M5  | **Audit logging not wired** — `auditService.log()` unused anywhere except its own route. Sensitive business ops (invite, approve, delete product, publish) leave no trail.                                                                                             | grep: only `audit.routes.js:13`                                                     |
| M6  | **Hardcoded fallback AI content** (`[AutoBiz - ...] I have analyzed...`) returned as if real; dashboard briefing falls back to fake string.                                                                                                                            | `ai.provider.js:62-72`; `actionRegistry.js:144-152`; `dashboard.service.js:663-664` |
| M7  | Production error messages: `errorHandler` sends `err.message` for all 500s in prod → possible internal leak.                                                                                                                                                           | `errorHandler.js:6,28-34`                                                           |
| M8  | **AI quota is in-memory** (`dailyUsageMap`), not shared across instances; DB-backed or Redis needed for "shared rate limiting".                                                                                                                                        | `ai.provider.js:7,40-53`                                                            |
| M9  | Rate limiting is in-memory `express-rate-limit` store (global + auth + reset). Not shared across instances.                                                                                                                                                            | `middleware/rateLimiter.js`                                                         |

### Medium — Dependency Audit (run today)

- **Frontend `npm audit`**: 3 vulns — `js-yaml` (**high**, patchable), `react-router` (**high**) + `react-router-dom` (**moderate**). Fix for react-router is **`react-router-dom@7.18.8` (semver-major)** → do not blind-force; evaluate v7 migration.
- **Backend `npm audit --omit=dev`**: **0 vulnerabilities**.
- Lockfiles exist (`backend/package-lock.json`, `frontend/package-lock.json`) — preserve.

### Medium — Test Safety

- **Existing integration tests connect to `env.MONGODB_URI` (dev/prod DB `AutoBiz`)** and delete records by regex (`@test-sec.com`, `sec-test-`) at teardown. 11+ test files do this. The prompt requires a **separate test database**. This must be fixed **before** adding new destructive tests — otherwise tests hit real data.

### Critical — AWS production readiness gaps (none of this exists yet)

- No Nginx config, no PM2 ecosystem file, no graceful-shutdown handler (`server.js` has no SIGTERM/SIGINT/close), no `/readyz` split from `/healthz` (health returns 200 even if DB is momentarily down — it reports `database` string but status is always `healthy`), no structured JSON logger (see `config/logger.js`), no backup/index docs for AWS, no start-script/EC2 unit. `backend/.env.example` and `frontend/.env.example` exist and will be extended.

---

## 2. Phase-Wise Plan

Order chosen for **critical-first**: tenant/authorization + auth seams before feature layers, because every later phase depends on a trustworthy "who is this user and what workspace are they in" answer.

Each phase is self-contained: files touched, dependencies, risks, test cases, definition-of-done.

---

### Phase 0 — Test Safety & Baseline (MUST be first)

**Why:** Before any new security test runs, make sure it cannot touch the dev/prod DB.

- **Affected files**
  - `backend/tests/**` (11+ files that do `mongoose.connect(env.MONGODB_URI)`): replace with a shared `backend/tests/helpers/testDb.js` that requires `NODE_ENV=test` and a dedicated `MONGODB_URI_TEST` (e.g. `…/autobiz_test`), refuses to run if the DB name isn't clearly a test DB (`/_test$/`).
  - `backend/package.json`: `test` script sets `NODE_ENV=test` (via `cross-env` or Node `--env-file`).
  - Add `backend/.env.example` key `MONGODB_URI_TEST`.
- **Dependencies:** none.
- **Risks:** some tests rely on seeded users; they already create their own. Low.
- **Test cases:** a meta-test asserting `testDb` throws when URI is not `*_test`. Run full existing suite green in isolation.
- **Done when:** `npm test` never touches `AutoBiz` dev DB; all 24 existing test files still pass against the test DB.

---

### Phase 1 — Authorization Core & Multi-Tenant Isolation (CRITICAL)

**Why first among code changes:** every endpoint's safety depends on this.

- **Affected files**
  - `backend/src/modules/tasks/task.service.js` → rewrite `resolveRoleScope(output)` to use **verified workspace role only**; global role never elevates.
  - `backend/src/security/permissions.js` → expand `PERMISSIONS` to granular actions per prompt (products view/create/edit/delete; enquiries view/assign/status; tasks view/create/update/delete; staff invite/approve/remove; settings; social publish; workflows; integrations; audit; analytics). Map each workspace role (owner/admin/manager/employee/sales/support/delivery/viewer/member) to these. Add `isOwner(role)` and `can(role, perm)`.
  - `backend/src/middleware/authorize.js` → use membership role only; remove the global `owner` shortcut; owner full access **only** when `membership.role==='owner'` and (defense-in-depth) `req.workspace.ownerId===req.user._id`.
  - `backend/src/middleware/requireWorkspace.js` → **remove the auto-heal** (or only auto-heal if membershipStatus !== 'revoked'); always reject `revoked`/`suspended`.
  - `backend/src/modules/workspaces/workspace.service.js` → `getAllForUser` owner auto-heal: only if no revoked membership row exists.
  - `backend/src/modules/enquiries/enquiry.service.js`, `whatsapp.service.js`, `ai.service.js` → drop globalRole elevation; scope by workspace membership + department + assignee.
  - `backend/src/modules/executions/execution.service.js`, `workflows/workflow.service.js` → ensure every query includes `workspaceId`; assert it.
  - `backend/src/workers/workflow.worker.js` → tenant-scope `findById` → `findOne({_id, workspaceId: job.workspaceId})` (also fixes W3).
  - `backend/src/modules/triggers/trigger.routes.js` → add `authorize(PERMISSIONS.WORKFLOW_UPDATE)` (or dedicated trigger perm) on POST/list.
  - Any route mounting `requireWorkspace` without `authenticate` order; any service query without `workspaceId`.
  - Audit all `findById(`/`findOne({ _id` in services to add `workspaceId`.
- **Dependencies:** Phase 0 (tests).
- **Risks:** users whose global role is `owner` but who are staff elsewhere might lose some buttons — **intended** and safe. Frontend `router.jsx` uses `user.role`/`wsRole` to route — must align (Phase 2). Expect test updates in `ownerEmployeeScoping.test.js`, `accessControl.test.js`, `workspaceScopedMembership.test.js`.
- **Test cases:** C1 cross-org (global owner as sales in org B cannot see B's products/enquiries/tasks/AI), C3 revoked owner cannot re-heal, C8 manager scope, every service query is workspace-scoped, trigger auth.

**Exit gate:** all cross-workspace access tests fail-closed.

---

### Phase 2 — Auth Refactor: Email Verification (OTP) + Owner/Staff Registration Separation + Sessions

This is the largest phase; split into 3 sub-phases so each is reviewable.

#### Phase 2A — OTP & Email Verification

- **New files:** `backend/src/modules/otp/otp.model.js`, `otp.service.js`, `otp.controller.js`, `otp.validation.js`, `otp.routes.js`
  - 6-digit numeric OTP; **CSPRNG** `crypto.randomInt(0, 1e6)` zero-padded; TTL **300s**; resend cooldown **60s**; **max 5 wrong attempts**; store **keyed digest** `HMAC-SHA256(OTP, HMAC_KEY)` (key from env, never plaintext); generating a new OTP invalidates previous for that purpose.
  - `Otp` schema: `{userId, purpose:'email_verify'|'login_mfa', digest, expiresAt, attempts, lastSentAt, consumedAt}` with TTL index.
  - Reuse `emailProvider` (Resend/SMTP). **Never** return/log OTP in production (`NODE_ENV==='production'`); dev may log a masked marker only. Never return OTP in API response at all (even dev — dev uses a test hook).
- **Modified files**
  - `backend/src/modules/auth/auth.service.js`: `isEmailVerified:false`; do **not** create workspace pre-verify; `verifyEmailWithOtp`, `resendOtp`; on verify set `isEmailVerified:true` + (owner) create workspace+membership atomically.
  - `backend/src/modules/auth/auth.controller.js` + `auth.routes.js` + `auth.validation.js`: new routes `POST /auth/verify-email`, `POST /auth/resend-otp`; replace 501 `verify-email`.
  - `backend/src/modules/users/user.model.js`: `isEmailVerified` already exists; add MFA fields (2B).
  - Optional **Owner MFA**: `GET/POST /auth/mfa/setup|verify|disable` using `otplib`-style TOTP (self-implemented with `crypto` to avoid new paid deps; no paid API).
- **Frontend:** `mainlayout`: new `frontend/src/features/auth/pages/OtpVerifyPage.jsx` (+ resend timer UI, 6-digit input), route `/verify-email`, wire `RegisterPage` → redirect to OTP page; `VerifyEmailPage.jsx` exists — repurpose it. Update `auth.api.js`, `auth.hooks.js`.
- **Tests:** owner reg → OTP sent (dev hook) → verify → workspace + membership created; wrong OTP; expired (clock) OTP; reused OTP; max-attempts lock; resend cooldown; new OTP invalidates old; OTP absent from production response/logs.

#### Phase 2B — Owner/Staff Registration Separation

- **Modified files**
  - `backend/src/modules/auth/auth.validation.js`: `registerSchema.body` = `{ name, email, password, phone?, onboardingType?: 'owner' }` with **`.strict()`** (strips `role`), password policy.
  - `backend/src/modules/auth/auth.service.js`: **derive registration type server-side** (`onboardingType` validated only to `'owner'` for public register); remove `role` read; staff only via invitation/QR.
  - `backend/src/modules/invitations/invitation.service.js` (`acceptAndRegister`) → set `isEmailVerified:false`, send OTP, don't activate membership until verified+approved; **password policy**.
  - `backend/src/modules/workspaces/workspace.service.js` (`submitJoinRequest`) → require `user.isEmailVerified`.
  - Frontend: `RegisterPage` sends only `{name,email,password,phone}`; no role select.
- **Tests:** registering with `role:'admin'`/`role:'employee'` payload → rejected/ignored; staff cannot create owned workspace; invalid onboardingType rejected.

#### Phase 2C — JWT / Refresh Tokens / Session Management / CSRF

- **New files:** `backend/src/modules/auth/session.model.js` (+ `refreshToken.service.js`), `backend/src/middleware/csrf.js`.
  - Short-lived **access token** (15m) + **rotating refresh token** (opaque 32B CMPRNG) hashed (SHA-256/HMAC) in DB, with `family` + `replacedBy` for **reuse detection** → revoke family on reuse.
  - Set refresh as **HttpOnly, Secure, SameSite=Strict/Lax** cookie at `/auth/refresh` path; **CSRF** double-submit token for cookie-authenticated unsafe requests.
  - Endpoints: `POST /auth/refresh`, `POST /auth/logout`, `POST /auth/logout-all`.
  - Revoke all sessions on `resetPassword`, password change, role/membership change.
  - Frontend `axios.js` → `withCredentials`, refresh interceptor; `authStore` stops store of long-lived token; add CSRF header from non-HttpOnly csrf cookie.
  - Membership change hooks (Phase 1 services) invalidate sessions/socket access.
  - Password policy single source `security/passwordPolicy.js` (min 10, mixed) used in register/accept/reset; frontend `auth.schema.js` mirrors.
- **Tests:** refresh rotation, reuse detection revokes family, cookie flags, logout/logout-all, reset revokes sessions, CSRF rejects, password policy across all routes.
- **Risks:** big frontend change; localStorage → cookie migration needs care with existing logged-in users (force re-login is acceptable).
- **Note on acceptance:** keep Bearer access-token auth working for existing mobile/web callers; refresh cookie is additive.

---

### Phase 3 — Invitations & QR Joining (atomic + verified)

- **New files:** `backend/src/modules/workspaces/qrJoinToken.model.js` + service/controller/routes
  - CSPRNG token (hashed at rest), **expiry**, **enable/disable/regenerate** (regeneration invalidates old), bound to workspace.
  - QR join flow: scan → open `CompanyJoinPage` with token → must be verified user → creates **pending** JoinRequest (owner approval) → prevents duplicate (unique per `{workspaceId,userId}` pending).
- **Modified files**
  - `invitation.service.js`: `acceptInvitation` → use a Mongo transaction (or atomic `findOneAndUpdate({status:'pending', tokenHash, expiresAt:{$gt:now}})` returning doc) to flip `pending→accepted` and create membership atomically; reject if user not `isEmailVerified`; email must match.
  - `workspace.service.js`: `submitJoinRequest` verified-email gate + dedupe; `approveJoinRequest` only from `pending` (not `rejected`), atomic; `rejectJoinRequest` guard; owner-only (not admin?) per prompt "owner approval".
  - `invitation.routes.js`, `workspace.routes.js`, frontend `AcceptInvitationPage.jsx`, `CompanyJoinPage.jsx`, `ApprovalPendingPage.jsx`, `qrJoinRequests` UI.
- **Tests:** concurrent accept (only one succeeds), expired, reused, wrong email, unverified blocked, pending staff denied all resources, owner reject/approve, revoked membership denied, unauthorized (non-owner) approve/reject blocked.
- **Migration:** preserve accepted invitations + memberships (see Phase 9 migrations; no destructive change).

---

### Phase 4 — Workflow Engine & Automation Security

- **Modified files**
  - `workers/workflow.worker.js`: remove mock-workflow fallback (fail job instead); tenant-scope loads with `workspaceId`; mark running→completed/failed with attempt count; idempotency key.
  - `queues/workflow.queue.js`: replace in-memory with **durable** queue — choose: DB-backed `Job` collection (no paid infra) OR BullMQ+Redis if user provides Redis. Plan defaults to **Mongo-backed durable queue** (free), with retries+backoff+visibility timeout+lock; document Redis option.
  - `modules/executions/execution.service.js`: server-generated trusted context (`workspaceId`, `actorId`, `membershipRole`), ignore client `workspaceId` override; idempotency key; validate workflow ownership + permission.
  - `engine/actionRegistry.js`: per-action **permission checks** (e.g., social publish requires explicit perm; http_request restricted domains/headers), schema per node type, no client-overridable workspace identity.
  - `modules/workflows/workflow.service.js` / `workflow.validation.js`: **strict node schemas** (zod), reject unknown node types/actions.
  - `modules/triggers/*`: authorize; trigger config validation.
  - `modules/webhooks/webhook.service.js`: signed/secret webhook verification per trigger; **replay protection** (timestamp window + `WebhookEvent` dedup collection unique `{provider,eventId}`); Meta signature already verified in controller.
  - `modules/autostory/*`: **scheduler locking** (cron single-run lock collection) to avoid duplicate posts; idempotency for scheduled posts.
- **Tests:** tenant isolation on execution/trigger/webhook; unauthorized action blocked; duplicate webhook dedup; retry/backoff; no mock workflow; lock prevents double cron.

---

### Phase 5 — WhatsApp / Social / Integrations Hardening

- **Modified files**
  - `whatsapp.provider.js`: in production, if creds missing → **throw/return explicit failure**, never `simulated:true` success. Dev keeps simulator but flagged.
  - `email.provider.js`: same — production missing provider → explicit error (or configurable fail-closed), not fake success. (This is also tested by prompt "Production email delivery failures".)
  - `whatsapp.provider.js` / `whatsapp.service.js`: **phoneNumberId→workspace map** (`WhatsAppNumber` model or workspace field); incoming webhook resolves workspace by `phone_number_id`, rejects unknown; never associate a message with a different workspace; enforce tenant scope on all message queries.
  - `store.service.js`: `createPublicEnquiry` must reject if `storeEnabled===false`; rate-limit.
  - Social publishing: explicit permission `social:publish`; duplicate scheduled post guard (`postKey` unique).
  - Ensure no API response ever returns `autoStorySettings.metaCredentials.encryptedPageAccessToken` / keys; add projection tests.
- **Tests:** production send failure surfaces as failure; disabled store rejects enquiry; WhatsApp webhook cross-workspace denied; credentials never in responses; duplicate post blocked.

---

### Phase 6 — Additional Backend Security (crypto, SSRF, uploads, logs, errors, audit)

- **Modified files**
  - `security/encryption.js`: derive key by **hex-decoding** a 64-hex key (`Buffer.from(key,'hex')`), validate length 32; versioned format `v2:`; **throw on auth-tag failure** (authenticated decryption) instead of returning ciphertext; **migration** helper to re-encrypt legacy `iv:tag:ct` values under v2 on read (lazy) with a script.
  - `security/safeHttpClient.js`: strip sensitive headers on cross-origin redirect; **response size cap** (stream limit); overall deadline across redirects; block hostnames resolving to metadata; method/allowlist options.
  - `middleware/uploadImage.js` + new `security/imageValidator.js`: **magic-byte** check (JPEG/PNG/WEBP) and **decoded dimensions** via `sharp.metadata()`; reject oversize pixels.
  - `config/logger.js`: **structured JSON** logs, redact (extend `secretRedaction` keys: otp, code, cookie, set-cookie, x-csrf-token, refreshToken, rawToken; mask phone/email for customer data where required).
  - `middleware/errorHandler.js`: production returns **generic 500 message**, full info only logged (dev keeps stack).
  - `modules/audit`: wire `auditService.log()` into sensitive ops (register, login, verify, invite, accept, approve, reject, revoke, product delete, publish, settings change, integration connect, password reset) — fire-and-forget safe.
  - `ai.provider.js` + `actionRegistry.js` + `dashboard.service.js` + `product.service.js`: **remove fake/mock fallbacks in production** (return "AI unavailable" instead of `[AutoBiz - ...]`); remove misleading hardcoded analytics.
  - `ai.provider.js` quota + `rateLimiter.js`: **shared store** abstraction (DB or Redis pluggable) for multi-instance; account-based abuse protection (per-email/per-IP) on auth + OTP.
  - NoSQL injection: ensure validation via zod + cast ObjectId everywhere (mongoose casting mostly protects, but `$` keys in body must be stripped — add `mongoSanitize`-style guard in `validate`/app).
  - Mass assignment: audit all `{...req.body}` service calls; whitelist.
  - `store.service.js` public enquiry gating (also Phase 5).
- **Tests:** SSRF redirect header stripping + size cap; upload magic byte/dimension; encryption round-trip + tamper throws + legacy migration; error hides internals in prod; audit entries created; logger redaction; NoSQL `$gt` rejected; mass-assignment ignored.

---

### Phase 7 — Dependencies & Code Quality

- Frontend: fix `js-yaml` (patch). Evaluate **react-router-dom 7.x** migration for the router advisories — do it in a controlled sub-phase with full route tests, **not** `audit fix --force`. If v7 migration too risky in this window, document and defer with explicit risk note.
- Backend: 0 prod vulns; run `npm audit` (incl. dev) and note.
- Fix any broken imports / schema inconsistencies found while implementing (e.g., `user.model.js` role enum missing `manager`; `membership` enum includes it → align).
- Preserve lockfiles (commit after controlled install).
- Run `vite build` + full backend test suite.

---

### Phase 8 — AWS Production Readiness (no deploy; artifacts + docs only)

- **New files**
  - `deploy/nginx/autobiz.conf` — reverse proxy, TLS (Let's Encrypt), `/api` + `/socket.io` upgrade, static or proxy to frontend, security headers, gzip, client body limit.
  - `deploy/pm2/ecosystem.config.cjs` — cluster/single instance (document single because in-proc cron/socket; or blue-green note), `NODE_ENV=production`, restart limits, log rotation.
  - `deploy/aws/DEPLOY.md` — EC2 (Ubuntu), security groups, MongoDB Atlas private access / self-host replica, backups (`mongodump` cron + Atlas snapshots), index creation (`scripts/createIndexes.js`), HTTPS certbot, env file placement.
  - `backend/src/routes/health.js` (or extend `/health`): `/healthz` (liveness) + `/readyz` (readiness: DB ping `db.admin().ping()` + Mongo state, returns 503 when DB down — fixes current always-200 "healthy").
  - `backend/src/server.js`: **graceful shutdown** — SIGTERM/SIGINT → stop accepting, close sockets/IO, close HTTP server, flush/await queue, close Mongo, exit with timeout.
  - `.env.example` updates (backend + frontend): all new vars (OTP_HMAC_KEY, JWT_ACCESS/REFRESH secrets, cookie/CSRF, MONGODB_URI_TEST, REDIS_URL optional, etc.) with placeholders only.
- **Tests:** readiness returns 503 when DB disconnected; graceful shutdown drains.

---

### Phase 9 — Security Test Suite + Final Deliverables

- Consolidate tests per §13 of prompt into a clear `tests/security/*` matrix; run against **test DB** (Phase 0).
- Write migration script(s): encryption v2 re-encrypt; QR tokens; sessions; OTP (all additive collections — no destructive changes to accepted invitations/memberships).
- Produce all 10 final deliverables (see §4 below) after implementation completes — **only after** claiming readiness when tests pass.

---

## 3. Dependency & Risk Matrix

| Phase | Depends on | Key risk                                        | Mitigation                                                                 |
| ----- | ---------- | ----------------------------------------------- | -------------------------------------------------------------------------- |
| 0     | —          | Tests hitting real DB                           | `*_test` DB guard, refuse non-test URI                                     |
| 1     | 0          | Locking out legitimate owner; frontend mismatch | update frontend router/store; keep owner-of-owned-workspace                |
| 2A    | 0,1        | Email provider downtime blocks signup           | dev hook + resend cooldown; prod fail-closed with retry                    |
| 2B    | 2A         | breaking existing register clients              | strict schema + migration note; frontend updated same phase                |
| 2C    | 2A,2B      | migration of localStorage sessions              | force re-login acceptable; additive refresh cookie                         |
| 3     | 1,2        | concurrency double-accept                       | atomic `findOneAndUpdate` + unique index; DB transaction where replica set |
| 4     | 1          | durable queue choice                            | default Mongo-backed (free), Redis optional                                |
| 5     | 1          | prod changes break dev UX                       | explicit env-based behavior; dev simulator labeled                         |
| 6     | 1,2        | encryption migration data loss                  | lazy re-encrypt with fallback read + backup before script                  |
| 7     | —          | react-router v7 churn                           | separate branch/sub-phase; tests; defer with note if risky                 |
| 8     | all        | no deploy without approval                      | artifacts + docs only                                                      |
| 9     | all        | flaky/concurrency tests                         | isolated test DB, clock injection                                          |

---

## 4. Final Deliverables Map (produced after implementation)

1. Fixed security issues list → from §1 + per-phase changelog.
2. Modified/new files list → per-phase file lists.
3. Owner/Staff login flows → Phase 2 (+ QR/invite in Phase 3).
4. OTP API docs → Phase 2A routes.
5. Role/permission matrix → Phase 1 `permissions.js` table.
6. DB migration instructions → Phase 9 scripts.
7. Env var guide → Phase 8 `.env.example` diff.
8. Automated test results → Phase 9 run output.
9. Remaining issues/manual config → tracked gaps (e.g., react-router v7 if deferred, Redis if not provisioned).
10. AWS deployment checklist → `deploy/aws/DEPLOY.md`.

---

## 5. Proposed Execution Order (approval gates)

1. **Phase 0** (test DB safety) — tiny, unblocks everything.
2. **Phase 1** (RBAC + tenant isolation) — highest security impact.
3. **Phase 2A→2B→2C** (OTP → registration split → sessions).
4. **Phase 3** (invitations/QR atomicity).
5. **Phase 4** (workflow engine).
6. **Phase 5** (WhatsApp/social/storefront).
7. **Phase 6** (crypto/SSRF/upload/logs/audit).
8. **Phase 7** (deps/quality).
9. **Phase 8** (AWS artifacts/docs).
10. **Phase 9** (tests + deliverables).

I will not claim "production-ready" until every critical finding (C1–C8, H*, W*, X3/X4, M1/M2) is resolved and the security test matrix passes against the isolated test DB.

---

_Awaiting your approval to start Phase 0. If you want a different order (e.g., OTP first for a demo), say which phase to start with._
