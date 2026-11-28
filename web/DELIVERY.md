# Delete no longer leaves a stray copy: 28 November 2026

Production at https://flow.gameeconomistconsulting.com runs commit `c63c8dd` (branch `fix/delete-reopen-pointer`, merged to main as PR #13, merge commit `53b7deb`). Production Worker version: `0fdc2a88-fd00-4838-82cc-9f4b5515b848`. Staging: `5b40f152-05b9-4e8b-9839-80c1fda32ee9`. Both serve app `main-CEVr7gk8.js`. The Worker code is unchanged; only the app bundle differs. The previous production version, for rollback, is `7945424a-39fe-44d9-a98e-c31b81ed31bf`.

## What was wrong

The browser keeps a pointer to the diagram it reopens on start. Deleting that diagram cleared the pointer. On the next load the app found nothing to reopen, so it saved a copy of the diagram shown at start-up into the account. It happened when the deleted diagram was the last one saved in that browser and a different, unedited diagram was open. The fault shipped with delete in PR #9 earlier the same day.

## What went live

After a delete of the diagram the pointer names, the pointer moves to the open diagram if this browser holds a saved copy of it, otherwise to the newest saved copy left in this browser. It is cleared only when no copy is left. A first draft moved the pointer to the open diagram unconditionally; that fails when the open diagram is a read-only Community or shared view, which has no copy in the browser, so it was not released.

## Verification

- 159 automated tests, the type check, the production build and the staging dry run passed on the deployed commit; the two GitHub checks on PR #13 passed. The three new storage tests fail on the previous `removeLocal`, and two of them fail on the unreleased first draft.
- Staging, in a signed-in browser on the new bundle, with the document list read from `/api/documents` before and after:
  - The original sequence: a diagram with a browser copy open and unedited, the pointer naming a different diagram, that diagram deleted through the button. The pointer moved to the open diagram. After a reload the list went from 6 to 5 and no new ID appeared in two reads 12 seconds apart. The diagram deleted here was the stray copy the fault had left on staging.
  - The read-only case: a throwaway diagram created (so the pointer named it), the Community diagram opened as a read-only snapshot, the throwaway deleted. The pointer moved to the newest remaining browser copy, the reload opened that diagram, and the list stayed at 5 with no new ID.
- Production readback: the new bundle is served, `/api/health`, `/api/gallery` and `/api/catalog` return 200, and the signed-in account still has the same number of diagrams and reopens the same one, read twice 12 seconds apart.
- Not run: a delete on production; the two-tab case; a signed-out delete in a browser.

## Carried forward

- When no saved copy is left in the browser after a delete, the pointer is cleared and the next load still saves a copy of the diagram shown at start-up. That is the same behaviour as a first sign-in on a new browser.
- Traced in code, not run: another open tab can write a deleted diagram's browser copy back. That was on main before this change and is unchanged.
- Traced in code, not run: the newest remaining browser copy can be a personal preset, which then reopens for direct editing. Main could already reach that state by saving a preset; this change adds a delete as a second way into it.
- The release-readiness checker from PR #2 (`assertReleaseReady`) is still not on main.

---

# Community diagrams open again: 28 November 2026

Production at https://flow.gameeconomistconsulting.com runs commit `d0c5469` (branch `fix/community-open`, merged to main as PR #11, merge commit `5129554`). Production Worker version: `7945424a-39fe-44d9-a98e-c31b81ed31bf`. Staging: `56719f60-ef0e-4c70-9348-9a6a51d310fe`. The app bundle is unchanged, `main-DnpEFQS9.js`; only the Worker differs. The previous production version, for rollback, is `e8c473de-9443-4482-bde3-5e2ec2c00024`.

## What was wrong

Opening a Community diagram returned 401 "Access denied" on staging and production, and so did an MCP read of `publication:<id>`. Both live databases carry `202609140003_release_gate.sql`, which revokes anonymous reads of `publications` and leaves an owner-only read policy. It was applied from `codex/gec-flow-release` (open PR #2) and never reached main, so main's Worker kept reading publications with the anon key. The fault dates from the first Worker deployed from main after that migration, on or before 14 November; it was found on 28 November.

## What went live

- `GET /api/gallery`, `GET /api/gallery/:id`, `GET /api/gallery/:id/thumbnail` and the MCP publication read use the Worker's own key with the `listed` and not-`hidden` filters.
- `GET /api/gallery/:id` returns named columns only. It no longer returns the owner's ID.
- `202609140003_release_gate.sql` is in main, unchanged from the branch. It was already applied to both databases, so nothing was run.
- The database tests load the release gate, read the gallery the way the Worker does, and assert that an anonymous table read is refused.

## Verification

- 156 automated tests, the type check, the production build and the staging dry run passed on the deployed commit; the two GitHub checks on PR #11 passed. The two new tests were seen to fail with the anon key put back.
- Before the fix, read from both databases: the anon role has no SELECT on `publications`, and the only permissive policy is `publications_owner_read`.
- Staging, in a signed-in browser: the one Community diagram opened as a read-only snapshot from the library and from its `?gallery=` link. `GET /api/gallery` returned it, `GET /api/gallery/:id` returned the snapshot without `owner_id`, and an unknown id returned 404.
- Production readback: `/api/health` 200, `GET /api/gallery` 200 with no items, an unknown id 404, `/api/catalog` 200, `/mcp` 401 without a token.
- Not run: an open of a real Community diagram on production, because none is published there; the MCP publication read from a live client; a thumbnail fetch, because no publication has one.

## Carried forward

- The release-readiness checker from PR #2 (`assertReleaseReady`) is still not on main. Main serves any listed, unmoderated snapshot. The live databases were prepared for that checker; main matches their schema but not that intent.
- Deleting the diagram that the browser's reopen pointer names, while another diagram is open, leaves no pointer. The next page load then saves a copy of the on-screen diagram into the account. Seen on staging on 28 November (one stray copy). Fixed in PR #13; see the entry above.

---

# Delete for saved diagrams: 28 November 2026

Production at https://flow.gameeconomistconsulting.com runs commit `e33e957` (branch `feat/delete-diagram`, merged to main as PR #9, merge commit `a1247b7`). Production Worker version: `e8c473de-9443-4482-bde3-5e2ec2c00024`. Staging: `daad1110-8843-487e-9c5f-7969306a0cc2`. Both serve app `main-DnpEFQS9.js`. The previous production version, for rollback, is `73c03f07-bb94-4c7f-ae36-486610ae1da8`.

## What went live

- **Delete in the library.** Each row in My diagrams has a delete button with a confirm dialog that names the diagram. Signed in, one delete removes the account copy and this browser's copy; signed out, the browser copy. The open diagram's button is disabled, because autosave would write the copy back.
- **Cleanup in the database.** Migration `202611280001_delete_diagram.sql` adds an after-delete trigger on `documents` that removes the diagram's publication (reports cascade), its view count and its share links in the same transaction. It was applied to staging and then production before each Worker deploy.
- **Worker.** `DELETE /api/documents/:id` existed but nothing called it, it answered `{deleted: true}` whether or not a row matched, and it left publications and share links behind. It now returns 404 for a missing diagram and removes gallery thumbnails from Storage, best-effort.
- **MCP.** `delete_diagram` (`documentId`, `expectedRevision`) behind the edit grant; 409 on a stale revision. The consent screen says edit covers delete. Connections that already hold the edit grant gain the tool; the `documents_mcp_delete` policy already let such a token delete through PostgREST.

This is a hard delete. There is no trash and no revision history to restore from.

## Verification

- 154 automated tests, the type check, the production build and the staging dry run passed on the deployed commit; the two GitHub checks on PR #9 passed. The new tests cover the trigger and account isolation in PGlite, the route's token, 404 and Storage failure, the MCP permission and revision check, and local-copy removal. Each was seen to fail with the code it covers removed.
- Both databases, read before and after the migration: `documents_cleanup` and `clean_deleted_diagram` present, row counts unchanged, no orphaned publications or share links.
- Staging, in a signed-in browser: a throwaway diagram was made public and given a view link, then deleted from the library. Its `/api/catalog` entry and its publication row were gone, the view link returned 404 "This link has expired or been revoked", the five other diagrams were untouched and the browser copy was removed. A diagram that existed only in the browser deleted cleanly through the 404 path.
- Production readback: the bundle matches staging, `/api/health` returns 200, `/mcp` and an unauthenticated `DELETE /api/documents/:id` return 401.
- Production, in a signed-in browser: three superseded private drafts were deleted through the new button. The library went from 24 to 21 diagrams, the three removed ids were exactly the intended ones, and the existing share link on another diagram remained.
- Not run: `delete_diagram` from a real MCP client against staging or production, and the scripted browser suites in `web/tests/browser/`.

## Carried forward

- Rollback is `wrangler rollback --env production` to the version above, then `drop trigger documents_cleanup on public.documents; drop function public.clean_deleted_diagram();` on the database.
- A copy cached in another browser stays there until that browser deletes it. Saving it again returns the usual revision conflict.
- Retrying an old `operationId` for a diagram deleted since still returns its saved receipt.
- Seen during this release and not changed by it: `GET /api/gallery` and `GET /api/gallery/:id` return 401 "Access denied" on staging and production. The app browses through `/api/catalog`, which returns 200.
- On the local dev server the page logs `NaN` SVG attribute errors on load. Not checked against the previous commit.

---

# Card layers, input spacing and box sizes: 16 November 2026

Production at https://flow.gameeconomistconsulting.com runs commit `b6c420c` (branch `feat/card-layers`, merged to main as PR #7). Production Worker version: `73c03f07-bb94-4c7f-ae36-486610ae1da8`. Staging: `e9373af9-72ac-4063-99ab-9b95014187db`. Both serve app `main-06XAimc0.js`. The previous production version, for rollback, is `a836052e-0169-4c6c-9031-a515b5211cb6`.

## What went live

- **Card layers.** Cards take an optional `layer`: `live`, `design` or `proposal`. The title bar is plain, hatched, or hatched the other way, in the canvas, the SVG and the PNG. The legend gains a three-swatch box key only when a card is not `live`. The layer is set from the card menu, the inspector or a card `put` over MCP. Absent means `live`, so saved documents are not rewritten.
- **Input spacing.** A second root in the same stage and group is placed level with a card it feeds in the next stage.
- **Box sizes.** Action cards side by side in a group row take the height of the tallest one. A root with no rows or notes is its title bar alone.
- **Rule contract.** GEC-016 added and GEC-015 reworded; the contract is version `2026.11.16`.

## Verification

- 149 automated tests, the type check, the production build and the staging dry run passed on the deployed commit. Card heights changed, so `tests/fixtures/layout-geometry.json` was regenerated; every example and preset routes with no issues. Presets with long notes are taller: the Apex PNG went from 2066 to 2424 px high.
- Staging and production, in a signed-out headless browser: the bundle matches, `/api/health` returns 200, the app opened with no console errors and the card menu shows the Layer control. `render.html` rendered the Apex preset and `tests/fixtures/layers-demo.json` with no routing issues; the demo showed both hatches and the box key, and its production PNG is byte-identical to the local render that was inspected by eye.
- Production readback: `/mcp` returns 401 without a token.
- Not run: a signed-in save, the MCP tools against production, and the scripted browser suites in `web/tests/browser/`.

## Carried forward

- Rollback is `wrangler rollback --env production` to the version above.
- The on-canvas view has no legend, so the box key appears in the SVG and PNG only.

---

# Pipe legibility and main brought level with production: 14 November 2026

Production at https://flow.gameeconomistconsulting.com runs commit `93791c7` (branch `fix/popover-fits-viewport`, merged to main as PR #6). Production Worker version: `a836052e-0169-4c6c-9031-a515b5211cb6`. Staging: `6fa3660c-5161-48a1-84eb-f8c5affeeffb`. Both serve app `main-BqEG41jk.js`. The previous production version, for rollback, is `5383ad01-986d-445f-bace-e32bf8523750`.

## What went live

- **The unrecorded 22 September deploy is now in main (PR #4).** Production had been built from uncommitted work on a local checkout (bundle `main-B7Rw9ZeW.js`): investment path tracing, GEC embed support, guest research, the GEC logo and fonts. That work is committed, so main is a superset of what was live.
- **October work that had not been deployed:** the slide spacing preset, the title toggle, optional pipe labels, and the GEC standard in the validator and MCP.
- **Pipe legibility, first release (PR #5):** pipes coloured and tagged by resource, a resource key, dots at joins, gaps at crossings, 2 px forward pipes, focus dimming on hover, selection and key click, and a focused PNG export. Plan and deferred items: `tasks/plans/pipe-legibility.md`.
- **Menu fix (PR #6):** canvas menus measure themselves and stay inside the viewport.

## Verification

- 137 automated tests, the type check and the production build passed on the deployed commit. `route.points` is byte-identical before and after the pipe work for every example and preset at all three spacings.
- Staging, in a signed-in browser: a preset with inferable resources rendered five coloured resources, tags and the key with no console errors, and its PNG exported in Inter at 5296 x 3892. Rename and undo, the pipe resource control, pipe delete by pointer and undo, and saving all worked.
- Production readback: the bundle matches staging, `/api/health` returns 200, `/mcp` returns 401 without a token, an existing saved diagram opened, showed "Saved to your account" and exported a PNG with no console errors.
- Not run: the scripted browser suites in `web/tests/browser/` (`direct-canvas.js`, `researched-presets.js`, `public-catalog.js`, `visibility.js`). The checks above were done by hand.

## Carried forward

- Rollback is `wrangler rollback --env production` to the version above.
- Any local checkout that still holds the pre-merge uncommitted work is stale. Deploy only from main.

---

# Account and MCP activation: 14 September 2026

Production is active at https://flow.gameeconomistconsulting.com. Codex completed OAuth sign-in to the direct production MCP, and the staging MCP has its own verified connection. Separate Supabase projects run the three migrations, the asymmetric OAuth token hook and scoped consent. The production editor uses the same static build previously verified on staging.

## Live verification

- Real staging OAuth registration, PKCE, resource audience, read/edit grants and immediate revocation passed. Two accounts were isolated; read-only clients were denied by both the Worker and direct database writes. Revision conflicts and idempotent saves passed.
- Production MCP read the starter, created a private document, previewed and saved a rename to revision 2, rendered it with zero routing issues, and downloaded a valid 277,884-byte PNG. The verification client was revoked afterward; the Codex connection remains active. The private test diagram is named `MCP connection verified`.
- Staging catalog tests passed for daily deduplication, owner and MCP exclusions, ranking before pagination and immediate removal after a private visibility change. Production catalog readback returned six game presets with analytics available and zero initial counts. The starter remains separately pinned. No historical views were invented.
- The repository-scoped GitHub App created [verification PR #1](https://github.com/econosopher/figma-economy-flow-builder/pull/1). A retry returned the same PR. The bot changed only a new preset JSON and its manifest entry; main remained at `0897a8a` during this test. The PR is unmerged.
- Real email sign-in succeeded in both environments through separately stored Resend SMTP credentials. The verified sender domain is `mail.flow.gameeconomistconsulting.com`; only its dedicated DNS records were added. The GEC account has moderation access in both environments.
- All 96 local automated tests, TypeScript checking and the production build passed. Existing browser/PNG/performance verification for this unchanged frontend is recorded below. The OAuth activation exposed an opaque authorization-ID format; the validator and a regression test now accept it without treating it as a UUID.
- A live staging public-schema/data dump restored into isolated local PostgreSQL 17. Both document hashes and revisions matched for the two documents captured at backup time; owner filtering and denial of an unapproved OAuth client survived. Auth credentials were excluded. This verifies application-data restoration, not full Supabase Auth or Storage disaster recovery.
- Production observability received the health request and a deliberately generated zero-card `client_export_failed` verification event. Structured save, routing, render, MCP and GitHub failures are enabled; hourly cleanup and database operational queries are configured. No outbound alert subscription was created.

Production Worker after moderator-secret activation: `b7282612-b9bc-4c2a-a633-1771db9c105d`. Staging: `8393fe15-06f8-4af9-8eeb-224fcd9e27ea`. Both use app `main-slMr4qmE.js`. Credentials are in 1Password and Worker/Supabase secrets; none were supplied to Netlify or committed to GitHub.

## Remaining operations

GitHub Actions is still blocked by the account billing restriction; the local checks above are separate evidence. Recurring protected backups and full Auth/Storage recovery need an operational policy beyond the verified application restore. Operator alert delivery has not been activated. Slack and provider-backed research remain separate and disabled.

The entries below are historical release records; their earlier account-activation gates are superseded by this entry.

---

# Hosted MCP implementation before activation: 14 September 2026

The source adds the Cloudflare Streamable HTTP MCP endpoint, stable-ID atomic edits, revision and retry protection, shared previews, scoped account consent, repository-only GitHub App contribution flow, and a manifest-driven preset bundle. The public browsing UI defaults to Most viewed, pins the starter, and supports server search, pagination and sorting. Personal diagrams keep their recent-edit order.

Staging and production serve the verified build. Account services are not activated: MCP returns 503, view counts display as unavailable, and public browsing falls back to deterministic title/ID ordering. No historical counts were invented. No credentials were supplied to Netlify.

## Verified

- 95 automated tests passed, including actual PGlite RLS isolation, scoped OAuth policy enforcement and revocation, atomic edits, revisions, idempotency, analytics deduplication, privacy, moderation, and ranking before pagination. Type checking and the production build passed.
- GitHub App contribution tests verify exact JSON/manifest changes, restricted paths, unchanged main, and recovery from duplicate or uncertain submissions against a mocked GitHub API. MCP initialization and tools/list use the actual SDK with mocked authentication.
- Final staging passed 12 public-catalog browser checks and all 22 direct-canvas checks, including keyboard access, recovery and rapid dragging without old-position frames. The updated research browser runner also passed all 37 checks against the local production build.
- The shared browser renderer produced identical SVG and PNG output to the editor pipeline for Apex, Rainbow Six Siege, Dice Throne Digital and the anonymized routing fixture, with no routing errors. These local-browser parity tests do not establish live Cloudflare rendering-service access.
- The 100-card/300-edge browser Worker fixture completed in 729 ms with no routing issues. A local database dump/restore test preserved data and RLS; live project backup restoration remains pending.
- Public readback confirmed `main-slMr4qmE.js`, healthy production/configuration responses, the six-game catalog, disabled MCP and unavailable analytics.

Staging Worker: `53bf54cd-2ea4-4bd1-8a59-434b6a265784`. Production Worker: `b594a5f9-29ca-451c-be6d-134aab72f84f`.

## Activation gates

Supabase sign-in is waiting at GitHub's provider consent screen in Aside. Separate staging/production projects, live migrations, the OAuth token hook, storage and Worker secrets still need activation. A repository-scoped GitHub App must be installed and configured. Codex has the direct production MCP URL registered but disabled until these checks pass.

Real two-account OAuth connection/revocation, authenticated read/edit/preview/save through Codex, daily production counters, real preset pull requests, operational alert delivery and live backup restoration are not yet verified. GitHub Actions remains blocked by the account billing restriction; local checks are reported separately above. Slack and provider-backed research remain separate.

---

# Open-source website and visibility update: 14 September 2026

The public GitHub source now includes the website, JSON presets, locked dependencies, credential-free CI and contributor/self-hosting documentation. A header link opens the source repository. The FigJam documentation remains under `docs/FIGJAM.md`.

New diagrams default to public intent. The lock selects private storage and gallery exclusion. Guest diagrams remain browser-local and say so. Existing v3 files without visibility retain the previous explicit snapshot publishing behavior. Privacy changes do not enter canvas undo history.

`202609140001_diagram_visibility.sql` synchronizes gallery snapshots within the owner's optimistic save transaction. Locking removes public listing; stale saves and legacy snapshot writes cannot reverse it. Moderator removal survives later saves. Empty new diagrams are not listed. Shared links retain their separate explicit revocation controls. This migration is included and tested with PGlite; the live service still has no Supabase project configured, so account publication is not yet active.

Validation: 74 automated tests passed; production build passed; staging passed seven new visibility/source-link checks and all 22 direct-canvas checks. Staged source was scanned for credential patterns and deployment state; no matches were found. No service credentials were added to GitHub or Netlify.

Staging Worker: `5d50d918-0f55-4ab1-bd73-38f90301d15c`; app: `index-DAve0DQs.js`. Production Worker: `910cf429-1c43-4264-8b53-6e0cec4d9423`. Public readback confirmed `index-DAve0DQs.js`, the GitHub source link, the existing diagram and its private default, and a healthy Worker. A clean checkout installed locked dependencies, passed 73 tests (the workspace has one additional ignored local example), built identical asset hashes and passed the credential-free Wrangler dry run.

---

# Researched preset release: 14 September 2026

Deployed to https://flow.gameeconomistconsulting.com after staging verification. Production Worker version: `31e29cb0-29c3-4a09-8b00-e56af60156f7`. Public readback confirmed `index-BKzMMS0N.js`, the exact seven-entry catalog, source links and successful health/configuration responses. The existing open Wardogs diagram was retained across reload.

## Delivered

The public library and bundled Community seeds now contain exactly the starter and six games: Gossip Harbor, Royal Match, MONOPOLY GO!, World of Warcraft, Call of Duty: Warzone and Apex Legends. All previous public game presets were removed from the catalog; root examples, private fixtures and saved documents remain intact.

Each game has a description, platform category, research date and Sources view. Optional v3 research metadata records linked evidence, original card/pipe mappings, scope, interpretations and limitations, and survives copying, JSON and recovery. Sources explicitly distinguish original evidence from user edits. This release uses cited desk research, not live playtesting. Historical and secondary evidence is identified in each diagram.

## Verification

- 66 automated tests passed in seven files, including complete evidence mappings, optional-metadata compatibility, JSON preservation, unsafe-link rejection, export exclusion and collision-free geometry for all six new presets. Production build passed.
- Final staging passed 37 researched-preset browser checks and all 22 existing direct-canvas checks. Coverage includes platform search, exact public/community catalogs, source dialogs, private copying, metadata recovery, keyboard and pointer editing, menus, drawer drops, atomic creation/deletion/undo and no old-position frame after rapid dragging.
- All six editor views and their full PNG previews were visually compared on staging. No routing issues or clipping were observed. PNG dimensions: Gossip Harbor 4808 × 3172; Royal Match 5160 × 3712; MONOPOLY GO! 5248 × 4380; World of Warcraft 5296 × 3892; Warzone 5256 × 3840; Apex 5376 × 4132.
- The actual staging layout Worker round trip for the 100-card/300-edge fixture was 619.1 ms, with zero routing issues. This excludes import UI and rendering time.
- Staging Worker: `1cd54592-ea84-4797-8c5c-5b8c2e07f6fb`. Verified app: `index-BKzMMS0N.js`; styles: `index-Cahy7ObZ.css`; layout Worker: `layout.worker-MnzORUVw.js`.

Accounts and integrations remain separate and unconfigured. No provider job or Slack message was sent. The deployment and activation notes below describe the prior editor release and its remaining integration gates.

---

# Direct canvas editing release: 13 September 2026

Deployed and verified at https://flow.gameeconomistconsulting.com. Production serves the same static build verified on staging. The public browser loaded `index-D66N4qMb.js`, passed the full direct-editing suite, and returned successful health and configuration responses.

## Delivered in this revision

- Black action headers with white titles, yellow final-good bodies (`#F5C95C`), stronger resource fills, contrasting text and yellow editing controls. Existing custom resource colors survive; Appearance offers the original palette.
- Inline title, resource, note and heading editing. Selection never opens an inspector or resizes the canvas. Small anchored menus supply placement, connection, pipe and group options.
- Right + creates a connected action and focuses its title; left − removes a card and its connections. Each is one undo action. Stage extension preserves terminal final goods. Resource rows have separate removal controls.
- Bottom + supports click menus, press-drag-release, cancellation outside the menu and keyboard equivalents. The Resources overlay drawer supports searchable existing resources, click-to-add and pointer dragging with a highlighted destination.
- Common title-centered input/output anchors, horizontal terminal approaches, distinct orthogonal tracks, shared terminal overlap only for the same endpoint and one arrowhead per target. Feedback and unrelated crossing bridges remain separate.
- Measured drag previews, explicit node dimensions, matching worker-response commits and stale-response rejection eliminate the observed hidden-node and drop snap-back races. Placement transitions respect reduced motion. Failed layouts retain the last valid scene.
- Shared SVG drawing and geometry keep editor content and PNG exports aligned, with no editing controls in exports. The export legend remains an independent preference.

## Verification

- 49 automated tests passed in six files on the final source. The web production build and root plugin type check passed.
- The complete `tests/browser/direct-canvas.js` runner passed all 22 checks on final staging and again on the public production URL. It covers keyboard inline editing, Escape, click and drag menus, keyboard menu navigation, drawer viewport stability and resource dragging, connected creation/autofocus, atomic deletion/undo, measured previews, frame-by-frame absence of the old position after dropping, rapid consecutive drags, visible nodes, PNG generation and reload recovery.
- Geometry regressions cover old v3 settings, common anchors, direct connections, parallel relationships, permitted terminal overlap, forbidden unrelated/intermediate overlap, feedback, long text, group bounds, dense fan-in/fan-out, collision avoidance and selection-export arrowheads.
- Final staging's actual layout Worker round trip for 100 cards and 300 pipes was 723.2 ms, with zero routing issues, below the one-second layout target. A separate import-to-render measurement was 1248.1 ms; that includes import, scheduling and rendering and is not the layout-only measurement.
- Final staging editor and full PNG previews were visually compared for Apex (30 cards/34 pipes, 6480 × 4952 PNG), Rainbow Six Siege (13/20, 3840 × 6064), Dice Throne Digital (21/25, 4568 × 8904), and the anonymized private routing regression (11/15, 4600 × 2520). All had zero routing issues. Private fixture data was not bundled or published.
- Previously implemented isolated PGlite and mocked API tests remain passing for RLS ownership, stale saves, revocation, invalid AI output, encrypted credentials/cancellation and duplicate or uncertain Slack sends. These are not live integration proofs.

## Separate activation still pending

Production `/api/config` reports cloud, Slack and research as false. Real accounts, cloud saves, snapshot links, community publications, provider jobs and Slack sends still require the service activation described in README.md. This interaction release does not activate them.

Real two-account isolation, live publication/revocation, Slack OAuth and an explicitly approved send, provider-backed research, notification delivery and live backup restoration remain pending after service activation. No Slack message or provider request was sent. A real mobile-device acceptance pass remains open.

## Deployment identifiers

- Production Worker version: `6fda5c65-2263-4fe3-88c7-6ae2bb6685b6`
- Staging Worker version: `afc62e05-b14b-412c-a3ee-cadd622a16c9`
- Public app asset read back: `index-D66N4qMb.js`
- Styles: `index-DX4B_vK0.css`; layout worker: `layout.worker-BSPAlNvB.js`
- Existing Netlify gateway deployment unchanged: `6aa6d8af3e51c8f90e6a69fa`

The original plugin source and existing uncommitted task notes were preserved. The main company website and gateway configuration were not redeployed.
