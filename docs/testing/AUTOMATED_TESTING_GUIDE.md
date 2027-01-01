# CloudComAI automated testing guide

## Scope and safety

This guide applies only to the active `cloudcomai/cloudcomai-platform` monorepo. The legacy repositories `cloudcomai-backend`, `cloudcomai_chat_ui`, and `cloudcomai-calling-service` are out of scope.

All automated tests must use disposable test data and isolated databases. Never point test jobs at production APIs, production databases, or production credentials. Brand-sensitive tests must exercise CloudComAI and TextTora independently and verify that records, identities, sessions, notifications, and media do not cross brand boundaries.

## Current automated test inventory

Baseline inventory from the mainline tree reviewed for this initiative:

| Area | Test files | Runner |
|---|---:|---|
| PHP backend | 45 | PHP CLI; MySQL 8 for DB integration tests |
| Python deployment/storage | 5 | Python 3 |
| Web | 31 | Node built-in test runner |
| Mobile | 47 | Node built-in test runner |
| Shared packages | 12 | Node built-in test runner |
| **Total** | **140** | Mixed |

The 45 PHP files include four case/helper files (`account_backup_cases.php`, `forward_receipt_cases.php`, `lifecycle_cases.php`, and `public_status_cases.php`) that are included by larger integration suites and must not be invoked independently. The 5 Python files comprise one backend storage test and four deployment/storage script tests.

### Web test coverage areas

- Brand config, brand shell, HTML build, legal branding, routes, theme and responsive parity.
- Account security, API base URL and password recovery.
- Chat background sync, contact avatars, media optimization, share links and voice/audio UI.
- Creator Clicks foundation, lifecycle and permissions.
- Group management, mentions, polls, public-chat management and UI enhancements.

Web tests live under `apps/web/test/` and run with `pnpm --filter @cloudcomai/web test`.

### Mobile test coverage areas

- Brand configuration, account backup, app lock and screen-capture behavior.
- Chat state/rendering, scroll behavior, attachments, filesystem storage, uploads and media previews.
- Contacts, avatars, forwarding, mentions, reactions and read receipts.
- Creator Clicks deletion, navigation, permissions and media references.
- Notifications, public chats, polls, privacy, screenshot alerts and video previews.

Mobile tests live under `apps/mobile/test/` and run with `pnpm --filter @cloudcomai/mobile test`.

### Shared package coverage areas

- API client and API contract behavior, friend requests and logging.
- Authentication.
- Chat core: avatars, emoji picker, message sync, messaging store, public-chat content and read tracking.
- Input validation.

Shared tests live under `packages/*/test/` and run through the root recursive test command.

### Backend and deployment coverage areas

- Authentication, password recovery, MFA, user validation and brand identity.
- Messaging, read receipts, forwarding, privacy, retention, notifications and media.
- Groups, public chat, polls, mentions, Creator Clicks and Ring Bells.
- Schema/migration parity, UTF-8 schema, backups and deployment/storage safety.

PHP tests live under `backend/tests/`. Python deployment/storage tests live under `scripts/tests/` and `backend/tests/`.

## Standard commands

Run the full JavaScript workspace suite:

```bash
pnpm install --frozen-lockfile
pnpm test
```

Run the API and feature contract checks:

```bash
pnpm verify:api
pnpm verify:trusted-user
pnpm verify:moments
```

Run web and mobile production exports:

```bash
pnpm build:web
VITE_APP_BRAND=texttora pnpm build:web
pnpm build:mobile
```

Run backend tests locally (requires PHP 8.3, PDO MySQL, and a disposable MySQL 8 instance):

```bash
php -d zend.assertions=1 -d assert.exception=1 backend/tests/<test-file>.php
```

**Important:** PHP assertions must be explicitly enabled. A test file that relies on `assert()` can otherwise report success while its assertions are disabled. CI now sets `zend.assertions=1` and `assert.exception=1` for PHP test execution.

## CI behavior

The `Validate monorepo` workflow runs on pull requests to `main`, pushes to `main`, manual dispatch, and a daily schedule at 00:00 India Standard Time. It validates:

1. Python deployment/storage safeguards.
2. All recursive Node workspace tests.
3. API/trusted-user/Moments contract verifiers.
4. CloudComAI and TextTora web builds.
5. Expo mobile export.
6. PHP syntax and the explicitly enumerated PHP test suites against an isolated MySQL 8 service.
7. The opt-in Docker deployment simulation only under its existing guarded conditions.\n\nA separate CodeQL workflow scans JavaScript/TypeScript and Python. It does not deploy the application.

The validation workflow does not deploy the application. Do not use the combined PR action command as a test trigger because that command also includes a production deployment workflow.

## Test quality classification and known limits

The existing suite is a useful regression foundation, but test file counts do not equal independent user journeys or assertions. Existing checks span:

- Static/source-contract checks that inspect source strings or expected SQL/schema fragments.
- Pure logic/unit tests that call functions and package APIs.
- Database integration tests that create disposable schemas and exercise migrations/data behavior.
- Python deployment/storage validation.

Static/source-contract tests should remain where they protect important wiring or deployment contracts, but they are not substitutes for runtime UI or API behavior tests. When adding a behavior test, prefer asserting the user-visible or API-visible outcome rather than implementation-specific source formatting.

The repository did not contain an established Playwright/Cypress browser E2E suite, Maestro/Detox/Appium device E2E suite, accessibility automation, visual regression, or load testing at the time of this audit. A separate CodeQL workflow now scans JavaScript/TypeScript and Python on pull requests, mainline pushes, and weekly schedule. PHP-specific static security analysis and dependency review remain unconfigured. Node's built-in test runner now emits native per-workspace coverage summaries; this is an initial coverage signal, not yet a consolidated threshold or coverage artifact. These are separate testing layers and must be added deliberately with stable test accounts, isolated test services, deterministic fixtures, and non-production endpoints. Do not represent the current Node source tests or Expo export as browser/device E2E coverage.

## Recommended acceptance gates

- Every defect fix adds a regression test at the narrowest reliable layer.
- Brand isolation is tested for both brands wherever identities, sessions, messages, media, notifications, or tenant-owned data are involved.
- Migration tests run against disposable MySQL schemas and verify repeatability where migrations are intended to be idempotent.
- CI failures are investigated; do not silence tests or add broad retries to mask flakiness.
- Browser and physical-device acceptance remain required for flows that cannot be credibly validated by source/unit tests.
- Production deployment, production migration, and feature activation remain separate from validation.
