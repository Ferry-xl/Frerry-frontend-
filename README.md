# Relay dashboard

Tenant and operator dashboard for Relay, a Stellar fee sponsorship relayer. Frontend only; the backend is a separate Rust (axum) service.

Stack: Next.js 16 (App Router, Cache Components), TypeScript (strict), Tailwind CSS 4 + shadcn/ui, TanStack Query, React Hook Form + Zod, Recharts, MSW, Vitest + Testing Library, Playwright.

## Requirements

- Node.js 22 or later
- pnpm 12 (`corepack enable`)

## Quick start

```bash
pnpm install
cp .env.example .env.local   # optional, defaults work as-is
pnpm dev                     # mock API on :9090 + Next.js on :3000
```

Open http://localhost:3000.

### Demo accounts (mock API)

All passwords are `correct-horse-battery`. The TOTP code in mocks is always `123456`.

To try accepting an invitation without creating one, open http://localhost:3000/invite/invpending0000000000000000000000 (a pending developer invite for riley@acme.test). `/invite/invexpired0000000000000000000000` shows the expired case. Restart `pnpm dev` to reset the mock data.

| Email            | Role                 | Two-factor |
| ---------------- | -------------------- | ---------- |
| owner@acme.test  | Tenant owner         | Off        |
| dev@acme.test    | Tenant developer     | On         |
| viewer@acme.test | Tenant viewer        | Off        |
| ops@relay.test   | Operator (no tenant) | Off        |

Other tenants, for the operator console, each with one owner: `kim@globex.test` (Globex Pay), `pat@umbrella.test` (Umbrella Games, low budget) and `lee@initech.test` (Initech Labs, suspended).

## Scripts

| Command          | What it does                                           |
| ---------------- | ------------------------------------------------------ |
| `pnpm dev`       | Mock API and Next.js together                          |
| `pnpm dev:next`  | Next.js only (point `RELAY_API_URL` at a real backend) |
| `pnpm mock`      | Mock API only                                          |
| `pnpm typecheck` | Generate route types, then `tsc --noEmit`              |
| `pnpm lint`      | ESLint                                                 |
| `pnpm test`      | Unit and component tests (Vitest)                      |
| `pnpm test:e2e`  | End-to-end tests (Playwright, desktop and mobile)      |
| `pnpm check`     | Typecheck, lint and unit tests                         |

First time running end-to-end tests: `pnpm exec playwright install --with-deps chromium`. Playwright starts `pnpm dev` itself, or reuses one already running on :3000.

## Architecture

```
Browser ──► Next.js (:3000) ──► /api/[...path] route handler ──► Relay backend (RELAY_API_URL)
                │                                                  └─ or the mock API (:9090)
                └─ proxy.ts + server layouts check the session with GET /auth/session
```

- **Same-origin proxy.** The browser only calls `/api/*`. The route handler forwards to the backend with an allowlist of headers, passes `Set-Cookie` back, and never caches. Session cookies stay first-party.
- **Sessions.** `relay_session` is an httpOnly, Secure, SameSite=Lax cookie set by the backend. Nothing auth-related is written to `localStorage`.
- **CSRF.** Double-submit token: the backend sets a readable `relay_csrf` cookie and checks that the `X-CSRF-Token` header matches on every write. The proxy also rejects cross-site writes (`Sec-Fetch-Site`, then Origin vs Host).
- **Roles.** `src/proxy.ts` redirects signed-out users to `/login` and returns 404 for `/ops/*` unless the session is an operator. The `(tenant)` and `(operator)` layouts check again on the server. The backend must enforce roles on every endpoint; the UI checks are defence in depth.
- **Mocks.** One set of MSW handlers (`src/mocks/handlers`) serves three places: the standalone mock API (`src/mocks/server.ts`, strict cookie and CSRF checks), Vitest via `msw/node`, and Playwright via `pnpm dev`.
- **Amounts.** Integer stroop strings end to end, formatted with `bigint` to 7 decimal places (`src/lib/stellar/format.ts`). Fiat values are always shown as estimates.

```
src/
  app/                 routes: (auth)/login and /invite/[token], (tenant)/…, (operator)/ops/…, api/[...path]
  components/          app shell, shared UI; components/ui is shadcn
  features/<domain>/   query hooks, schemas and views per domain
  lib/                 API client and types, Stellar helpers, server-only helpers
  mocks/               MSW handlers, in-memory db, standalone mock server
  test/                Vitest setup and render helpers
e2e/                   Playwright specs
```

## Phase (a): auth, layout and overview

Done:

- Email and password sign-in with optional TOTP step; open-redirect-safe `?next=`; sign-out.
- Security page to turn TOTP on (QR code and manual key) or off.
- Responsive app shell: sidebar on desktop, sheet on mobile, skip link, light/dark/system theme.
- Server-side gates for tenant and operator areas; operator console placeholder.
- Overview: budget remaining, spend today and this month, transactions sponsored, success rate, low budget warning, daily spend chart (7, 30 or 90 days) with a data table view, fiat estimates.
- Loading, empty and error states on the overview.

Endpoints used (mocked): `GET /auth/csrf`, `POST /auth/login`, `POST /auth/login/totp`, `POST /auth/logout`, `GET /auth/session`, `POST /auth/totp/setup`, `POST /auth/totp/confirm`, `DELETE /auth/totp`, `GET /tenant/summary`, `GET /tenant/spend?range=`, `GET /prices/xlm?currency=`.

Tests: unit tests for formatting, schemas, origin checks and strict mock CSRF/cookie behaviour; component tests for the login form and overview; Playwright for sign-in, TOTP, cookie flags, CSRF blocking, role gating, overview content, axe checks in both themes, keyboard skip link and mobile navigation.

## Phase (b): API keys, budget and transactions

Done:

- **API keys** (`/keys`): create with a label, rename, rotate and revoke. The full key appears once, in a dialog that cannot be dismissed until you confirm you saved it. After that only the prefix is shown. Rotation offers a grace period (immediately, 1 hour or 24 hours) during which the old key keeps working. Viewers get a read-only list.
- **Budget** (`/budget`): current balance with a low-balance marker, and top-up history (deposits and operator adjustments) with explorer links.
- **Top up** (`/budget/top-up`): deposit address, memo ID and asset (XLM or USDC, with the USDC issuer), each with a copy button. A SEP-7 QR code pre-fills destination, asset and memo. There is a clear memo warning and the USDC conversion note, and the confirmed deposits list refreshes every 30 seconds.
- **Transactions** (`/transactions`): filter by status, UTC date range, end user (G…), contract ID (C…) and inner or fee bump hash. Addresses and contract IDs are validated on the client with `StrKey` checksums. Filters live in the URL query string, and results use cursor pagination with "Load more".
- **Transaction detail** (`/transactions/[id]`): inner hash, fee bump hash, end user, contract, maximum fee and fee charged (noting refunded Soroban resource fees), ledger, result code, a status timeline and a Stellar Expert link for the fee bump transaction. Pending transactions poll until final. Signed XDR is never requested or shown.

Endpoints used (mocked): `GET/POST /keys`, `PATCH/DELETE /keys/:id`, `POST /keys/:id/rotate {graceSeconds}`, `GET /budget`, `GET /budget/deposit-instructions`, `GET /budget/deposits?cursor=`, `GET /budget/ledger?cursor=`, `GET /transactions?status&from&to&endUser&contractId&hash&cursor`, `GET /transactions/:id`.

Assumptions to confirm with the backend:

- The budget is held in XLM. USDC deposits are converted at the market rate on confirmation, and the rate is returned per deposit.
- Deposits are matched by memo ID.
- Key rotation supports a grace period.
- Viewers cannot manage keys.

Tests: unit tests for Stellar validation, filter parsing, SEP-7 URIs and mock role checks; component tests for keys (the secret is shown once, rotation, revoking, viewer mode), budget and top-up, and the transaction list and detail; Playwright tests for the key flow across reloads, top-up, filtering and navigation, client-side validation, axe checks, and no horizontal scroll on mobile.

## Phase (c): policy and webhooks

Done:

- **Policy** (`/policy`): allowed operation types, allowed Soroban contracts (validated `C…` IDs), maximum fee per transaction (no lower than the fee bump minimum, with a warning when it is too low for Soroban), daily spend cap, per end user daily spend and transaction limits, and tenant and end user rate limits. Empty optional fields mean "no limit". Saving opens a review dialog that lists every change in words. Saves carry the policy version, so a concurrent edit returns a conflict with a prompt to reload instead of overwriting. Only owners can edit; other roles see a read-only form.
- **Webhooks** (`/webhooks`): endpoint URL (https only), signing secret masked by default with a reveal that hides itself again, secret rotation behind a confirmation, a "send test event" action, and a delivery log with status filters, response codes, attempt counts, next retry time and a retry button for failed deliveries. Developers and owners can edit; viewers get a read-only page.

Endpoints used (mocked): `GET/PUT /policy {version, …}`, `GET/PUT /webhook`, `POST /webhook/secret/reveal`, `POST /webhook/secret/rotate`, `POST /webhook/test`, `GET /webhook/deliveries?status&cursor`, `POST /webhook/deliveries/:id/retry`.

Assumptions to confirm with the backend:

- Policy updates use optimistic concurrency on `version` and return 409 on a mismatch.
- Only owners can change the policy; developers can manage webhooks.
- The backend rejects webhook URLs that resolve to private or loopback addresses (SSRF). The mock only checks the hostname.
- Secret reveal and rotate responses are sent with `Cache-Control: no-store`.

Tests: unit tests for the policy form schema, its round trip to the API shape and the change descriptions; component tests for policy review, cancel, contract validation, version conflicts and read-only mode, and for webhook secret masking, auto-hide, rotation, https validation, test events, the delivery log and viewer mode; Playwright tests for editing and saving policy with the diff, invalid contract IDs, revealing the secret and sending a test event, axe checks, and viewers being refused by the API.

## Phase (d): team and settings

Done:

- **Team** (`/team`): every member with role, two-factor status and last activity. Owners can invite people by email as owner, developer or viewer (each role is described in the picker), change roles and remove members. Removing someone ends their sessions at once. Owners cannot change their own role or remove themselves, and the last owner cannot be demoted or removed. Developers and viewers see the member list only.
- **Invitations**: pending and expired invitations with resend and cancel. After creating or resending, the accept link is shown once with a copy button, as a fallback if the email does not arrive. Resending issues a new link and the old one stops working.
- **Accept an invitation** (`/invite/[token]`): a public page that shows who invited you, to which organisation and with which role. You set your name and a password (at least 12 characters, confirmed), then you are signed in and taken to the overview. Unknown, cancelled, used and expired links each get a clear message. The page sends no `Referer`, so the token does not leak to other sites.
- **Settings** (`/settings`): organisation name (the header updates straight away), low balance alert amount (which also drives the warning on the overview and budget pages), and email alerts for low balance, failing webhooks and a weekly summary. Only owners can edit. Links to personal security settings.
- **Activity** (`/activity`): a log of changes to the account, covering team, API keys, policy, webhooks, budget, settings and security, newest first, with an area filter and "Load more". Each entry says who did what in a plain sentence; actions Relay took itself show as "Relay". Unknown action codes are shown as-is rather than hidden.
- The light theme's destructive colour is slightly darker, because the shadcn default was 4.49:1 on white and failed WCAG AA.

Endpoints used (mocked): `GET /team/members`, `PATCH /team/members/:id {role}`, `DELETE /team/members/:id`, `GET/POST /team/invites`, `POST /team/invites/:id/resend`, `DELETE /team/invites/:id`, `GET /invites/:token` (no session), `POST /invites/:token/accept {name, password}` (no session, CSRF required, sets the session cookie), `GET/PATCH /tenant/settings`, `GET /tenant/activity?category&cursor`.

Assumptions to confirm with the backend:

- Only owners manage the team and settings; all members can see the member list and the activity log.
- An email address belongs to at most one Relay account and one tenant. Inviting an email that already has an account is refused rather than adding them to a second tenant.
- Invitations last 7 days, are single use, and the backend emails the link. The create and resend responses also return the link once (`acceptPath`); list responses never include it.
- Role changes and removals take effect on the next request, including for sessions that are already open.
- The backend records activity entries, writes their `category`, and keeps the action codes listed in `src/features/settings/activity-text.ts`.
- Alert emails go to every owner and developer.

Tests: unit tests for the invite and account schemas and activity sentences; strict mock tests for team permissions, the self and last-owner rules, ending sessions on removal, tokens never listed, single-use and replaced links, accepting without a session (CSRF still required), and settings validation and logging; component tests for the team page (invite with the one-time link, server field errors, role change, removal, resend and cancel, read-only mode), accepting an invitation, settings (save, header refresh, validation, read-only mode) and the activity log (filter, paging, empty state); Playwright tests for inviting, accepting in a separate browser, single-use links and removal signing the member out, developers refused by the API, a settings change appearing in the activity log, and axe and no-horizontal-scroll checks on every new page.

## Phase (e): operator console

Done:

- **Console** (`/ops`): active and suspended tenants, fee bumps sponsored in the last 24 hours, total sponsor account balance, and a "Needs attention" list of active tenants under their low-budget alert and sponsor accounts under their minimum.
- **Tenants** (`/ops/tenants`): search by name or ID, filter by status, budget with a low marker, monthly transactions, success rate and member count.
- **Tenant detail** (`/ops/tenants/[id]`): budget, monthly spend, transactions and success rate; members with role and two-factor status; budget history with the balance after each entry; and a link to the operator actions on that tenant.
- **Budget adjustments**: credit or debit in XLM with a required reason (10 to 500 characters). A review step shows the balance before and after. Each reviewed adjustment gets an `Idempotency-Key`, and a retry after a failure sends the same key, so the adjustment is applied once. Debits cannot take a balance below zero. The tenant sees the entry in their budget history and activity log, with "Relay" as the actor, never the operator's name.
- **Suspend and reactivate**: both need a reason. A suspended tenant's team can still sign in, see their data and top up, and their overview says the account is suspended.
- **Sponsor accounts** (`/ops/sponsors`): Relay's fee-paying accounts with address and explorer link, balance against a minimum, fee bumps in flight, volume in the last 24 hours and last use. Pausing or resuming needs a reason, and the last active account cannot be paused. Secret keys never reach the dashboard: accounts are funded by sending XLM to the address.
- **Audit log** (`/ops/audit`): every operator action with time, operator, action, tenant and reason. It can be filtered by type and by tenant (`?tenant=` from the tenant page), and it has no edit or delete.
- Shared fixes: the `Table` component takes an optional `scrollLabel`, which makes the table's scroll container a labelled, focusable region for tables with no links or buttons, so keyboard users can scroll them on small screens. Loading placeholders now use `role="status"`, because an `aria-label` on a plain `div` is not allowed.

Endpoints used (mocked): `GET /ops/summary`, `GET /ops/tenants?q&status&cursor`, `GET /ops/tenants/:id`, `GET /ops/tenants/:id/ledger?cursor`, `POST /ops/tenants/:id/adjustments {amount, reason}` with `Idempotency-Key`, `POST /ops/tenants/:id/suspend {reason}`, `POST /ops/tenants/:id/reactivate {reason}`, `GET /ops/sponsors`, `POST /ops/sponsors/:id/pause {reason}`, `POST /ops/sponsors/:id/resume {reason}`, `GET /ops/audit?type&tenantId&cursor`.

Assumptions to confirm with the backend:

- Every `/ops/*` endpoint checks for operator staff, and tenant roles never count, including owner. The UI gate (proxy 404 and server layout) is defence in depth.
- Adjustments are idempotent per operator, tenant and key: the same key with the same body replays the first response, and with a different body returns 422. A missing key returns 400.
- Adjustments are capped at 1,000,000 XLM each and cannot take a balance below zero.
- Suspension stops sponsorship only. Members keep read access and can still top up.
- Pausing a sponsor account lets in-flight fee bumps settle. At least one account must stay active.
- Audit entries are append-only and record who acted, and tenant activity shows "Relay" instead of the operator.
- Not built, and worth deciding: requiring a fresh TOTP code (step-up) before adjustments and suspensions, and a second operator's approval above a set amount.

Tests: strict mock tests for operator-only access (including tenant owners), the summary, tenant search, adjustments (ledger, tenant activity and audit written; replay; key mismatch; missing key; below-zero debits; bad amounts and reasons), suspend and reactivate (including the tenant's session), sponsor secrets never returned, the last-active-sponsor rule, and audit filters; component tests for the console, tenant search, reviewing and applying a credit, retrying with the same idempotency key after a failure, adjustment validation, suspension, the tenant not-found state, pausing a sponsor and the last-account error, and audit filters including the tenant filter from the URL; Playwright tests for crediting a tenant and checking it from the tenant's side and in the audit log, suspending and reactivating with the tenant's banner, tenant owners blocked from the console and its API, and axe and no-horizontal-scroll checks on every operator page in both layouts.
