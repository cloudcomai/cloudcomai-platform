# CloudComAI Platform

CloudComAI Platform is the independent monorepo for the CloudComAI web, mobile, shared client packages, and PHP backend applications.

## Repository layout

- `apps/web` — React and Vite web application migrated from `cloudcomai_chat_ui`
- `apps/mobile` — React Native and Expo mobile application foundation
- `packages/api-client` — shared HTTP client boundary
- `packages/auth` — shared authentication contracts and abstractions
- `packages/types` — shared domain types
- `packages/chat-core` — transport-independent chat synchronization boundary
- `packages/validation` — shared validation rules
- `packages/utils` — shared utilities
- `backend` — PHP 8.3 and MySQL backend migrated from `cloudcomai-backend`
- `deployment` — deployment documentation and scripts, separated by application

## Hosting constraints

The production architecture targets static web assets plus PHP 8.3 and MySQL on GoDaddy Web Hosting Starter. Phase 1 does not depend on a Node.js production server, Redis, WebSockets, persistent processes, Docker, Kubernetes, or SSH deployment.

## Local web development

1. Install Node.js and pnpm.
2. Copy `apps/web/.env.example` to `apps/web/.env`.
3. Configure `VITE_API_BASE_URL`.
4. Run `pnpm install` and `pnpm dev:web`.

## Backend setup

See [`backend/README.md`](backend/README.md). Production credentials and generated runtime files must not be committed.

## Deployment

- InfinityFree Dev deployment uses the dedicated manual `.github/workflows/deploy-infinityfree-dev.yml` workflow. See [Dev environment setup](docs/DEV_INFINITYFREE_SETUP.md).
- The legacy `.github/workflows/deploy-infinityfree.yml` workflow is retained for review and must not be used as the new Dev deployment path.
- GoDaddy production deployment uses the separate, manual
  `.github/workflows/deploy-godaddy.yml` after it has been merged into `main`.
- Complete the [GoDaddy production setup](deployment/GODADDY_PRODUCTION.md)
  before the first production workflow run.

## Implementation status

The monorepo reuses the approved frontend and backend foundations while keeping
hosting credentials and runtime state outside the repository. Production
deployment requires explicit manual confirmation and does not run from pull
requests.
