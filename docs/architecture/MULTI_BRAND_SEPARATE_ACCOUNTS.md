# CloudComAI + TextTora Multi-Brand Architecture

**Status:** Proposed architecture; decision A approved for account separation  
**Scope:** Architecture and staged implementation plan only  
**Brands:** CloudComAI and TextTora  
**Codebase:** `cloudcomai/cloudcomai-platform`

## 1. Decision record

### D-MB-01 — Separate accounts per brand

CloudComAI and TextTora are independent products delivered from one shared codebase.

- A person using both products has two independent accounts.
- Registration, login identifiers, passwords, password recovery, email/mobile verification, MFA enrollment, sessions, and account lifecycle are brand-scoped.
- An account created in one brand does not automatically exist in the other.
- No cross-brand account linking, SSO, shared profile, or account discovery is included.
- Users, conversations, groups, contacts, files, calls, notifications, settings, and audit events remain isolated by brand.
- Shared application code and infrastructure do not imply shared customer data.

This is the selected MVP and initial production model. Any future shared identity capability requires a separate decision and security review.

## 2. Goals and non-goals

### Goals

1. Build and maintain one web/mobile/backend codebase.
2. Produce separately branded CloudComAI and TextTora web and mobile applications.
3. Keep each brand's identity, accounts, data, configuration, and release artifacts distinct.
4. Preserve existing CloudComAI behavior and data while introducing TextTora safely.
5. Make brand selection explicit, validated, and server-controlled.
6. Keep hosting-provider-specific concerns behind existing deployment/configuration boundaries.

### Non-goals for this phase

- Shared login or cross-brand identity.
- Cross-brand messaging, contacts, groups, search, file sharing, or calling.
- A full tenant administration portal or customer self-service brand creation.
- A production hosting migration or infrastructure purchase.
- Enabling private calling or changing its existing fail-closed feature flags.
- Running production database migrations or deploying either brand.

## 3. Target architecture

```text
                 Shared repository / shared code
  +----------------------------------------------------------+
  | Web app | Mobile app | Shared packages | PHP API         |
  | Auth engine | Chat | Notifications | Storage | Calling   |
  +----------------------------------------------------------+
                 |                         |
          CloudComAI build           TextTora build
          cloudcomai.com             texttora.com
          CloudComAI app             TextTora app
                 |                         |
          validated brand context at API boundary
                 |                         |
  +----------------------------------------------------------+
  | Shared backend code and database infrastructure         |
  |                                                          |
  | CloudComAI account/data partition | TextTora partition   |
  | CloudComAI files/notifications    | TextTora equivalents |
  +----------------------------------------------------------+
```

The backend is one codebase and both brands will use **one shared MySQL database** initially. The selected isolation model is explicit `brand_id` partitioning: every brand-owned record must carry a non-null `brand_id` (or an equivalent immutable, database-enforced parent relationship), and access must be enforced server-side on every operation. Separate databases are not part of the initial implementation. Reconsider physical separation only if operational, contractual, performance, or regulatory requirements later justify it.

## 4. Brand configuration

Create a typed, validated brand registry rather than scattering brand-name conditionals throughout the apps.

Suggested structure:

```text
packages/brand-config/
  schema/
  registry/
    cloudcomai/
      brand.json
      theme.*
      assets/
    texttora/
      brand.json
      theme.*
      assets/
  resolve-brand.*
```

Each brand definition should cover:

- Stable immutable key: `cloudcomai` or `texttora`.
- Display name, legal/product name, website, and allowed web hostnames.
- Theme tokens, logos, app icon, splash screen, favicon, and PWA assets.
- Android application ID and iOS bundle identifier.
- URL/deep-link scheme and app display name.
- Support contact, terms URL, privacy URL, and store metadata.
- Email/SMS sender identity and notification templates.
- Brand-specific public feature availability and API environment configuration.

Secrets, signing credentials, database credentials, and private provider keys must not be stored in brand JSON or committed to the repository. Build-time configuration selects a known brand definition; arbitrary values supplied by a browser or mobile client must not create a brand.

## 5. Brand resolution and trust boundary

The backend must determine the effective brand from a trusted, allowlisted application context:

1. Web: map the normalized request host to a registered brand.
2. Mobile: identify the registered app/client using a server-configured application identifier or a brand-specific API audience/key. Do not trust a free-form `brand_id` request field.
3. Validate the resolved brand on every authenticated request.
4. Bind the authenticated session/token to exactly one brand.
5. Reject requests when host, client identity, token brand, or requested resource brand disagree.
6. Never allow a client to switch an existing session into another brand.

If a reverse proxy supplies the original host, only trust forwarded-host headers from explicitly trusted proxy infrastructure. Normalize hostnames and reject unknown hosts.

## 6. Account and authentication model

Use independent brand-scoped identities. The logical identity key is `(brand_id, user_id)`; user-facing login identifiers must be unique within a brand, not globally across both brands.

- Separate registration and invitation flows.
- Separate email/mobile verification state.
- Separate password hashes and password reset tokens.
- Separate MFA settings, recovery flows, remembered-device state, and sessions.
- Separate account status, profile, preferences, and consent records.
- A user may use the same email address or phone number in both brands, but must complete each brand's account setup independently.
- Password reset or account deletion in one brand must not affect the other.
- Do not reveal whether an email/phone exists in the other brand.

Access and refresh tokens must carry a server-issued brand claim. Validate it against the server-side session and resource on every request. Token audience/client identity should also distinguish the brand applications.

## 7.1 Selected database topology

**Decision D-MB-02: one shared MySQL database with strict `brand_id` isolation.**

- Both brands initially share one MySQL database/schema and one application connection.
- `brands` is a controlled registry with stable keys such as `cloudcomai` and `texttora`; arbitrary client-provided brand identifiers are never accepted.
- Add a non-null `brand_id` to every brand-owned root and security-sensitive table. Child tables must either carry `brand_id` directly or use composite foreign keys that prove the parent belongs to the same brand. Prefer direct `brand_id` where it improves query safety and indexability.
- Replace global uniqueness for login identifiers with brand-scoped uniqueness, e.g. `UNIQUE (brand_id, normalized_email)` and `UNIQUE (brand_id, normalized_mobile)`. Preserve existing CloudComAI identifiers during the migration.
- All joins between brand-owned records must include matching brand scope; IDs alone are not sufficient authorization.
- Existing production and development records are backfilled to `cloudcomai`. TextTora starts with an empty partition. No CloudComAI customer data is copied to TextTora.
- Migrations must be additive and staged: create/register brands, add nullable columns, backfill CloudComAI, add supporting indexes and composite constraints, validate counts/orphans, then enforce `NOT NULL`. Do not deploy until every application query and asynchronous worker is brand-aware.
- The rollout needs a verified backup, a reversible application rollout plan, and a documented rollback procedure. No production migration is authorized by this decision.

## 7. Data isolation requirements

Every brand-owned table must carry a non-null `brand_id` (or an equivalent immutable brand partition key), directly or through a rigorously enforced parent relationship. Prefer explicit `brand_id` on security-sensitive and frequently queried tables.

Required controls:

- Composite uniqueness, such as `(brand_id, normalized_email)`, where uniqueness is brand-scoped.
- Composite foreign keys where supported, such as `(brand_id, conversation_id)`, to prevent cross-brand references.
- Every read, write, update, delete, search, export, and background job must apply the authenticated brand scope.
- Derive brand scope from trusted authentication/request context, never from a client-selected filter alone.
- Cache keys, search indexes, queue payloads, temporary files, and analytics dimensions must include brand scope.
- Admin/support tools must require explicit brand context and record access in audit logs.
- Avoid unscoped ORM/repository methods; provide brand-scoped data access helpers and tests.

Apply isolation to at least:

| Domain | Isolation requirement |
|---|---|
| Users and authentication | Independent accounts, credentials, sessions, MFA |
| Contacts and invitations | Brand-local visibility and invitation lifecycle |
| Chats, messages, groups | No cross-brand membership or lookup |
| Attachments and media | Brand-scoped authorization and storage namespace |
| Notifications | Brand-specific sender, templates, preferences, delivery history |
| Calling | Brand-scoped authorization and call records; keep disabled flags unchanged |
| Settings and consent | Brand-specific values and policy acceptance |
| Reports, exports, imports | Brand-scoped queries and files |
| Audit/security events | Brand context on every event |

## 8. Database and existing CloudComAI data

Use an additive migration strategy.

1. Add a brand registry/reference table with stable keys and an enabled/disabled status.
2. Add `brand_id` to existing CloudComAI-owned tables with a safe migration default/backfill of `cloudcomai`.
3. Add indexes and brand-scoped unique constraints after validating existing duplicates.
4. Add composite relationships/constraints where practical.
5. Ensure new writes always set brand scope in the backend.
6. Introduce TextTora only after isolation tests pass.
7. Keep rollback scripts and a verified backup/restore procedure.

Do not infer brand from user-controlled fields during backfill. Existing production rows belong to CloudComAI unless an audited data review proves otherwise. TextTora must start with a clean, independent account/data partition. Do not copy CloudComAI customer records into TextTora.

One shared MySQL database with `brand_id` isolation is the approved initial and launch topology (D-MB-02). If a later technical, contractual, regulatory, or operational requirement makes this topology unsuitable, propose a separately reviewed architecture decision; do not silently switch database topology or weaken isolation.

## 9. Files, jobs, and external services

- Use brand-specific object-storage buckets or immutable prefixes and verify brand ownership on every download/upload.
- Include `brand_id` in queue/job payloads and revalidate it when the job executes.
- Keep email/SMS sender names, templates, callback URLs, and credentials brand-specific.
- Scope push notification credentials, app registrations, and deep links to the relevant brand.
- Keep API base URLs and CORS allowlists explicit per deployment.
- Keep provider integrations behind adapters; brand configuration chooses a registered provider configuration, not arbitrary endpoints or secrets.

## 10. Web, mobile, and release strategy

### Web

Build two independently configured web artifacts from the same source:

- CloudComAI: its own domain, metadata, theme, assets, legal links, and API audience.
- TextTora: its own domain, metadata, theme, assets, legal links, and API audience.

Unknown hosts must fail closed rather than silently showing a default brand. Avoid changing brand at runtime after a user is authenticated.

### Mobile

Maintain two distinct store identities and build profiles:

- Separate Android application IDs and iOS bundle identifiers.
- Separate app names, icons, splash screens, URL schemes, push credentials, and store listings.
- Separate release channels and signing secrets.
- Same shared React Native source and shared feature implementation.

Do not change the existing CloudComAI production identity as part of introducing TextTora. Confirm final package IDs, bundle IDs, domains, the shared support mailbox, and legal URLs before release configuration is finalized.

## 11. Authorization and security acceptance criteria

The implementation is not complete until automated tests prove:

1. A CloudComAI token cannot read or mutate TextTora data, and vice versa.
2. Changing a client-supplied brand field or URL cannot change the authenticated brand.
3. Cross-brand IDs cannot be used to access messages, users, groups, files, calls, or exports.
4. Password reset, verification, MFA, logout, and account deletion affect only the selected brand.
5. Unknown hosts, app identities, token audiences, and mismatched token brand claims are rejected.
6. Background jobs and notification delivery cannot cross brand boundaries.
7. Search, caches, reports, imports, and admin tools remain scoped.
8. Existing CloudComAI account login and core chat flows continue to work after migration.
9. Tests include same email/phone registered independently in both brands.
10. No secrets or production customer data are included in the repository or test fixtures.

## 12. Implementation phases and gates

### Phase 0 — Architecture (this document)

- Record separate-account decision.
- Agree on brand configuration and data-isolation model.
- Inventory existing brand assumptions, tables, auth flows, storage, notifications, and release settings.

**Exit:** architecture reviewed; no production behavior changed.

### Phase 1 — Brand foundation

- Add brand schema/registry and validation.
- Extract hard-coded brand labels, themes, assets, legal/support links, and metadata.
- Restore CloudComAI as an explicit brand alongside TextTora.
- Add deterministic build selection for web and mobile.

**Exit:** both brands build independently; existing CloudComAI identity remains unchanged.

### Phase 2 — Backend brand context and account identity (implementation in progress)

- Add trusted host-based brand resolution; ignore client-supplied brand identifiers.
- Add a controlled `brands` registry and brand-scoped uniqueness for account email, mobile, and user ID.
- Bind newly issued tokens to one brand; accept legacy tokens only for CloudComAI during transition.
- Keep TextTora disabled until all customer-data domains and workflows are scoped.
- Continue with brand-scoped sessions, MFA/recovery, repositories, and authorization tests.

**Current implementation slice:** Draft PR #296 adds the host resolver, a fail-closed TextTora gate, brand-bound token claims, brand-scoped registration/login, OTP/MFA, password recovery, session lifecycle, remembered devices, and additive schema/migration coverage. Migrations `042`–`051` are being validated on disposable MySQL databases. The implementation also scopes notification devices/history/queues and CLI delivery, chat/message state, social relationships, stories, Creator Clicks, attachment metadata and storage, profile/group media, privacy/preferences, Google Contacts, backups, polls, live locations, and supporting account-owned records. Database triggers now validate the active request brand for chat, social, story, Creator Clicks, and remaining account-owned writes/updates. Migration `051` adds foreign keys from all scoped customer-data tables to the registered `brands` table; the API and background workers require both configuration and database registry enablement. Clean-install SQL declares the remaining account-data brand columns and indexes, and deliberately runs trigger/FK migrations after the tables are created. This is still under audit and is not yet an approval to enable TextTora.

**Exit:** unknown/mismatched brand requests fail closed and every account/session operation is brand-bound.

### Phase 3 — Database isolation (in progress)

- Inventory every customer-owned table, relationship, index, and query path.
- Add/backfill CloudComAI brand scope using additive migrations; enforce brand-aware indexes and database trigger validation for relationships and request context.
- Migration sequence currently under implementation: `042` account identity, `043` OTP/recovery, `044` sessions/remembered devices, `045` notifications, `046` chat core, `047` social graph, `048` stories, `049` Creator Clicks, `050` remaining account-owned data, and `051` brand-registry foreign keys.
- Scope chats, messages, groups, contacts, files, notifications, calls, preferences, audit data, jobs, imports/exports, search, caches, reports, and admin operations. CLI cleanup, backups, notification delivery, and receipt checks must iterate enabled brands using trusted server-side context.
- Keep CloudComAI media paths compatible while resolving profile/group media through the active brand; new TextTora profile/group media uses its own directory. Attachment, story, and Creator Clicks media paths are also brand-namespaced.
- Add cross-brand negative tests for every domain and migration/rollback tests against disposable databases. Current migration integration coverage includes same-identifier accounts, OTP/recovery, sessions, notifications, chat membership/messages, social relationships, stories, Creator Clicks, and the remaining account-owned table triggers.
- Create a clean TextTora partition only after the full isolation gate passes.

**Exit:** no unscoped data path remains and all cross-brand isolation tests pass. This gate has not yet been declared complete; CI, migration backfill tests, API query audits, storage path checks, and async-job isolation tests must all pass before TextTora can be enabled.

### Phase 4 — Integrations and operations

- Scope files, jobs, search, caches, notifications, imports, exports, and admin tooling.
- Configure independent service credentials where required; both brands use the shared support-email sender.

**Exit:** cross-brand isolation tests pass across asynchronous and external workflows.

### Phase 5 — Release readiness

- Build/install both mobile identities and deploy both web artifacts to non-production environments.
- Run multi-account and cross-brand negative tests.
- Complete privacy/legal/store metadata review, backup/restore rehearsal, monitoring, and rollback rehearsal.

**Exit:** explicit product/security approval for each brand before any production release.

## 13. Relationship to current PR #288

PR #288 currently consolidates TextTora branding/artwork with private-calling foundation work. It is a draft and is not yet a complete dual-brand implementation.

- Do not treat the current TextTora-only branding as the final multi-brand architecture.
- Review/rework its branding changes so CloudComAI remains a first-class brand and TextTora is selected through the registry/build configuration.
- Keep private calling disabled by default; this architecture does not authorize enabling it.
- Do not merge PR #288 or run its migration in production until the branding/data-isolation approach is implemented and reviewed.
- This architecture document is independent of PR #288 and does not merge, close, or modify that PR.

## 14. Decisions still required before release implementation

The separate-account decision is final for this plan. These operational values can be confirmed during the relevant implementation phase:

- Final TextTora web domain and CloudComAI/TextTora hostname mapping.
- Final Android application ID and iOS bundle identifier for each brand.
- Shared MySQL with strict `brand_id` isolation is decided. Any future move to physical database separation requires a new architecture decision.
- One shared support-email sender; configure brand-specific SMS/provider credentials independently where required.
- Final support, terms, and privacy URLs for each brand.
- Whether both brands launch together or TextTora follows CloudComAI after a staged pilot.

Minor implementation details should follow existing repository conventions. Any change that weakens brand isolation, shares identity, copies customer data, changes production hosting, or enables calling requires a separate explicit decision.
