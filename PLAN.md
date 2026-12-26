# Gitpush completion plan

## Integration status against e72c1a2

The checklist below is the original acceptance plan, not a current list of missing source files. All active modules are in `src/` and `public/`. No original preview files were removed. See the README for exact setup, bounds and implementation differences.

- Appearance and Phase 0: theme integrated into the exported layout, Settings and CSS; local assets, static export, CSP hashing and existing safety tests retained. Anonymous OPTIONS probes returned GitHub REST/GraphQL 204 and GitLab REST 200. This is not authenticated browser-write verification.
- Phase 1: Files, lazy reads, paired rename/deletion, download, editing, selection and grouped commit review use the original staging reducer and providers.
- Phase 2: paged refs, pinned branch creation, proposal flow, request list/detail, close and guarded merge/squash integrated. The existing-branch request flow is the manual recovery path. A provider can reject a merge or make check data unavailable.
- Phase 3: immutable tree comparisons replace patch parsing. Tree limits fail closed; merge reversion and special modes are excluded. Restore, inverse staging, native GitLab revert and branch comparison are integrated.
- Phase 4: dynamic editor, local branch drafts, reset and GitLab public-client PKCE integrated. Registration and the hosted callback are external prerequisites.
- Local evidence: Vitest covers provider fixtures, staging, conflict and history safety. Chromium demo exercised the export at desktop and 390px, including theme, file navigation, editing, restore after reload, proposing and squashing. Vercel CLI produced static output with local Next.js project settings, no hosted account settings or deployment.
- Still required for release sign-off: register and exercise GitLab OAuth, run the disposable authenticated GitHub and GitLab acceptance matrix below (including limits, protection rules and partial failures), check the target Vercel dashboard and verify the published URL. Optional GitHub App, offline shell and additional providers are not included.

## Reliability and speed update

- CI checks and the live GitHub test are in place (see README).
- History uses listed parents and caches inventories. Request counts are covered by unit tests.
- Protected GitHub branches lead to a proposal. The refusal is covered by unit and live tests. In a local Chromium run the refusal was real and the proposal writes were simulated.
- Not run: GitLab against the real service, opening a real pull request through this flow, the hosted deployment.

## Original checklist

Source of truth: `gitpush.txt` sections 1–13. Baseline: linked repository README (`upstream.md`). A local interaction is not proof of a provider workflow. All integration work belongs in the original Next.js 16 / React 19 strict TypeScript project, preserving client-only export, its design, existing workers and provider interfaces. No source comments or additional runtime services.

## Appearance — overlay prepared, integration pending

1. Merge the four files under `upstream/` with the original source. Keep dark tokens and apply light overrides to panels, dialogs, editor, hunk controls, status labels, syntax and focus states. System is the initial preference. Persist only the mode, not the resolved OS color. Test storage denial, OS changes, reload, tab synchronization, hydration and first paint under the export CSP.
2. Check Light, Dark and System in both OS modes at desktop and 390px, keyboard only, zoomed and with long paths. Check native controls, disabled states, menus, errors, contrast and mobile navigation. Confirm icon and manifest colors.

## Phase 0 — baseline reported implemented upstream, revalidation pending

1. Check out the actual project. Inspect uncommitted changes. Confirm no database, API proxy, telemetry, third-party assets or server-only dependency. Preserve self-hosted fonts, CSP hashes, headers, manifest and mark.
2. Retest direct provider CORS and permissions with disposable repositories. Document actual limits for GraphQL commits and GitLab action payloads. Check empty projects, rate-limit and expired-session flows, stale tips and partial failure. No automatic write retries, force push or guessed batching. Review exactly one atomic write whenever supported.
3. Retain traversal, sensitive name, control character, collision and duplicate checks. Scan changes and message with per-review approvals. Keep token handling memory-only. Verify escaped rendering, small bounded SHA cache, workers with fallback, selection-independent stats, pagination and guarded dialogs. Extend Vitest coverage for each regression.

## Phase 1 — public preview and local staging available; integrate provider writes

1. Extend both adapters and demo with paged directory reads, immutable refs, lazy blob loading, download, binary metadata and unsupported file notices. Use blob IDs to skip unchanged files, limit concurrent reads, bound memory, and show incomplete trees. Preserve case and prevent file/directory conflicts.
2. Connect Files actions to the original staging reducer. Rename stages a linked delete and add. Delete must confirm and remain reversible before push. Add copy path, preview and grouped review with totals, destination and exact write count.
3. Acceptance: on each disposable provider repository, browse nested paths, edit, rename and delete, uncheck one change, commit once, inspect the provider diff and verify unselected work remains. Repeat with a moved head; never overwrite silently.

## Phase 2 — local simulation available; integrate real branches and requests

1. Implement branch search over paged refs, creation from a pinned tip, dirty-work guard and default-target discovery. On a new branch, explicitly distinguish branch creation, commit and request creation outcomes. Recover from partial success without duplicate writes.
2. Implement provider request list/detail, create, close, merge and squash. Show head, base, checks and conflicts; refresh immediately before merging, reject a changed head and link to provider resolutions. Confirm destructive actions. Preserve provider-specific details inside adapters.
3. Acceptance: test >100 branches and both merge modes, permissions, conflicting updates, protected branches, close and partial failure on GitHub and GitLab.com. Confirm resulting branch tips independently.

## Phase 3 — local history available; integrate remote history and undo

1. Page historical commits. Load changed file metadata on demand and resolve parent/child blobs by immutable ID. Support initial commits, deletions and renames. Warn on provider truncation; never revert from incomplete data. Cache session entries. Add branch comparison over the shared reviewer.
2. Restore historical content through staging. Review inverse operations against the current tip. Use GitLab's revert endpoint or a verified GitHub inverse commit. Block ambiguities and conflicts; never reset history. Handle merge parents explicitly.
3. Acceptance: compare divergent branches, inspect and revert an externally created commit, restore one old file and confirm unchanged history on both providers. Exercise large, binary and missing paths.

## Phase 4 — native editor and demo drafts available; production integration pending

1. Dynamically bundle CodeMirror 6 for line numbers, search, undo and keyboard accessibility. Verify 500+ lines, guard unsaved dismissals and preserve preview limits.
2. Add debounced, versioned IndexedDB drafts per provider/repository/branch with editor state and baseline IDs. Exclude credentials and overrides. Offer restore, reset and disconnect cleanup. Test populated upgrades, quota denial and stale-head reapply or discard with explicit remote summaries.
3. Register the GitLab public OAuth client and approved redirect origin. Validate PKCE, state, scope requirements and cancellation in the original environment. Keep the existing PAT path and improve repository picker and permission guidance. GitHub App exchange, extra providers and offline shell remain optional subject to the brief's privacy gates. Never cache provider responses.
4. Acceptance: restore drafts after reload without session leakage; sign into GitLab without manually typing a token; complete a disposable end-to-end workflow. Document local storage and clearing.

## Release gate after each phase

Use Node 22.13+ in the actual checkout: `npm ci`, `npx next typegen`, `npm run typecheck`, `npm run lint`, `npm test`, `npm run build`. Test the generated `out/` with the final CSP. Verify the browser network log without recording credentials, desktop and 390px screens, keyboard focus, demo isolation, no unexpected app-origin requests, provider parity and error recovery. Record real results separately from mock coverage. Update the upstream README and get approval before publishing. No release gates are claimed passed by this plan.