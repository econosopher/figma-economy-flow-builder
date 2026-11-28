# Economy Flow MCP

The hosted server uses the same document validator, layout and save transaction as the web editor. Its source is included under the repository's MIT license. Connect directly to Cloudflare; Netlify does not receive server credentials.

| Environment | Server URL |
| --- | --- |
| Staging | `https://economy-flow-staging.twig-transcripts-mcp.workers.dev/mcp` |
| Production | `https://economy-flow.twig-transcripts-mcp.workers.dev/mcp` |

Both hosted environments have separate active Supabase accounts and OAuth configuration. See `DELIVERY.md` for live verification and operational limits. Self-hosted endpoints return 503 until configured.

## Connect

Add the URL as a Streamable HTTP MCP server in your client. Complete Economy Flow sign-in and consent. Reading diagrams is required; editing (create, edit and delete) is selected by default, and GitHub submissions are an optional separate permission. Revoke a connection at `/connections`. Revocation takes effect at the API and database even while an OAuth token remains unexpired.

For Codex, add this to its MCP configuration, then run `codex mcp login economy-flow`. See [OpenAI's MCP configuration documentation](https://learn.chatgpt.com/docs/extend/mcp?surface=cli).

```toml
[mcp_servers.economy-flow]
url = "https://economy-flow.twig-transcripts-mcp.workers.dev/mcp"
enabled = true
tool_timeout_sec = 120
```

For a client that accepts MCP JSON configuration:

```json
{
  "mcpServers": {
    "economy-flow": {
      "url": "https://economy-flow.twig-transcripts-mcp.workers.dev/mcp"
    }
  }
}
```

Use the client's OAuth flow. Do not paste a Supabase service key, GitHub token, or provider key into MCP configuration. The resource metadata lives at `/.well-known/oauth-protected-resource`.

## Tools

| Tool | Input and result |
| --- | --- |
| `browse_diagrams` | `search`, `source` (`all`, `preset`, `community`), `sort` (`most_viewed`, `newest`, `name`), `offset`, `limit`. Returns ranked metadata and view availability. |
| `list_my_diagrams` | `offset`. Returns your documents and revisions, recently edited first. |
| `read_diagram` | `reference`: an account document ID, `preset:<id>`, or `publication:<id>`. Returns editable JSON and revision. |
| `read_repository_presets` | Optional `id`. Reads the manifest or a preset at GitHub's current main commit and returns its commit SHA. |
| `validate_diagram` | `document`: v2/v3 JSON. Returns migrated JSON, migration notices, approximate routing checks and GEC standard warnings (`standardIssues`). No save. |
| `preview_changes` | `documentId`, `expectedRevision`, and either `edits` or `replacement`. Returns a draft and diff. No save. |
| `create_diagram` | `operationId`, optional `document` or `copyFrom`, optional `name` and `visibility`. Returns saved JSON, revision, visibility, editor URL and `standardIssues`. |
| `edit_diagram` | `operationId` and `change` containing the same fields as `preview_changes`. Saves the batch atomically. |
| `delete_diagram` | `documentId` and `expectedRevision`. Permanently deletes your diagram at that revision, with its Community listing, view count and share links. Returns `{ deleted, id }`; 409 if the diagram changed since it was read. There is no undo. |
| `render_diagram` | v3 `document`. Returns SVG, a 2× PNG, routing issues, `standardIssues` and private download URLs. Previews expire after one hour. |
| `preview_preset_submission` | `operationId`, `document`, `file`, `title`, `attribution`. Returns the exact public files and diff. |
| `submit_preset` | The preview's `operationId`. Opens a public pull request and returns its URL. Never merges. |

## The GEC standard

Every diagram is checked against the GEC economy-flow rules in [`docs/ECONOMY_FLOW_RULES.md`](../docs/ECONOMY_FLOW_RULES.md) (version `2026.11.16`, GEC-001 to GEC-016). The server exposes the standard two ways:

| Primitive | Name | Content |
| --- | --- | --- |
| Prompt | `economy_flow_standard` | The working standard in the author's words: the resource ledger to research first (origin, holder, spend points, rules, effect for every resource), card semantics, chains, layout and the pre-save checks. Read it before `create_diagram` or `edit_diagram`. |
| Resource | `economy-flow://rules` | The rule contract as Markdown, one section per rule ID. |

Pipes take an optional `resource` (up to 160 characters) naming what they carry. When it is empty the renderer infers it from a row name shared by both cards, or else from the one row on either card that the pipe's label names; either way the pipe is coloured and tagged by it unless `settings.showResources` is `false`. Set it when no single row name matches at both ends.

Cards take an optional `layer`: `live` (the default; leave the field out), `design` for something designed but not built, or `proposal`. The renderer draws it as a pattern on the whole title bar (plain, hatched, hatched the other way) in the editor, the SVG and the PNG, and adds a three-swatch box key to the legend only when some card is not `live`. Set it with a card `put`, for example `{ "op": "put", "entity": "cards", "value": { "id": "season_pass", "layer": "proposal" } }`; put `"layer": "live"` to clear it. A layer is never a group, a tag or a colour (GEC-016).

Layout is automatic. When two root cards (`Spend Money`, `Spend Time`) sit in the same stage and group, the second is placed level with a card it feeds in the next stage instead of directly under the first. Action cards side by side in a group row are drawn at the height of the tallest one, and a root card is its title bar alone.

`validate_diagram`, `preview_changes`, `edit_diagram`, `create_diagram` and `render_diagram` return `standardIssues`: an array of `{ rule, severity, message, cardId?, edgeId?, resource? }`. Every entry is a warning that names the card, pipe or resource; warnings never block a save. `routingIssues` stay separate and must be resolved before export. Hard errors (a `final_good` outside the last stage, a non-feedback pipe to the same or an earlier stage, a pipe to a missing card) are thrown by the document validator and fail the call.

| Rule | Warning |
| --- | --- |
| GEC-004 | An orange value row named like a currency or inventory, or whose resource is a green or red row on another card. |
| GEC-007 | A card with no directed path from a root. |
| GEC-011 | A root (`initial_sink_node`) card with any resource row, such as `- Player time`. |
| GEC-012 | A resource produced on some card but never spent, or spent but never produced. Suppressed when `research.limitations` names the resource. |
| GEC-013 | A card title that wraps to a second line at the document's spacing (about 22 characters at comfortable spacing). |
| GEC-014 | A `feedback: true` pipe without a label; more than two feedback pipes in a diagram; two or more feedback pipes entering one card. |
| GEC-015 | A group row whose tallest card is more than about two resource rows taller than its shortest. |

Resource names are the words before a colon, dash or bracket, lower-cased; a shorter name matches a longer one when it is a word-prefix of it, so `Weapon Parts kept` and `Weapon Parts: buy a mod` are one resource. The ledger facts that are prose (who holds a resource, its exact rules, the effect of a spend, the evidence grade) are not checked; they belong in card notes and in `research.sources` and `research.limitations`.

Operation IDs are UUIDs generated by the caller. Reuse the same ID and exact input after an uncertain response. A changed request requires a new ID. Saved edit receipts survive retries, including after later edits. Revision conflicts return 409: read the current document and review a new edit; do not silently overwrite it.

Example edit after reading the document and reviewing `preview_changes`:

```json
{
  "operationId": "c177f02e-b53c-47ec-af89-c68ef1d3de90",
  "change": {
    "documentId": "my-economy",
    "expectedRevision": 4,
    "edits": [
      { "op": "put", "entity": "cards", "value": { "id": "play", "label": "Complete a mission", "sources": ["Coins", "Equipment"] } },
      { "op": "remove", "entity": "cards", "id": "old-action" }
    ]
  }
}
```

`put` creates or updates an item by stable ID in `cards`, `edges`, `stages` or `groups`. Resource arrays and notes are card fields. `remove` deletes an item; card deletion includes connected edges. Stage/group deletion requires moving or deleting its cards in the same batch. Stage array order determines left-to-right placement; use a full replacement to reorder stages/groups. `rename`, `settings` and `visibility` operations change those document fields. Replacement preserves document ID and saved visibility; use a visibility edit explicitly to change privacy.

New account diagrams default to public. Private source documents remain private when copied unless the caller explicitly chooses public. Unsaved previews do not publish. A public GitHub contribution requires a public document copy and a separate submission call. A website lock cannot retract JSON already submitted to GitHub.

The renderer loads only its fixed application page and bundled assets, measures Inter text, and uses the editor's SVG/PNG exporter. It cannot navigate to user-supplied URLs. Download URLs require the owner's bearer token and, for OAuth tokens, the originating client and current read permission. Expired artifacts are inaccessible immediately and removed by hourly cleanup. Save failures, routing issues and private preview contents are never turned into public gallery items automatically.

## Activate each environment

1. Create dedicated staging and production Supabase projects. Apply every migration in filename order. Configure `SUPABASE_URL` and `SUPABASE_ANON_KEY`; install `SUPABASE_SERVICE_ROLE_KEY` as a Worker secret. Keep service credentials out of Vite and Netlify.
2. Enable email sign-in with a production SMTP sender. Include both a sign-in link and the OTP token in the email template. Configure the Auth site URL and callbacks to the direct Worker origin, including `/oauth/consent`. Verify an actual email sign-in and two separate accounts.
3. Enable Supabase's OAuth 2.1 server and dynamic client registration. Set the authorization path to `/oauth/consent`. Use asymmetric signing keys and PKCE. The consent UI is included in this application.
4. Insert the environment's canonical MCP URL into `public.mcp_configuration(singleton,resource_url)`. Enable the Postgres Custom Access Token Hook `public.mcp_access_token_hook`. It adds the MCP resource audience only for approved client grants, while retaining Supabase's `authenticated` audience for RLS requests. Verify this audience in an actual issued access token without logging the token.
5. Install a random `VIEW_HASH_KEY` Worker secret in each environment. This HMAC key anonymizes the browser visitor ID before daily deduplication. Counts start at zero; no historical views are inferred.
6. Create the repository GitHub App using `ops/github-app-manifest.json` as the permission specification. Install it only on `econosopher/figma-economy-flow-builder`. Set `GITHUB_APP_ID` and `GITHUB_INSTALLATION_ID`; store `GITHUB_APP_PRIVATE_KEY` as a PKCS#8 PEM Worker secret. Convert GitHub's downloaded RSA key with `openssl pkcs8 -topk8 -nocrypt` through protected stdin/stdout if necessary. Keep the key in your credential manager, never source control. Use a separate test installation/repository fixture for integration tests; production paths are deliberately fixed in source.
7. Provision the configured Browser Run binding. Test rendering, authenticated downloads and expiry. The binding intercepts renderer requests and serves application assets internally; it does not browse external sites.
8. Set `MCP_ENABLED` to `true` only after OAuth discovery, consent, revocation, audience checks and account isolation pass. Verify read, preview, create and edit from an actual MCP client. Test a specifically approved public preset contribution with the GitHub App.

The app reads live grants on every MCP request and relevant operation. Restrictive RLS applies to OAuth tokens, including direct database API calls. OAuth identity scopes do not replace these grants. No general filesystem, shell, arbitrary GitHub path, main-branch write or merge tool is exposed.

## Browse counts and operations

`GET /api/catalog` accepts the same catalog arguments as `browse_diagrams`. It ranks the complete matching preset/community dataset before pagination. `POST /api/catalog/views` accepts `{itemId,visitorId}` after a diagram is opened in the visible browser. `itemId` is `preset:<id>` or `publication:<uuid>`; `visitorId` is a browser-generated UUID. The Worker hashes it with the UTC day and uses an atomic database deduplication transaction. Identifiable owner opens, MCP requests, thumbnails, list fetches, private items and moderated publications are excluded. Copies have independent IDs; edits retain counts.

Rate limiting bounds automated traffic but is not proof of a unique human. View counts mean deduplicated browser opens, not unique people. Raw IP addresses are used only as ephemeral rate-limit keys, not retained in analytics tables. Daily event rows are cleaned after two days; aggregate counts remain. If the backend fails, bundled browsing remains available with counts marked unavailable and alphabetic ordering.

Monitor `mcp_tool_failed`, `mcp_render_failed`, `catalog_unavailable` and existing `api_error` events, plus `ops/monitor.sql`. Enable and restore a real Supabase backup into an isolated target before account release, then run `ops/restore-check.sql`, compare document hashes and test two-account isolation. Database backups exclude Storage bytes: preserve persistent objects separately; MCP previews are disposable. Keep integrations disabled in the restore target.

Run `npm test`, `npm run build` and `npx wrangler deploy --dry-run --env staging`. `tests/standard.test.ts` checks the contract Markdown against `src/core/rules.ts` and every standard warning against the reviewed Horde Siege fixture. Browser runners include `tests/browser/public-catalog.js` and the development-only `tests/browser/render-parity.html`. These tests do not require production credentials or submit real GitHub pull requests.
