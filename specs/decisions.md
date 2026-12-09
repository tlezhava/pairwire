# Decisions

Newest last. Format: context, decision, consequences. Spike findings use the same format
with "Evidence". Status values: proposed, accepted, superseded by ADR-n.

## ADR-001 Spec-driven development

Status: accepted (2026-10-15)

The protocol and the safety rules must be exact before any code exists, and the project
will be built mostly by coding agents. Specs in `specs/` are the source of truth; code
follows them; changes go through the specs first (CLAUDE.md rules).

## ADR-002 Name: pairwire

Status: accepted (2026-10-15)

`pairwire` was free on npm on 2026-10-15. Plugin name `pairwire`, npm package `pairwire`,
marketplace `pairwire`. Slash commands appear as `/pairwire:<command>`.

## ADR-003 TypeScript monorepo, npm workspaces

Status: accepted

One language across relay (Workers), client (Node) and protocol library; the MCP SDK and
Cloudflare tooling are TypeScript-first. npm workspaces avoid extra tooling.

## ADR-004 Relay: Cloudflare Durable Objects (hosted) + Node (self-host)

Status: accepted

One Durable Object per room fits "two WebSockets in a room" exactly, with hibernation
keeping idle rooms nearly free. The Node relay shares the room state machine and serves
self-hosters who don't use Cloudflare, and our local tests. Users can always point the
client at their own relay; share strings carry the relay host.

## ADR-005 Crypto: PSK-authenticated ephemeral X25519, XChaCha20-Poly1305, noble libraries

Status: accepted — external review required before 1.0

A pure pre-shared-key design would let anyone who later finds the share string (chat logs,
agent transcripts) decrypt recorded traffic. Ephemeral X25519 mixed with the PSK prevents
that at the cost of a small, symmetric handshake. XChaCha20 allows random nonces safely.
`@noble/*` libraries are audited, dependency-free and run in Workers.

## ADR-006 Outbound approval through the harness's own tool prompt

Status: accepted

Building our own approval UI per harness is expensive. Every harness already prompts
before an MCP tool runs, showing its input. The plugin simply never pre-approves `send`.

## ADR-007 One room per project directory

Status: superseded by ADR-036 (2026-11-12); accepted 2026-10-15, after S2

Hooks and the MCP server are separate processes; tying a room to the project directory
gives both a shared key (`project_hash`). Cost: two sessions in the same directory can't
both hold rooms (the second runs passive). S2 showed Claude Code gives the MCP server
`CLAUDE_CODE_SESSION_ID`, equal to its hooks' `session_id`, so hooks tell the owning
session apart by session id rather than by walking the process tree.

## ADR-008 State in `~/.pairwire`, not the harness plugin data dir

Status: accepted

Every harness (Claude Code, Codex, others) shares one layout and one set of tools
(`doctor`, `purge`). `PAIRWIRE_HOME` overrides it for tests.

## ADR-009 Delivery tiers D1/D2/D3

Status: accepted (2026-10-16, after S3) — D3 is a `Stop`-hook `asyncRewake` waiter

Pull (tool + footer) works everywhere; hooks give mid-turn and end-of-turn delivery in
Claude Code; idle wake depends on harness features still being verified. Channels is in
research preview and needs a development flag for third-party plugins, so it can't be
the default.

## ADR-010 Node >= 20 required for the client in v1

Status: accepted, revisit in M7

The plugin runs a bundled `pairwire.mjs` with `node`. Claude Code's native installer
doesn't guarantee Node is present, so `doctor`, the README and a clear error cover it
(REQ-INST-4). A single binary would remove the requirement but adds per-platform builds.

## ADR-011 License

Status: accepted (2026-10-15)

MIT. The human accepted the suggested default during the spec review (ADR-014). The
`LICENSE` file is added with the M1-1 scaffold.

## ADR-012 Reliable, ordered delivery with resend-until-acked

Status: accepted (2026-10-15, after spec review)

Review found several ways messages could be lost silently: a HELLO dropped while the peer
was offline, frames dropped by relay limits, half-open sockets. Senders now keep every
envelope until a cumulative ack covers it and resend under the newest session; receivers
accept strictly in order and re-ack duplicates (`02-protocol.md` §6). HELLOs are bound to
a relay-issued epoch so a stale HELLO can't pair with a new socket.

## ADR-013 Ended rooms are tombstoned

Status: accepted (2026-10-15, after spec review)

Freeing a slot on `leave` would have unsealed the room for anyone holding the share
string. `leave` now ends the room for both members; the relay keeps a tombstone until max
age and tells a returning member the room ended.

## ADR-014 Spec review fixes before M0

Status: accepted (2026-10-15)

The first full read of the spec kit found contradictions and gaps. Each one would have
made two implementers build different things, or opened a safety hole. The human
approved the fixes and the defaults for the open questions. What changed:

- **Envelope size** (`02` §6): the serialized envelope (28 KiB) is the binding limit,
  because JSON escaping can inflate a 24 KiB body several times over.
- **Rate limits** (`02` §6.2, `03`): clients pace at 8 binary frames per 10 s, safely
  below the relay's 60/min. The relay counts binary frames only, since pings never reach
  the Durable Object.
- **Unknown tokens and stale rooms** (`02` §5, `03`, `04` §3): an unknown token always
  gets 4002, even if a slot is free. `joined` carries `expires_at`, and clients delete
  the room at that time, so a stale client can't re-create a deleted room.
- **Local notices** (`04` §5): peer joined, peer left, peer changed and wrong key are
  rendered as `<pairwire_notice>` and delivered by every tier. Acks never trigger
  delivery.
- **Sanitizer** (`04` §5): strips all Cf characters except ZWJ, plus the Unicode tag
  block (invisible "ASCII smuggling").
- **Hooks** (`04` §6, §9): every hook runs through a POSIX wrapper, `hooks/run.sh`.
  If no room is active it exits without starting Node, and a missing Node no longer
  breaks the harness.
- **Bypass-mode warning**: shown once per session (`session_id`), not once per room,
  matching REQ-SAFE-5.
- **HELLOs** (`02` §4.1): one per epoch. The old "replace" rule could leave the two
  sides with different keys.
- **Tombstones** (`02` §5, `03`): no per-slot pending notice. Any join to an ended room
  gets `peer_left` (if left) then 4003. Tokens and buffers are discarded when the room
  ends.
- **`leave` message**: secret-scanned and validated like `send` (INV-5).
- **Traceability** (`07`): missing ids are warnings until M4-6, errors after.
- **Plugin bundle** (`04` §9): `dist/pairwire.mjs` stays current on `main`, because the
  marketplace installs from the default branch.
- **Idle expiry**: raised from 24 h to 72 h so a pair survives a weekend (REQ-ROOM-7,
  `03`).
- **Policy**: dev dependencies and spike code need no approval; runtime dependencies
  still do. Relays log through their own thin logger built on core `redact()`. Owner is
  `tlezhava`, author "Tazo Lezhava". License is MIT (ADR-011).

Still open: the hosted relay host (`workers.dev` vs. own domain), decided before M4-8;
repo visibility, decided before M4-7.

## ADR-015 Toolchain pins (M1-1)

Status: accepted (2026-10-15)

- **TypeScript ~5.9.3.** The latest release is 7.x (the native port), but
  `01-architecture.md` specifies 5.x, and `typescript-eslint` 8 supports only `<6.1`.
  Revisit together with `typescript-eslint`.
- **vitest ^4.1.** `@cloudflare/vitest-pool-workers` (needed in M2-3) required vitest
  4.1, so we don't take vitest 5.
- **vite ^7.3, pinned explicitly.** Vite 8 declares an optional `@vitejs/devtools` peer,
  which resolves to `vitest@*` (5.x) and collides with vitest 4.1.
- **npm 11 for dependency changes.** npm 10.9.3, which ships with Node 20 and 22, crashes
  while resolving vitest's optional peers (`Cannot read properties of null (reading
  'edgesOut')` in `#loadPeerSet`). npm 11.21 resolves the same tree. The lockfile was
  generated with npm 11 and normalized by npm 10, which drops npm 11's `libc` metadata.
  `npm ci` and `npm install` against it work with npm 10, so CI uses the bundled npm.
- **Workspace sources.** Packages export their TypeScript sources under the `source`
  condition. Typecheck (`customConditions`) and vitest resolve those, so tests never
  need a prior build. `dist/` is used only by builds.
- **Core isomorphism, enforced twice.** `packages/core/tsconfig.json` checks `src` with
  `lib: ES2022` and `types: []` (no Node, no DOM), and ESLint forbids Node built-in
  imports and the `process`/`Buffer` globals there.
- **Workers testing (M2-3).** `@cloudflare/vitest-pool-workers` is deprecated and renamed
  `@cloudflare/vitest-plugin`; we use the plugin. Pinned to `1.4.0` with `wrangler 4.149.0`
  (the version it depends on): the oldest release whose miniflare ships `sharp` 0.35.5,
  which fixes a high-severity CVE (GHSA-wq5f-xc86-pv6w) in earlier versions. Tests can fake
  `Date` inside the isolate, so the Durable Object's alarm paths (idle expiry, max age) are
  tested for real; the conformance suite's fake-clock cases run against the in-memory host
  and relay-node only.

## ADR-016 Secret scanner must be linear-time (M1-8 finding)

Status: accepted (2026-10-15)

The first version of the `key|secret|token|password = value` rule was a single regex with
unbounded, overlapping name quantifiers. It took **212 seconds** to scan 24 KiB of
`token-x` repeated. `send` runs the scanner on agent-written bodies, and `redact()` runs it
on log lines that can contain peer text, so that is a denial-of-service vector. The rule is
now a hand-written scan around each `:` or `=` (name up to 64 characters back, value up to
256 forward), and the other rules have bounded or unambiguous quantifiers. A test suite
times every rule on adversarial 24 KiB inputs (budget 250 ms each). Any future scanner rule
must come with such a case.

## ADR-017 Auto mode counts as "no approval" for REQ-SAFE-5

Status: accepted (2026-10-15, human decision after S6)

S6 showed that in auto mode, the human's own default, Claude Code runs `send` with no
approval prompt, and approval prompts offer "switch to auto mode". INV-4 (the plugin never
pre-approves `send`) still holds, but the human-approves-by-default promise then only holds
in default mode. Decision: warn and keep sending. REQ-SAFE-5 now covers `auto` as well as
`bypassPermissions`; the README says that auto mode and "don't ask again" skip approval.
Rejected: refusing to send in auto mode until the human opts in (stronger, but an extra
step per room); documentation only (too weak). The warning channel is decided by spike S1b,
because S1 found `systemMessage` from `UserPromptSubmit` reaches no one.

## ADR-018 Room state records its relay; bindings are locked (M3-1)

Status: accepted (2026-10-16)

Writing the state layer showed two gaps in `04` §3. `state.json` didn't record which relay
the room uses, yet a restarted session must reconnect without the share string
(REQ-ROOM-6), and the secret file holds only the 32 secret bytes. It now has `relay`. And
binding updates had no lock: two MCP servers starting together in one project could both
see a dead owner and both take over. Binding updates now take the same `mkdir` lock as
`state.json`.

## ADR-019 Connection-manager details (M3-3)

Status: accepted (2026-10-16)

Implementing the connection manager needed four details `04` §3 left open: the room's own
HELLO `instance` must be stored (`02` §4.2 says it is stable for the life of the room), the
line formats of `inbox.jsonl` and `outbox.jsonl`, and when `peer_joined` fires once
reconnects start. Inbox appends are idempotent by id because the inbox append and the
`peer_max_seq` update are two files and can't be one atomic write; the outbox keeps the
last 5 delivered entries so the `inbox` tool can report delivery status without reading
the transcript. `peer_joined` fires only for the room's first handshake so routine
reconnects don't flood the agent with notices.

## ADR-020 /pairwire:log goes through the renderer (M3-6)

Status: accepted (2026-10-16)

`/pairwire:log` runs `pairwire ctl log` through `!`, whose output becomes part of the prompt.
The transcript holds the peer's message bodies, so printing it raw would be a delivery path
that bypasses INV-3. The excerpt is therefore rendered by core's `renderTranscript()`:
sanitized, wrapped in `<pairwire_transcript>` and preceded by a preamble labeling peer messages
as external input. This tightens `04` §8; INV-3's text is unchanged. The ctl socket protocol
is defined at the same time (one JSON request and reply per connection).

## ADR-021 Release packaging: self-contained npm bundle, one version, tag-triggered workflow (M4-8)

Status: accepted (2026-10-16; one shared version approved by the human)

Preparing M4-8 needed three decisions the specs left open.

- **The npm package is the plugin bundle, not the workspace package.** `packages/client`
  depends on `@pairwire/core`, which is private and never published, so publishing the
  workspace package would install a broken dependency. `npm run pack:npm` instead assembles
  `build/npm/` (gitignored) from the committed plugin bundle: `dist/` with its chunks,
  `hooks/run.sh` and `skills/pairwire/SKILL.md`, plus a generated `package.json` with **no
  dependencies**, the README and the LICENSE. It keeps the plugin's layout because
  `install --codex` and `--print-config` look for `hooks/run.sh` and `skills/` next to
  `dist/` (`04` §10). The package carries no `.claude-plugin/`, so `doctor` doesn't check
  plugin hook wiring there. `packages/client` stays `private` so it can't be published by
  mistake.
- **One version for everything that ships.** `01` said the npm package, plugin and relay
  follow semver independently; with one repository, one tag and one release workflow that
  only invited drift (the plugin said 0.1.0 while the client said 0.0.0). A release tag
  `vX.Y.Z` now sets the version of the npm package, the plugin and both relays.
  `@pairwire/core` is private, bundled into everything and stays at 0.0.0. The wire protocol
  keeps its own version (`pw1_`, `/v1/`).
- **Tags trigger releases; nothing is published from a laptop.** `npm run release --
  <version>` bumps the version everywhere, rebuilds the plugin bundle, runs the checks,
  commits `chore: release vX.Y.Z` and creates an annotated tag locally. It never pushes.
  Pushing the tag runs `.github/workflows/release.yml`: the CI workflow in full, a check
  that every version location equals the tag, then `npm publish --provenance` (with an
  `NPM_TOKEN` repository secret: an npm granular access token with read-write access to the
  `pairwire` package and "bypass 2FA" enabled, since npm no longer issues classic or
  automation tokens; it expires within at most 90 days), the relay-node image for
  linux/amd64 and linux/arm64 to `ghcr.io/tlezhava/pairwire-relay` (tags: the version and
  `latest`), and a GitHub release.
  A tag with a prerelease suffix (`v0.2.0-rc.1`) publishes under the npm dist-tag `next`,
  doesn't move the image's `latest` and makes a GitHub prerelease.

Follow-up (done after 0.1.0): `release.yml` publishes through trusted publishing, with no
token. Background: trusted publishing (OIDC) can only be configured for a package that already
exists on the registry, so the first publish used `NPM_TOKEN`. npm also created a
`0.0.0-stage` placeholder version for that first, staged publish. After it, configure
`.github/workflows/release.yml` as the package's trusted publisher, drop
`NODE_AUTH_TOKEN`/`NPM_TOKEN` from the workflow (the job already has `id-token: write`),
delete the repository secret and revoke the token. That removes the long-lived credential and
the 90-day renewal.

## ADR-022 relay-node SQLite persistence uses node:sqlite and core's RoomState codec (M7)

Status: accepted (2026-10-16; the Docker base image move to Node 24 approved by the human)

`PAIRWIRE_RELAY_STATE=sqlite:<path>` was reserved in `03` but undefined. Decisions:

- **Driver: Node's built-in `node:sqlite`**, so no runtime dependency is added. Checked on
  the official images: Node 20.20 has no such module (`ERR_UNKNOWN_BUILTIN_MODULE`), Node
  22.12 still needs `--experimental-sqlite`, Node 22.13+ has it unflagged but prints an
  `ExperimentalWarning` on first use (seen on 22.20), Node 24.22 has it with no warning.
  The relay keeps Node >= 20 for in-memory state and fails at startup, never silently
  falling back to memory, when SQLite is asked for and missing. The Docker image moves to
  `node:24-alpine` so the documented `sqlite:/data/relay.db` works there.
  `@types/node` stays at 20, so the relay declares the few `node:sqlite` types it uses
  instead of letting Node 22 APIs type-check everywhere.
- **Format: the `RoomState` the state machine already persists.** The Durable Object
  stores that value under one key with structured clone; the Node relay stores the same
  value, one row per room, through a new `encodeRoomState`/`decodeRoomState` pair in
  `relay-room.ts` (JSON with base64url frame bytes, validated with zod on the way in).
  Rejected: a relational schema (a second data model to keep in step with `RelayRoom`),
  and `v8.serialize` (Node encodes typed arrays as its own host objects, so it is neither
  the Workers encoding nor readable, and it can't be validated before it is rebuilt).
- **Restart semantics:** a slot saved as connected is treated as disconnected at startup
  time, and each loaded room gets one `alarm()` call to apply what fell due during the
  downtime and to re-arm its timer. Rewriting every room at shutdown was rejected: a crash
  skips it anyway, so the startup rule has to exist and then covers both.
- **Durability: `synchronous = FULL`.** Rows change only on joins, leaves, buffered
  frames and expiry, so the extra fsync per write is cheap, and a returned write then
  survives power loss, not just a process crash (`NORMAL` in WAL mode can lose the last
  commits on power loss).
- **A failed write does not stop the room.** The relay logs `state_write_failed` and
  sends the output anyway, serving from memory; that state may not survive a restart.
  Rejected: refusing the join or closing the room on a failed write, which turns a
  disk problem into an outage for rooms that would otherwise work until the next
  restart. The guarantee in `03` is therefore "written before the frames are sent, when
  the write succeeds".
- **CI runs the `check` job on Node 20, 22 and 24**, so the real-SQLite tests also run on
  the Node major the Docker image uses (they skip on Node 20).

## ADR-023 Inbound hold mode: messages wait for /pairwire:accept (M5)

Status: accepted (2026-10-16)

Some users want to read what the peer sent before their agent does. M5 adds hold mode
(`hold` in `config.json`, `PAIRWIRE_HOLD`, default off; REQ-SAFE-6; `04` §5, Hold mode).

Decisions:

- **Held is derived, not stored per message.** A peer message is held when hold mode is
  on, it is unread and the human hasn't released it. `delivered.json` gains `released` and
  `dropped` id lists, so the filter, the release and the "mark delivered" step all happen
  under the one `delivered.json` lock that already keeps hooks, the waiter and `inbox` from
  showing an item twice. No new file, and old files stay valid.
- **Every reader re-reads `hold`, and a broken config holds.** The MCP server used to load
  the config once; a server that cached "hold off" while the hooks saw "hold on" would leak
  through the `inbox` tool. The Codex install passes `PAIRWIRE_HOLD` through `env_vars`
  for the same reason (Codex clears the MCP server's environment).
- **`/pairwire:accept` releases by showing.** Its `!` output lands in the prompt, so it is a
  delivery path: it renders through `renderForHook()` (INV-3) and marks what it showed
  delivered. What doesn't fit is released and delivered by the normal paths. Run from a
  terminal (Codex has no `!` commands) it releases only, because its output never reaches
  the agent. It is human-only like `say` (`disable-model-invocation`, a heredoc for the
  argument, `allowed-tools` for exactly `ctl accept`), and no MCP tool releases or drops
  held messages, mirroring INV-6's "no tool resets the budget".
- **Drop exists** (`/pairwire:accept drop`), because a human who reads a hostile message in
  the transcript needs a way to keep it from the agent for good. Its output carries no body.
  Accepting or dropping individual messages by id is left for later.
- **One `held` notice per accept cycle.** Without a signal, an idle session in hold mode
  would sit on messages nobody knows about. A local notice (name only, no text) wakes the
  session once; later arrivals while something is held add none, so a peer cannot drive
  repeated wakes.
- **`/pairwire:log` hides held and dropped bodies.** It is model-invocable and prints the
  transcript into the prompt, so it would otherwise bypass hold mode.
- **Hints follow the harness.** Codex has no `/pairwire:` commands, so in Codex the
  notice, footer, `status`, the `/pairwire:log` placeholder and `ctl accept`'s usage name the
  terminal command (`04` §5, Hold mode, "Hints"). `ctl` runs outside the harness and can't
  see `PAIRWIRE_HARNESS`, so the binding records the owning server's harness
  (`owner_harness`, optional so older bindings stay valid).
- **`ctl accept` doesn't trust its own `hold` setting.** It can differ from the MCP server's
  (`PAIRWIRE_HOLD` set only in the server's environment), and refusing because "hold mode is
  off" would strand messages the server holds. It acts on whatever would be held with hold
  on.
- **A corrupt `delivered.json` fails closed.** Before M5 an unreadable ledger meant "the
  agent may see an item twice". With `dropped` in the same file, that reading would hand the
  agent messages the human dropped, so an unreadable (not missing) file now counts every
  peer message in the inbox as delivered and dropped, and is rewritten that way with a
  warning. The cost is that unread messages at that moment are lost to the agent (they stay
  in the transcript).
- **The sender does not learn "held" in v1.** Acks are sent on receipt as before, so the
  sender sees "delivered" (the peer's client has it). Reporting "held" or "released" would
  need a new envelope kind or ack field (`02` §6), and tells the peer about the receiver's
  review policy; the receiving agent can say so itself once released. Revisit if users find
  "delivered" misleading.

Consequences: the agent can still read held messages through files under `~/.pairwire` if
its harness lets it (`05-security.md`, residual risk 7), and an agent that can run
`pairwire ctl accept` can release them (residual risk 2). Proposed SKILL.md wording for the
new command is not yet in `06-agent-guide.md` §2, which needs the human's approval.

## ADR-024 Native Windows: named-pipe control channel, hooks through Git's `sh` (M7)

Status: proposed (2026-10-16); the Windows CI job and a first Windows session confirm it.
The hook wiring on Windows (decision 1) stays open until that session. Built and tested on
macOS only; Windows code paths take the platform as a parameter so
their pure parts are unit-tested everywhere, and a `windows-latest` CI job runs the rest.

Research (docs only; no Windows machine was used):

- Claude Code on native Windows needs no Git for Windows; without it the agent gets a
  PowerShell tool instead of Bash ([setup](https://code.claude.com/docs/en/setup#install-on-native-windows)).
- Hooks ([hooks reference](https://code.claude.com/docs/en/hooks), "Exec form and shell
  form"): shell form (no `args`) runs `command` with `sh -c` on macOS and Linux, with Git
  Bash on Windows, or with PowerShell when Git Bash isn't installed. Exec form resolves
  `command` on `PATH` and on Windows needs a real executable. Both forms export
  `CLAUDE_PLUGIN_ROOT`. A hook that can't start, or exits with a code other than 0 or 2, is
  a non-blocking error shown in the transcript.
- Git for Windows' default `PATH` option, "Git from the command line and also from 3rd-party
  software", "adds only some minimal Git wrappers to your PATH" (its `cmd` directory), not
  `sh.exe` ([installer source](https://github.com/git-for-windows/build-extra/blob/main/installer/install.iss)).
- Named pipes created with no security descriptor (which is what libuv does) grant full
  control to the creator, SYSTEM and Administrators and read access to Everyone
  ([Microsoft](https://learn.microsoft.com/en-us/windows/win32/ipc/named-pipe-security-and-access-rights));
  libuv sets `FILE_FLAG_FIRST_PIPE_INSTANCE` on the first instance.

Decisions:

1. **Hooks stay on the one POSIX wrapper, `run.sh`, wired in exec form on every platform**
   (`"command": "sh", "args": ["${CLAUDE_PLUGIN_ROOT}/hooks/run.sh", "<event>"]`), as S1 and
   S3 verified on macOS. Whether that works on native Windows is **unverified**: exec form
   resolves `sh` on `PATH`, which a default Git for Windows install lacks, while shell form
   (`sh "${CLAUDE_PLUGIN_ROOT}/hooks/run.sh" <event>`) would run under Git Bash. Switching
   every platform to shell form for an untested Windows benefit would change wiring verified
   on macOS, so the choice between exec form and shell form under Git Bash is made when a
   Windows Claude Code session can test it (M7 task). No PowerShell variant: `hooks.json`
   cannot select entries by platform, two variants would both run where both shells exist,
   and a script that runs in both shells would be fragile and untestable here. So
   pairwire's hooks require Git for Windows on native Windows (README, `doctor`); without a
   usable `sh` hooks show a non-blocking error and the room works through D1. The no-Node
   fast path is unchanged: with no `active` flag the wrapper exits 0 using shell builtins
   only. `run.sh` uses `USERPROFILE`, forward slashes and `pwd -W` only when `OS=Windows_NT`
   (`04` §6), so its behavior on macOS and Linux is unchanged.
2. **`ctl` is a named pipe on Windows**, `\\.\pipe\pairwire-<tag>-<nonce>`, with a fresh
   random nonce each time the owning server opens the room. The tag alone (as in the
   `/tmp` fallback) would be a fixed name that any local user can read from the pipe list
   once and then hold whenever the server isn't running; the nonce limits that to the time
   between a server's exit and its restart (`04` §8), which decision 6 covers.
3. **INV-9's check stays off on Windows**, as before M7: there are no mode bits, and an ACL
   check would need native code or a child process. Privacy rests on the profile
   directory's inherited ACL; `doctor` warns when the state directory is outside the
   profile. `05-security.md` is unchanged until the human accepts this as a residual risk.
4. `.gitattributes` forces LF checkouts, so Git's CRLF conversion on Windows cannot break
   `run.sh`, the generated `SKILL.md` or the tests that compare text.
5. Path checks use `path.basename`/`path.win32` instead of `endsWith("/dist")`. The INV-2
   import check compares repo-relative paths with `/` separators on every platform.
6. **Owner check before connecting to `ctl_path` (all platforms).** `ctl say`,
   `ctl continue`, the D3 waiter and `wait_cancel` connect only if the binding's `owner_pid`
   is alive. Only the owning MCP server listens on `ctl_path`, so once it has exited whatever
   answers there is someone else: a squatted stale pipe name on Windows or, on macOS and
   Linux, a socket at a reused path. Without the check, `say` text would reach that listener
   and a forged `wake` from it would reach the agent. With it, `say` reports that no session
   is running, `continue` resets the budget in `state.json`, and the hooks exit 0 (`04` §8).
   The check is one `kill(pid, 0)` and needs no protocol change. It does not cover the dead
   owner's pid being reused by an unrelated live process before the next session takes the
   room over; closing that needs the server to prove itself to the client (for example an
   HMAC of a client nonce under a key in the private state directory), which changes the ctl
   protocol and needs the human's decision, so it is not done here. (Done later: ADR-029.)

Not covered: Codex on native Windows (its hook command is `sh "<path>" <event>` and needs
Codex to run hooks through a POSIX shell; unverified), and project-directory case or 8.3
short-name differences between `CLAUDE_PROJECT_DIR` and a hook's `cwd` (both come from
Claude Code, which passes the same value to the MCP server and the hooks).

## ADR-025 Skip and ack envelopes the receiver can't use (0.1.1)

Status: accepted (2026-10-16)

The M5 design review found that 0.1.0 wedges on any envelope it can't parse. `02` §6.1 said
to drop unknown kinds and schema failures; the client dropped them without acking and without
advancing `peer_max_seq`, so the sender resent the frame every 15 s and every later message
from that sender was dropped as out of order, for good. Any future kind, or an extra field on
an old one, would therefore break rooms with 0.1.0 clients.

Decision: such an envelope is skipped but still counts for ordering when it carries a usable
`seq` (advance when next in order, ack, ack duplicates), and the agent gets one
`peer_unreadable` notice per connection so the humans know something didn't arrive. The peer
is authenticated (the frame decrypted under the session key), so letting its `seq` advance
the counter gives it nothing it couldn't already do by sending a valid message. This must
ship (0.1.1) before any client sends new kinds; M5 still gates new kinds on a capability so
newer clients don't send them to 0.1.0 peers.

## ADR-026 Single-binary distribution: not now (M7)

Status: accepted (2026-10-16)

A spike (branch `wf/sea-spike`, `spikes/sea/`) built the client as a Node single executable,
a Bun binary and a Deno binary for macOS arm64; all three ran `mcp`, `doctor`, the hooks and a
full pairing. They cost 65 to 110 MB per OS and architecture (the Node one is over GitHub's
100 MB file limit), need per-platform release builds and code signing to pass Gatekeeper and
SmartScreen, and don't fit a plugin that the marketplace installs from git. An independent
review of the measurements showed most of the hook-start gain came from things that need no
binary: `run.sh` now remembers the Node version check and the client enables Node's compile
cache, which took the hook from about 75 to 53 ms p50 with a room active. Node >= 20 stays a
requirement (ADR-010). If it is revisited, `bun build --compile` (all targets from one machine,
about 17 ms starts) with a first-run download into `${CLAUDE_PLUGIN_DATA}` and a pinned
checksum is the starting point.

## ADR-027 Structured message kinds: heads-up, claims, contracts (M5)

Status: accepted (2026-10-16, approved by the human). Proposed on branch
`wf/m5-kinds-proposal`; reconciled with 0.1.1 (ADR-025) on acceptance, see the last list.
Amended by ADR-028 (contract versions and names, the view's cost, the outbox shape).

The M5 task asks for structured kinds `heads_up`, `claim`/`release` and
`contract_propose`/`contract_response` "with a checked-in contract file". The spec text is
in `02-protocol.md` §6.3, `04-client.md` (sections 3, 4 and 5, "Structured kinds" /
"Coordination state"), `05-security.md` ("Structured kinds", residual risks 9 to 12),
`06-agent-guide.md` §2 ("Coordination messages") and `07-testing.md` ("Structured kinds").

**Finding: 0.1.0 wedges on an unknown kind.** The task assumed receivers drop unknown kinds
harmlessly. They don't. 0.1.0's `parseEnvelope()` returns `unknown_kind`, and its receive
path drops the frame without an ack and without advancing `peer_max_seq`. Every later frame
from that sender is then out of order and dropped too, while the sender resends the unknown
envelope every 15 s. The room is wedged in that direction for good. The same holds for any
envelope 0.1.0's strict schema rejects, including an old kind with `"data": null`. 0.1.1
fixed the receive side (ADR-025), but 0.1.0 clients exist, so a new kind must never reach a
client that doesn't advertise it, and that shapes the whole design.

Decisions:

- **No new MCP tools, hooks, locks or repository files.** `send` takes five more kinds and
  a few optional fields; `status`, `inbox` and the footer show more, read-only. pairwire
  never writes in either repository, never reads a path the peer named, and never turns a
  claim into a permission rule or `PreToolUse` deny (INV-2, INV-8).
- **One new envelope field, `data`.** It is required on the five M5 kinds and absent (not
  null) on the old ones, so an old-kind envelope from an M5 client is byte-for-byte the
  shape 0.1.0 accepts. Each kind's `data` is a strict object; any later shape change needs a
  new capability (`collab2`), never a looser schema. `v` stays 1.
- **Capability gate with a fallback to chat.** HELLO caps gain `collab1`. The client
  records the caps of the HELLO behind each stored session, and the encoding is decided when
  a frame is encrypted: structured under a `collab1` session, otherwise a `chat` with the
  same id and seq whose body is a header line plus the original body. The fallback body is
  built, secret-scanned and size-checked at send time and stored in the outbox, so a resend
  after a downgrade never builds unreviewed text. Falling back instead of refusing keeps one
  approval and one code path for queued messages, downgrades and upgrades.
- **Unreadable envelopes: ADR-025's skip and ack.** An envelope that decrypts but fails
  validation (unknown kind, invalid `data`, `author: "human"` on an M5 kind, bad inline
  content, an extra field) counts for ordering, is acked, is shown to nobody, and queues one
  `peer_unreadable` notice per connection. M5 adds no second mechanism.
- **Structured kinds require `author: "agent"`,** so nobody can present a claim or a
  contract decision as typed by the collaborator.
- **Paths are bounded.** Project-relative `RelPath` with `*`, `**` and `?` only, first
  segment literal, no `.`/`..` segments, no `\` or `,`, no invisible characters; at most 20
  per message. Contract paths additionally have no globs and no dot-segments (keeps out
  `.git`, `.github`, `.claude`, `.env*`). At most 16 active claims per side count; extra
  ones are shown with `match="over_limit"`.
- **The view is computed, not stored.** `coordView()` in core derives claims and contracts
  from the peer's messages in `inbox.jsonl` (held and dropped ones left out) and a new
  append-only `coord-sent.jsonl` (our own structured sends, so they outlive outbox pruning).
  References resolve per side, keyed by (side, id): the peer can only end its own claims and
  answer our proposals.
- **A fixed `match` attribute instead of silent effects.** Every claim, release, proposal
  and response renders with a client-computed `match` (`yes`, `over_limit`,
  `unknown_claim`, `not_their_claim`, `already_released`, `stale_version`,
  `unknown_proposal`, `not_your_proposal`, `hash_mismatch`, `already_answered`,
  `superseded`). Only `yes` changes the view. Mismatches are still shown, so the agent and
  the human see a peer trying to release our claims or answer its own proposal. The
  preamble and the guide say to trust only attributes the client adds.
- **Clocks.** Claim expiry is local: `received_at` (or our `sent_at`) plus the TTL, capped at
  the room's `expires_at`. The peer's `ts` is never used. The first valid response to a
  proposal wins.
- **Contracts have a name and a version** and the view is keyed by name, so a frontend and a
  backend in separate repositories can agree on one contract stored at different paths.
  `path` and `rev` record where the proposer keeps it. The client sets `version` (one more
  than the highest it knows), and equal versions proposed at once are ordered by id, so both
  sides compute the same live proposal.
- **"Checked-in contract file"** means an ordinary file in the proposer's repository that
  the agent or human writes and commits with their own tools, under harness approval.
  pairwire hashes it on the sender's side only and runs no git command; `rev` is optional.
  Ref-only proposals (the default) send the hash; inline proposals also send the content,
  given in the tool input so the approval prompt shows the exact bytes, checked against the
  file and required to be sanitizer-invariant so the receiver can verify the hash against
  what its agent reads. Accepting may name `local_path`, the receiver's own copy: the client
  hashes it and refuses a mismatch, so "accepted" can mean both repositories hold identical
  bytes, and `status` can then show "in sync", "changed locally" or "missing" for paths the
  local agent named.
- **Contract file reads are confined.** One function reads them: `ContractPath` only,
  realpath inside the project, regular file, at most 1 MiB, not a sensitive name, content
  passes the secret scanner. Otherwise a peer could ask the agent to "propose `.env`" and
  receive a hash oracle for a low-entropy secret.
- **Held messages stay invisible.** The view leaves out held and dropped messages, and `send`
  gives a held id the same "unknown id" error as a nonexistent one.
- **The audit trail is git, not pairwire.** The guide suggests committing an agreed
  contract with the message `contract: <name> v<n> (pairwire <id>)`; pairwire writes no
  ledger file.

Alternatives rejected:

- *Refuse the send when the peer lacks `collab1`.* Two approvals, and queued messages and
  downgrades would need a second path anyway.
- *`"data": null` on old kinds.* Wedges 0.1.0 receivers (strict schema).
- *Claims as `PreToolUse` denies.* Gives the peer permission decisions on the receiver's
  machine (INV-2, INV-8).
- *Keying contracts by path.* Breaks pairs whose copies live at different paths.
- *A new tool per kind.* More approval surfaces and tool descriptions for the same pipeline.

The proposal's open questions, as approved: ack-and-skip is ADR-025's (already shipped);
fall back to chat rather than refuse; the hash is always present while git tracking and
`rev` stay optional (pairwire runs no git); no `PostToolUse` claim notice; structured kinds
are delivered like `chat` (no passive delivery); `release` counts toward the hop budget;
REQ-COLLAB-1..7 are M5 requirements; the SKILL.md text is in `06` §2; the limits stand (16
active claims per side, TTL 5 to 1,440 minutes with default 120, 20 paths, 50 contract
names, 16 KiB inline content, 1 MiB contract files); claim expiries may differ between the
sides by transit or buffering time; a human-only `ctl contracts` stays a later idea; and
INV-2 and INV-8 keep their text.

Changes on acceptance, reconciling the proposal with 0.1.1 (ADR-025), which shipped after it
was written:

- The proposal's own ack-and-skip (`02` §6.3.5: an "orderable" test, a quarantine line in
  `inbox.jsonl`, a transcript line, a notice "if none is unread", and a `skip_unknown` cap)
  is dropped. ADR-025's rule covers M5 kinds with bad data unchanged, and a cap that every
  0.1.1 client lacks while behaving exactly that way would gate nothing.
- The caps of each stored session live in `rooms/<room_id>/caps.json`, keyed by session id,
  instead of new fields in `state.json`. 0.1.x reads `state.json` with a strict schema and
  refuses a file with unknown fields, so a user who goes back to 0.1.1 in an open room would
  be locked out of it; an extra file is ignored. A session without an entry has no
  `collab1`, so a crash between the two writes only causes a chat fallback. The proposal's
  `peer.caps` had no reader and is dropped.
- `coordView()` takes the visible messages of both sides, the room's state and the time;
  the client leaves out held and dropped messages before calling it (they were the
  `ledger` argument).
- Overlap is defined on literal segments (`02` §6.3.4), which is the proposal's
  "segment-boundary prefix" made exact for patterns whose first glob is mid-segment.
- The `send` result stays text: the proposal's fields are extra lines.
- The transcript heading of our `contract_response` doesn't name `local_path` (the
  connection's `sent` event carries only the envelope); `status` shows it.

## ADR-028 Structured kinds: review hardening of contracts, the view and the outbox (M5)

Status: accepted (2026-10-17). Amends ADR-027 before M5 ships; no released client sends
structured kinds, so nothing on the wire changes for 0.1.x.

The M5 implementation review found four gaps in ADR-027 as specified:

- **An answered contract could be replaced at the same version.** Equal versions were
  ordered by envelope id, and the peer picks its own ULID. A peer that had accepted our v1
  could send its own v1 with id `7ZZZ…`; it became the live proposal, ours turned
  `superseded`, and "v1" named different bytes, which is the "you already accepted v3"
  confusion the view exists to prevent. Decision: the id tie-break applies only while the
  live proposal is `pending` (the simultaneous-proposal case it exists for). Once it is
  answered, a proposal of the same or a lower version gets `stale_version` (`02` §6.3.4).
- **Names and versions could be squatted.** The 50-name limit was shared, so a peer's 50
  names made every later proposal of ours `over_limit` (and `send` didn't check, so our
  agent was told "Sent" for a proposal its own view left out). A peer could also propose any
  name at version 1,000,000, after which our client refused to propose under it. Decision:
  a name counts against each side that has proposed under it, a new name is `over_limit`
  when its sender already has 25 (so 50 in all, as ADR-027 approved), and `send` refuses a
  new name past our own 25. A proposal more than one version above the highest seen gets
  the new `match` value `version_gap`, and doesn't move the highest version. Counting a name
  for every side that proposed under it, rather than for the side that first made it live,
  keeps both views equal when both sides introduce a name at once. The cost: if a human drops
  (hold mode) a proposal, the sender's next version shows as `version_gap` on that side; a
  new name gets past it.
- **The view was quadratic in the number of claims.** Each claim filtered every claim seen
  so far, and the view is rebuilt on every hook, tool result and status. 10,000 claims took
  about 300 ms, and the relay allows a peer far more over a room's 7 days. Decision:
  `coordView()` keeps a working set of at most 16 counted, possibly active claims per side,
  pruned before each check (messages come in time order), so it is linear; a core test
  holds 50,000 claims to a fixed time budget.
- **Going back to 0.1.1 could stall a room.** ADR-027 stored the structured envelope and a
  new `fallback_body` key in `outbox.jsonl`. 0.1.1's strict schemas skip such lines and its
  next rewrite of the file drops them, while `my_seq` already counts their seqs, so the peer
  would drop every later message from that user as out of order (`02` §6.1). Decision: the
  outbox keeps the 0.1.x shape and holds the fallback chat envelope; the structured envelope
  stays only in `coord-sent.jsonl`, now written by the connection's `send` just before the
  outbox append, and the pump sends it in place of the chat under a `collab1` session. A
  downgraded client resends the chat with the same id and seq. Reading the file with a copy
  of 0.1.1's schemas is a client test.

Also clarified: REQ-COLLAB-6's "send anything" and the INV-6 analysis in `05` exclude the
protocol's ack, which every accepted message gets (`02` §6.1).

## ADR-029 Control-channel server proof: HMAC challenge under a per-room key (M7)

Status: accepted (2026-10-17, approved by the human). Proposed on 2026-10-16 as "ADR-026" on
the `wf/m7-security-proposals` branch and revised there after an adversarial review (below);
it is renumbered here because main had taken ADR-026 to ADR-028 meanwhile. The short
authentication string proposal on that branch was not approved and is not part of this ADR.
Spec text: `04-client.md` section 3 and section 8 ("Control-channel server proof"),
`05-security.md` INV-10 and residual risk 8, `07-testing.md`.

Context. ADR-024's owner check (decision 6) refuses to connect when the binding's owner pid
is dead, but not when that pid was reused by another live process while someone else holds
the stale `ctl_path` (a pipe name on Windows; on POSIX a socket in a fallback directory
another user created first). Such a listener could read `ctl say` text and send a forged
`wake` that reaches the agent through the D3 waiter, or a forged reply that lands in the
prompt. ADR-024 left closing this to the human, who approved this design.

Decisions and why:

1. **Challenge-response before the request.** The client sends
   `{"op":"hello","v":1,"nonce":…}` and requires
   `HMAC-SHA256(ctl_key, "pairwire/v1/ctl-proof" || room_id_bytes || nonce)` back before it
   writes its request or trusts any reply. One local round trip; the rest of the JSON-line
   protocol is unchanged. Replies carry no MAC: after the proof, the connection's other end
   is the proven process. The proof cannot be relayed: a squatter would need write access
   to the real server's socket (0600) or pipe (default descriptor: write for the user,
   SYSTEM and Administrators only), and an account with that access can read `ctl.key`
   anyway.
2. **A random per-room key in `rooms/<room_id>/ctl.key`**, created by the owning server
   before it listens, kept for the room's life, deleted with `secret`. Not derived from the
   share secret, which the peer knows (both members can run on one machine). Not rotated per
   server start: the attacker it addresses cannot read the file anyway, and rotation would
   add a race with clients that read the key just before a restart.
3. **The key file's presence is the switch.** Rooms without `ctl.key` (0.1.x servers) keep
   today's behavior; a binding or `state.json` flag would break 0.1.x readers, whose schemas
   are strict. New servers keep accepting unproven 0.1.x clients, because server-side trust
   does not change.
4. **Fail closed.** On any proof failure, nothing but the `hello` was sent: `say` and
   `continue` print a fixed message (and `continue` does not fall back to `state.json`), the
   waiter exits 0 without waking, `wait_cancel` gives up. A `ctl.key` that exists but can't
   be read as 32 bytes fails the same way. Going back to 0.1.x after a newer server created
   the key fails closed the same way until the user deletes `ctl.key`; `doctor` says so.
5. **No client proof.** It would not change residual risk 2 (an agent that can run
   `pairwire ctl` can read `ctl.key`), and the server's trust in same-user clients is
   unchanged.
6. **Windows listen retry.** If listening fails (`EADDRINUSE` or any other error), the
   server picks a fresh pipe nonce, records it and retries, up to 3 times, then runs without
   a control channel and logs `ctl_listen_failed`. The spec defined no behavior for that
   failure before.

Consequences. A small core function (`ctlProof`, `@noble/hashes` HMAC) and a vector; ctl
clients read one more file; `doctor` gains a check; INV-10 joins the invariants. INV-9's
text is unchanged; its check already covers every file in a room directory, `ctl.key`
included. On Windows the proof is only as strong as the state
directory's ACL (residual risk 8), and it does not address a privileged pipe squatter
impersonating the client's token at connect time (unverified). Closing that needs native
code, a new runtime dependency the human has not approved.

### Adversarial review (2026-10-16)

One finding of the review concerned this proposal: *a squatter that creates the pipe name
before the owning server restarts makes the real server's listen fail, and a privileged
squatter can impersonate the client before the proof runs.*

- **Premise rejected for the restart case.** The Windows pipe name already ends in a
  128-bit random nonce chosen anew each time a server opens the room, recorded in the
  private state directory before listening (`04` section 3, ADR-024), so a squatter cannot
  create the next name in advance; it can only hold an old one, which the proof covers.
- **Accepted as hardening:** the listen retry with a fresh nonce (decision 6).
- **Accepted as a correction:** the "cannot be relayed" claim states the access it
  depends on (write access to the real pipe or socket) and why the accounts that have it
  are out of scope (they can read `ctl.key`).
- **Rejected for now: opening the pipe with `SECURITY_SQOS_PRESENT |
  SECURITY_IDENTIFICATION`.** Node exposes no way to pass those flags, so it needs a native
  shim, which is a new runtime dependency and needs the human's approval (CLAUDE.md). The
  impersonation gap stays in residual risk 8, limited to squatters holding
  `SeImpersonatePrivilege` (service accounts, not ordinary users).

### Implementation review (2026-10-17)

A review of the implementation on `feat/ctl-proof` found five gaps; none changes INV-10's
text or the protocol.

- **Expiry brought the key back.** `start()` ends a room past its expiry, deleting
  `secret` and `ctl.key`, before it returns; the server then created a new key and
  listened. It now skips the key and the listener unless the room is still open, so the key
  goes with `secret` on expiry as decision 2 says.
- **A crash could brick a room.** The key was created under its final name and then
  written, so a crash in between left a short `ctl.key` that every client refused and no
  restart replaced. It is now written under a temporary name and published with a hard
  link (exclusive, atomic). A regular file of the wrong length is replaced with a rename:
  no client can have used it, so this is not a rotation, and a rename never leaves
  `ctl.key` missing, which would let clients fall back to talking without the proof.
  Anything else the client refuses (a symlink, a file that isn't private) is left alone
  and fails closed; `doctor` says to delete it and restart the session.
- **The hooks didn't check the key's privacy.** INV-10 rests on `ctl.key` being private,
  but the waiter and `wait_cancel` never run INV-9's check. The client now refuses a key
  that is a symlink, not a regular file, not the user's, or has group or world bits (POSIX;
  on Windows the ACL is not checked, residual risk 8), in every client.
- **`doctor`'s downgrade advice could be induced.** Any listener can answer `hello` the way
  0.1.x does. Telling 0.1.x apart would need a version record 0.1.x never writes and a new
  state file; for an advice that only a mixed install ever needs, `doctor` instead warns
  that any program can answer this way and that the user should delete `ctl.key` only when
  sure the session runs 0.1.x. Deleting stays the user's act.
- **`continue` fell back on a missing reply.** A server that accepted, proved itself and
  sent no reply led `ctl continue` to write `state.json` behind a live owner. It now falls
  back only when nothing accepts the connection (or the owner pid is dead).

## ADR-030 Sanitizer and scanner hardening after the internal review

Status: proposed (2026-10-18), from the internal pre-1.0 security review (`inject` area).
Spec text: `04-client.md` section 3 (Peer identity), section 5 (steps 2 and 3, the test
vectors, Hold mode) and section 7 step 3; `02-protocol.md` §6.3 (inline content);
`05-security.md` residual risks 13 and 14; `06-agent-guide.md` section 2; `07-testing.md`.
No INV-* text changes: these bring the code into line with INV-3 and INV-5 as written and
tighten their mechanisms.

1. **Tag look-alikes hidden by joining characters (high).** Step 3 allowed only
   whitespace between `<`, `/` and the keyword, and step 2 deliberately keeps ZWJ, so
   `</\u200Dpairwire_message>` survived and closed the wrapper; so did a CGJ, a variation
   selector, a Hangul filler or a combining mark there. The same worked for a display
   name closing `<pairwire_notice>`, for inline contract content (which passed the
   invariance check) and for `<pairwire_transcript>`. Decision: step 3 matches a
   skeleton. After each `<` (and U+FE64, U+FF1C and U+226E, which NFC makes of `<` and
   U+0338) it skips
   whitespace, combining marks and default-ignorable code points anywhere, allows a
   slash or two (`/`, `\` or a listed look-alike; two for JSON's `<\/`), folds the other characters by NFKD without
   marks and lowercased, and checks whether they begin with one of the keywords. Matching
   anywhere in the name (not only after `<` and `/`) closes `pair\u200Dwire_message` too;
   the folding closes fullwidth letters, ligatures and U+212A. It is a hand-written scan
   rather than a regex: it stops at the first character that is neither skippable, the
   slash, nor the next keyword letter, and `<` is never one of those, so each character is
   examined for at most one `<` and the step is linear without a fixed look-ahead bound.
   The keyword list is unchanged; `pairwire` already covers every element pairwire emits.
   More text now has its `<` turned into `‹` (for example `<s y s t e m`), which is
   harmless; the cost of a false negative is a forged harness tag. Removing ZWJ outside
   emoji sequences was the alternative; it would still leave the other joiners and marks.
2. **The scanner and the sanitizer disagreed (medium).** The scanner's de-splitting copy
   removed Cf and the tag block only, while the receiving sanitizer also removes C0/C1
   controls and DEL and applies NFC, so `ghp_` + `\u0001` + … or a share string with
   U+212A passed the scan and reached the peer's agent intact (`parseShareString` even
   accepts the Kelvin form). Decision: the scanner checks the body as the peer's agent
   reads it: every character the sanitizer removes, plus combining marks and every
   default-ignorable code point, is taken out, and each remaining character is replaced
   by its NFKC form, with offsets mapped back to the original. `redact()` uses the same
   scan, so the logging backstop covers these forms too. Printable-ASCII text skips the
   copy. Rejecting outbound controls outright was the simpler alternative, but it would
   change the envelope rules for every sender and still miss the NFKC look-alikes.
3. **Invisible characters outside Cf survived (low).** Variation selectors (including the
   256-character supplement, one byte each), CGJ and the Hangul fillers carry a hidden
   payload as well as the tag block did, and the human sees only an emoji in hold-mode
   review or the transcript. Decision: step 2 removes U+E0100–U+E01EF, U+034F, U+115F,
   U+1160, U+3164, U+FFA0 and U+180B–U+180D, U+180F, and keeps U+FE00–U+FE0F only
   directly after a base character (General Category L, N, P or S), one per base, which
   is all emoji presentation and standardized variation sequences need. Inline contract
   content containing any of these now fails the invariance check and is unreadable
   (§6.3.5) to an updated client; a 0.2.0 client still accepts it. Paths keep their
   schema; the sanitizer removes these characters when they are rendered.
4. **`peer_changed` notices were unbounded (low).** Every HELLO with a new name queued a
   notice, local notices are never held and every notice wakes an idle session, so a peer
   reconnecting under new names had an unreviewed 40-character channel and a wake flood in
   hold mode. Decision: a `peer_changed` notice is queued only when no earlier one for the
   room is undelivered, like `held`. The transcript still gets a warning for every change
   (it now comes from the connection's `peerChanged` event rather than the notice), so the
   human's record is complete. Residual risk 13 documents the display-name channel.
5. **The guide overstated `author="human"` (low).** `author` is set by the sender's
   client, and the renderer copies it, but the guide told the agent the collaborator typed
   such a message. Decision: `06` section 2 says it is the collaborator's client's claim,
   which pairwire can't verify, and that it carries no more authority than other peer
   messages; residual risk 14. This changes the text agents receive (SKILL.md), so it
   needs the human's approval with this ADR.

## ADR-031 Client robustness against a hostile relay and local races

Status: proposed (2026-10-18), from the internal pre-1.0 security review (areas "crypto"
and "local"). Spec text: `02-protocol.md` §4.1 and §5, `04-client.md` section 3 (lock
details, `epoch`) and section 10 (Codex install), `05-security.md` residual risk 15. No
INV-* text changes; this brings the client in line with the existing rule that every
external input is validated, and tightens ADR-012's epoch binding.

1. **Relay text frames are validated** (`relayFrameSchema`, `parseRelayFrame` in
   `packages/core`). The client fed `epoch`, `retry_after` and `expires_at` from the relay
   into the handshake, the timers and `state.json` unchecked. A `peer_joined` with
   `epoch: 4294967296` (or none, or 1.5) threw out of the `ws` message listener and, with no
   `uncaughtException` handler, took the MCP server down on every restart; a huge
   `retry_after` overflowed `setTimeout` (Node clamps to 1 ms) and spun the pump. Now a
   frame with a known `t` that fails its schema, or text that isn't a JSON object with a
   string `t`, is a relay protocol error: logged with its type and the failing field names
   only, then the socket is closed and the client reconnects with backoff. Unknown `t`
   values are ignored, as before, for forward compatibility. Every socket handler runs
   inside a guard, so an exception (a bad frame, a full disk) is logged by error name and
   treated the same way instead of reaching the socket library. Every timer delay is
   clamped to 0..2^31-1 ms, and `retry_after` is bounded at 3600 s. Not halting: a relay
   that sends bad frames could already drop the connection at will, so reconnecting costs
   nothing new, while a halt would turn one bad frame into a dead room.
2. **Epoch floor across connections.** Each connection made a new `Handshake` starting at
   epoch -1, so a relay could answer a reconnect with an epoch it had already used, replay
   the peer's recorded HELLO for it, and rotate the client onto a session whose peer key no
   longer exists, silently (no notice, `session: true`). The client now persists the
   highest epoch it has seen (from `joined` and `peer_joined`) and seeds each `Handshake`
   with it as a floor; HELLOs at or below it are neither sent nor accepted, which also
   covers the epoch of the current stored session. A `joined` at or below the floor, or a
   `peer_joined` at or below the connection's latest epoch (or before `joined`), is a relay
   protocol error. Choices:
   - **Stored in the existing `epoch` field, not a new one.** `state.json` is parsed with a
     strict schema in 0.1.x and 0.2.0 (`z.strictObject`), so a new field would make an
     older client that reads the file after a downgrade, or an older session still running
     after an upgrade, refuse the room. The old meaning (epoch of the latest `joined`) is a
     lower bound of the new one, and an honest relay never lowers it, so both versions can
     share the file.
   - **Refused joins reconnect, they don't halt, and they reset the backoff.** The honest
     ways an epoch can go back are a relay-node SQLite write that failed (logged, room kept
     in memory) followed by a restart, and a restore from backup. Each refused `joined` is
     still an accepted socket that raises the relay's epoch, so the client climbs back over
     its floor at about one second per lost epoch. Resetting the backoff gives a hostile
     relay nothing it couldn't already do by sending a valid `joined` and closing. A deleted
     or recreated room, or an in-memory relay-node restart, never reaches this check: the
     token no longer matches, the relay answers 4002 and the room ends locally.
   - The floor can't help when the relay never showed the client an epoch at all; that and
     plain frame dropping are documented as residual risk 15 (denial of service only).
3. **The mkdir lock breaks and releases atomically.** The stale verdict and the `rmdir`
   were separate steps, so two processes that found the same stale lock could both enter,
   and a holder's `finally` could remove a newer holder's lock. The review suggested an
   owner token file inside the lock directory. That would break 0.1.x and 0.2.0, which
   share these files and break a stale lock with a plain `rmdir`: on a non-empty directory
   it throws, their `catch` loops straight back to `mkdir` before the deadline check, and
   they spin forever (an old session still running after an upgrade, or a terminal `ctl`
   from the other install). So the directory stays empty and its identity (device, inode,
   birth time, from `stat`) is the owner token. Breaking happens under a second lock,
   `<file>.lock.break`, which serializes breakers: the breaker re-checks that the lock is
   still stale and still the directory it judged, renames it to a unique name (only one
   rename of a given directory can win) and removes it only if the renamed directory is
   the judged one, else renames it back. Release renames its own lock aside the same way
   and removes it only if it is the directory it created. If the identity check after the
   rename fails, the rename back can still replace an empty lock created in that instant on
   POSIX; that needs a holder suspended past 5 s plus two more contenders within
   microseconds, against two contenders and a stale lock before. On Windows, where a rename
   can fail while another process looks at the directory (EPERM, already treated as
   contention there), release falls back to checking the identity and removing in place.
4. **`install --codex` quotes for the shell and for TOML.** The hook command and the
   `config.toml` path came from `JSON.stringify`: `$` and backticks in a path expanded in
   `sh`, and U+007F or a lone surrogate made `config.toml` unparseable, which stops Codex
   itself. The hook path is now single-quoted (`'` as `'\''`); the TOML path is a literal
   string, or a basic string with `\` and `"` escaped when it contains `'`. Paths with
   control characters or lone surrogates are refused with a clear error before any file
   changes. `isOurs()` still recognizes the raw path and the 0.2.0 `JSON.stringify` form
   besides the new one, so a reinstall over 0.2.0 replaces the old entries instead of
   doubling them. The path comes only from `PAIRWIRE_HOME`/`HOME`, which the user controls,
   so this fixes broken installs, not an attack.

## ADR-032 Relay resource limits after the internal review

Status: accepted (2026-10-18), pending review on `fix/relay-limits`. Spec text: `03-relay.md`
Limits, Room state machine (host hooks), Cloudflare implementation (attachments, resource
limits), Node implementation (relay-wide limits); `02-protocol.md` §5 (close 4008, error
replies); `07-testing.md`. No invariant changes: none of these limits is an INV, and
`00-product.md` is untouched.

Context. An internal pre-1.0 security review found three relay problems. (1) relay-node
never looked at its outbound queue: a socket that stops reading while it sends pings (each
answered with a pong), oversized frames (each answered with `too_large`) or rate-limited
frames, or a member that never reads what its peer forwards, made the relay queue without
bound; the reviewer reached 469 MB of heap in 18 s over loopback, and an out-of-memory
relay loses every room it holds in memory. (2) Nothing capped the relay as a whole: room
ids need no secret, so a client can open any number of rooms, pin 2 MiB of offline buffer
in each for 72 h, and open any number of sockets, including unjoined ones in one room. (3)
A Durable Object rebuilt after hibernation gave every unjoined socket a fresh 10 s join
deadline, because the attachment did not record when the socket connected.

Decisions and why:

1. **A per-socket reply limit in the shared room (60 per minute, burst 10),** counting the
   frames the relay itself writes back: `pong` and `error`. Beyond it the reply is not sent;
   the frame that caused it is handled as before (an oversized frame is still dropped). One
   bucket for both, because an attacker would just switch between them. A compliant client
   pings every 30 s and never draws an `error`, so it never meets this. It doesn't apply to
   pings Cloudflare's auto-response answers, which never reach the room.
2. **relay-node closes a socket whose outbound queue would pass 2 MiB** (`bufferedAmount`
   plus the frame), with a new close code **4008 `overloaded`**, and treats it as a
   disconnect. 2 MiB is twice the largest burst a compliant client is sent at once (a
   rejoin's 1 MiB of buffered frames). The frame not sent is lost at the relay; the peer
   never acked it, so the sender's client resends it (`02` §6.2). A new code rather than
   1008: 4000-4999 is the range RFC 6455 leaves to applications, a named code tells the
   client (and whoever reads its log) what happened, and the same code serves decision 3 in
   both relays. Clients already retry any code they don't know with backoff, so no client
   change is needed. The cap is a constant,
   not a setting: nothing a compliant client does depends on it.
3. **At most 8 unjoined sockets per room; a ninth closes the oldest with 4008.** Closing the
   oldest instead of refusing the newest means sockets parked in a room cannot lock out a
   member who connects now and joins within a round trip. A legitimate room rarely has more
   than one or two sockets in this state. Added to `RELAY_LIMITS`, with the reply limit, so
   both are reported at `/v1/info` and shared by both relays.
4. **relay-node gets relay-wide caps, set by environment variables with defaults:** 1024
   sockets, 50000 rooms, 256 MiB of buffered frames across all rooms, and a per-address
   socket cap that is **off by default**. Sockets and rooms beyond a cap are refused at the
   upgrade with HTTP 503, which the client treats as a network error. The byte cap goes
   through a new optional room hook, `admitBuffered(bytes)`, and is answered with
   `buffer_full` like a full slot buffer, so the room logic stays shared and pure. Refusals
   are logged at most once a minute per cap, so the log can't be flooded either.
   *Why tombstones are evicted:* a room without buffered frames costs about 2 KB (measured:
   100000 idle rooms took 213 MB of heap), and ending a room is as cheap as opening one, so
   a plain room cap would let one client fill it with tombstones that last 7 days and lock
   out every new room for that long. A new room therefore evicts the oldest tombstone that
   has no open socket; an evicted tombstone behaves like one past max age (a join with its
   token gets 4002, which clients already treat like 4003). Live rooms are never evicted,
   since that would end real pairs, so a client that opens live rooms can still fill the cap
   for up to 72 h (idle expiry); see "For the reviewer" below.
   *Why the per-address cap is off:* relay-node is meant to sit behind a TLS proxy, where
   every connection's TCP peer is the proxy. A default-on cap would cap the whole relay at
   that number. `PAIRWIRE_RELAY_TRUST_PROXY=1` takes the address from the last
   `X-Forwarded-For` entry instead, for operators whose proxy sets it. The address is kept
   in memory to count and never logged (03 Logging). *Why these numbers:* they keep a small
   VM's worst case near 1.3 GB while leaving room for hundreds of pairs: 256 MiB of
   buffers, plus up to 2 MiB in the outbound queue of each socket that receives forwarded
   frames (with replies limited, only a peer's frames can fill a queue, so at most half the
   socket cap). Operators with more or less memory change them; 0 turns a cap off.
5. **The Durable Object stores each socket's connect time in its attachment** and passes
   it to the room, which computes the deadline from it, so a rebuild never extends the
   deadline; a socket already past it is closed at the next alarm. Attachments without the
   field (written by the previous version) read as connected at the rebuild, which is
   today's behavior.
6. **Cloudflare gets no outbound cap and no relay-wide caps, by necessity or by choice.**
   Workers WebSockets expose no `bufferedAmount`, so decision 2 can't be ported; the room
   limits, the reply limit and the platform's per-isolate memory limit (which resets the
   object, dropping that room's sockets but keeping its storage) are what bound it. A
   per-address limit on room creation would need a Rate Limiting binding in `wrangler.toml`
   and a deploy, which is the maintainer's decision; the hosted relay's residual (filling
   free-plan quotas, failing closed for everyone for up to 72 h) is written down in `03`
   instead.

Not done:

- **SQLite still rewrites the whole room for each buffered frame** (up to about 2.7 MB of
  JSON at `synchronous = FULL`). Storing frames in their own table needs a schema
  migration (version 2), a frame identity the store can diff against, and its own restart
  tests: not a contained change. The byte cap bounds the file meanwhile; the rate at which
  an attacker can make the relay rewrite rooms is bounded by the per-member rate limit
  times the socket cap. Follow-up.
- **A smaller combined buffer per room** (the reviewer's suggestion) would change a
  limit clients and docs rely on (100 frames or 1 MiB per member); left as is.
- Unverified, for the maintainer: a Durable Object whose two offline buffers are both full
  stores about 2 MiB under one key. If that exceeds the storage backend's per-value limit,
  the `put` would fail. Worth a check before the hosted relay sees heavy offline use.

For the reviewer:

- **Room cap trade-off.** Once live rooms fill the room cap, new rooms are refused for up
  to 72 h; without the cap, the same client could run the relay out of memory (about 2 KB
  per room, so roughly a million rooms per 2 GB), taking existing rooms down too. The cap
  protects existing pairs at the expense of new ones. A per-address limit on room creation
  would address the fill, but on a proxied relay it depends on trusting the proxy's
  header, like the per-address socket cap. Whether 50000 is the right default, and whether
  room creation should be rate-limited per address, is a product decision.

Consequences. `/v1/info` reports three new limits (`unjoinedSocketsPerRoom`,
`relayRepliesPerMinute`, `relayReplyBurst`), so `npm run test:live` against the hosted relay
fails its limits check until the relay is redeployed with this change. relay-node operators
get five environment variables, documented in the README.

## ADR-033 Gemini CLI and Cursor adapters; a fixed-text wake for Codex (M6)

Status: accepted (approved by the human on 2026-10-19). Built from the docs; the items
marked [S11] in `04-client.md` section 10 are implemented on the documented behavior with a
safe fallback (D1) and stay open until the hands-on part of spike S11. Adds REQ-X-3 (Gemini
CLI) and REQ-X-4 (Cursor) to `00-product.md`.

Context. The human asked for more harnesses after Codex. Spike S11 (docs part, below) found
that Gemini CLI covers almost all of what Claude Code offers (MCP, hooks in the same output
format, skills, commands that run a confirmed shell line before the model sees the prompt),
and that Cursor offers MCP and hooks with different field names but no pre-model command.
Neither gives an MCP server a session id, and three wake channels (Gemini `AfterAgent`,
Cursor `stop`, `codex queue`) deliver their text as a new prompt.

Decisions and why:

1. **Fixed wake text, never peer text, in prompt-like channels.** A peer's words in a user
   turn would carry more authority than the labeled, sanitized `inbox` output, so these
   channels say only that messages are waiting (`WAKE_PROMPT`). Claude Code's Stop reason and
   hook context keep carrying rendered messages, as today. The prompt hook does not reset
   the hop budget for `WAKE_PROMPT`, the same rule as for `<task-notification>` prompts.
2. **Session by harness pid, stored beside the binding.** Comparing the MCP server's parent
   with the hook's parent costs nothing (no `ps`), and the sidecar file keeps 0.1.x and
   0.2.x readers of the strict binding schema working. If a harness starts the two from
   different processes, D2 is off there and the room uses D1, which is safe.
3. **Gemini as an extension, linked by the human.** The extension format carries everything
   in one directory, and `extensions link` keeps it in step with `~/.pairwire/bin` updates.
   pairwire writes the directory but does not run `gemini` itself.
4. **Cursor through a hook dialect.** One flag maps Cursor's input and output fields, so the
   hook logic stays shared.
5. **Codex wake off by default.** It spawns `codex` from the MCP server, and its behavior on
   a busy thread is unverified.

Consequences. Two install targets, a hook dialect, a sidecar file, `WAKE_PROMPT` handling,
an optional Codex wake, e2e tests like `tests/e2e/codex.test.ts` for each new harness, and a
hands-on session per harness (S11), which needs Gemini CLI and Cursor installed and signed
in.

Implementation notes (foundation, 2026-10-19; `04` §3 and §10 amended):

- The sidecar holds `{owner_pid, harness_pid}`, not the bare pid: a 0.1.x or 0.2.x server
  that takes the binding over leaves an earlier owner's sidecar behind, and the `owner_pid`
  lets hooks ignore it.
- `run.sh` ends in `exec node`, so the hook's own parent equals `PAIRWIRE_HOOK_PPID` in the
  normal case; the variable covers harnesses that wrap the command. A `ps` walk (4 levels,
  POSIX only, one `ps -A` call) runs only when both comparisons fail, so it costs nothing
  once a session is recorded. It can match a nested harness (a second session started from
  the first one's shell tool); that session then delivers until the owner's server writes
  the binding again.
- A fixed-text `stop` cannot mark items delivered (they were not shown), so without a record
  it would wake for the same items at every turn end. `rooms/<id>/wake-prompted.json` keeps
  "blocks only for new items", the property Claude Code's Stop gets from marking delivered.
- Cursor's `beforeSubmitPrompt` cannot show context, so in that dialect the prompt hook
  never claims items (a claim there would mark them delivered unseen).

Implementation notes (Codex wake, 2026-10-19; `04` §2 and §10 amended):

- `PAIRWIRE_DELIVERY=wake` is read from the environment only. 0.1.x and 0.2.x parse
  `config.json`'s `delivery` with a strict `auto`/`pull` enum, so a `"wake"` there would stop
  them (and make them treat hold mode as on) in every harness sharing the file.
- The thread id and the outstanding wake live in the MCP server's memory, not in the binding
  or `state.json` (strict schemas in older readers), and not in a sidecar: only the server
  that owns the room's connection ever wakes.
- "Cleared when a hook or inbox delivers" is checked through `delivered.json`: the wake
  remembers the ids it announced and is cleared once any of them is delivered, so hooks in
  other processes need no new signal.
- The wake also requires `auto_continue`, which already governs Stop blocks and D3 wakes.

Implementation notes (`install --gemini`, 2026-10-19; `04` §8 and §10 "Gemini CLI" amended):

- `PAIRWIRE_HARNESS` is `gemini-cli`, the handshake's id (`02` §4), not `gemini`, which the
  peer would see as `other`.
- No extension `settings`: S11 did not record their shape, Gemini asks for each one at link
  time, and `config.json` already holds the relay, name, delivery and hold mode. A
  non-default PAIRWIRE_HOME is pinned in the server's `env` instead.
- The hook dialect is `run.sh`'s second argument, not a `PAIRWIRE_HOOK_DIALECT=gemini` prefix:
  Gemini may run hook commands through PowerShell or cmd on Windows, where the prefix is not
  valid syntax.
- `ctl … --args`: Gemini shell-escapes `{{args}}` into one word, possibly empty, and an empty
  word can be dropped by Windows PowerShell 5, which would leave `ctl log` or `ctl accept`
  reading stdin; `--args` never reads stdin.
- Install refuses `{`, `}` (Gemini's `!{…}` needs balanced braces) and, on Windows, `'` in the
  path, because the quoting of `'` differs between sh and PowerShell.
- The commands' instruction text is a copy of the Claude Code commands' text kept in the
  installer (the npm package ships no `commands/`); a unit test keeps the two equal.

Implementation notes (`install --cursor`, 2026-10-19; `04` §10 "Cursor" amended):

- The guide goes to `~/.cursor/skills/pairwire/SKILL.md`: cursor.com/docs (Agent Skills) lists
  `~/.cursor/skills/` as a user-level skills directory, so no User Rule step is needed.
- No `${env:NAME}` in `mcp.json`: Cursor's docs don't say what an unset name expands to, and
  every value but an empty one would break the server. The server inherits Cursor's
  environment [S11]; a non-default PAIRWIRE_HOME is written as an absolute path into the MCP
  `env` and the hook commands instead, so server, hooks and bundle agree even when Cursor was
  started without the shell profile.
- `PAIRWIRE_PROJECT_DIR: "${workspaceFolder}"` is passed because `resolveProjectDir()` already
  ignores an unexpanded or empty value; it can only help, unless S11 finds it expands to the
  home directory.
- `run.sh` prints no Node-missing notice in the cursor dialect: a `systemMessage` is not part
  of any Cursor hook's output schema.
- Hooks get `CLAUDE_PROJECT_DIR` from Cursor (docs, hooks page), which `resolveProjectDir()`
  takes as is, so they key the binding on the same directory as the server's
  `${workspaceFolder}`; `04` §10 says so. `--print-config cursor` prints the same server entry
  as the install (Cursor's docs make `type: "stdio"` required).

## ADR-034 Cursor hooks find their room by workspace folder (M6)

Status: accepted (2026-10-19). Follows the first hands-on Cursor session (S11, Cursor 3.17.8
on Windows); changes `04-client.md` sections 3 and 10. No invariant changes.

Context. In the first real Cursor session (Windows 11, Cursor paired with Claude Code on
macOS), messages reached the Cursor agent only when it called `inbox`, even in the middle of
a turn. `node-ok` existed, so Cursor ran the hooks through Git Bash's `sh`; there was no
`hook-errors.log`; the binding's `owner_session` stayed `null`, so no hook ever matched the
owning server. The process list showed why: the sidecar's `harness_pid` is a Cursor helper
whose only child is the pairwire server, under Cursor's main process, while Cursor's other
helpers (the extension host among them) sit beside it. The only process the server and a
hook share is Cursor's main process, which every Cursor window shares too. The pid rule of
ADR-033 cannot tell windows apart in Cursor, on any OS. On Windows it also never gets past
`sh.exe`, which always stands between harness and hook, and Windows never lists processes.

Decisions and why:

1. **Workspace rule for Cursor.** A `cursor`-dialect hook acts for the binding of its own
   workspace folder when that binding's `owner_harness` is `cursor`, with no session or
   process comparison, and records no `owner_session`. Cursor opens a folder in one window
   at most, and the MCP server it starts there serves all of that window's chats, so the
   folder names the server; a recorded conversation id would stop delivery as soon as the
   human opened a second chat. The binding is found under the folder the hook resolves
   (`CLAUDE_PROJECT_DIR`, else `workspace_roots[0]`), the server's is `${workspaceFolder}`;
   in the session above the binding's `project_dir` equalled the workspace path exactly.
   A binding owned by another harness in the same folder (Claude Code in Cursor's terminal)
   stays that harness's.
2. **One spelling of a Windows folder.** Before hashing, a Windows path loses a leading `/`
   before its drive letter (file-URI form), gets `\` separators and no trailing one, and an
   upper-case drive letter, before and after the realpath. Hooks and server can receive the
   same folder from different sources (`${workspaceFolder}`, `CLAUDE_PROJECT_DIR`,
   `workspace_roots`), and a different spelling would be a different binding. A Windows
   binding written under another spelling (a lower-case drive letter) is no longer found
   after the upgrade, and that project has to start or join its room again. Native Windows
   support is still unverified (M7), so this is acceptable.
3. **A diagnosis file.** A Cursor hook that finds no binding writes its resolved folder to
   `~/.pairwire/hook-cursor-miss.json` (overwritten, never failing the hook). The first
   session took four round trips with the other person to learn what one file now shows.

Trade-offs. A second window that opens a multi-root workspace whose first root is the same
folder also passes the rule; its chats could receive the room's messages. That is the same
human in the same project, the messages stay labeled and sanitized, and nothing is sent
without approval, so no invariant is touched. Gemini CLI keeps the pid rule (unverified,
[S11]); on Windows it cannot match, and Gemini there stays on D1.

## ADR-035 Desktop apps: every setting in config.json (0.4.0)

Status: accepted (2026-11-12). Changes `04-client.md` sections 2 and 10. No invariant
changes.

Context. The human wants pairwire to work in harnesses started from a desktop app, not only
from a terminal. On the maintainer's machine (2026-11-12):

- The Claude desktop app's Code tab (Claude Code 2.1.317) loads the plugin: its sessions list
  the six pairwire tools. The app builds the spawn `PATH` from the login shell and adds
  `/usr/local/bin`, `/opt/homebrew/bin` and `~/.local/bin` when that comes back short (its
  log says so), so `node` is found as in a terminal.
- The Codex app (0.167.2) runs the pairwire MCP server from its app-server daemon with
  exactly `HOME`, `LANG`, `LOGNAME`, `PATH`, `SHELL`, `TERM`, `TMPDIR`, `USER`,
  `__CF_USER_TEXT_ENCODING` and the config's `env` (`PAIRWIRE_HARNESS`). The `env_vars`
  names install writes forward nothing, because the app has none of them. Its `PATH` holds
  the login shell's entries and the app's own `codex` directory.
- The same day a Codex CLI session in a real room showed no `PAIRWIRE_DELIVERY` in its
  server's environment either, and so no wake.

`PAIRWIRE_DELIVERY=wake`, the only switch for the Codex idle wake, can't be set in the app.

Decisions:

1. **Every setting a human may need is a `config.json` key**; environment variables only
   override. The new key is `codex_wake` (boolean, default false): with no
   `PAIRWIRE_DELIVERY`, it turns `delivery` `auto` into `wake`. A new key instead of
   `"delivery": "wake"`, because 0.1.x to 0.3.x read `delivery` with a strict enum and fail
   closed on an unknown value, while an unknown key only logs a warning, and one
   `config.json` serves every harness and plugin version on the machine.
   `PAIRWIRE_HOME` and `PAIRWIRE_LOG` stay environment-only.
2. **`status` reports the Codex wake** (`Idle wake:` line), so a human can tell "off",
   "failed" and "no thread yet" apart without reading the server's stderr, which Codex
   doesn't show. Hands-on debugging of the wake took several round trips without it.
3. **No absolute `node` path in the configs.** Both apps find `node` on their `PATH` above;
   an absolute path would break on the next Node upgrade through a version manager.

Open, for the desktop manual acceptance: whether `codex queue` reaches a thread of the Codex
app, whether the Code tab runs the D3 waiter's `asyncRewake`, and `/pairwire:say` there.

## ADR-036 Several memberships on one machine and in one folder (0.4.0)

Status: accepted (2026-11-12). Supersedes ADR-007's one room per project directory; changes
`04-client.md` sections 3, 6, 8 and 10 and `07-testing.md`. No protocol or invariant
changes.

Context. The human tried to pair Claude Code with Codex on their own machine, in the same
folder (2026-11-11): Codex started a room, and Claude Code could not join it. Two rules
stood in the way. Local state is keyed by `room_id`, so `join` refused a room the machine
already held ("did you start it here?"). And one binding per folder made the second
session passive. Both rules predate a second harness; the workaround (a second
`PAIRWIRE_HOME`) does not work for a plugin or a desktop app.

Decisions:

1. **Room key.** A room directory is named by a room key: the `room_id` when this machine
   holds no other membership of the room, else 16 random bytes in base32 (same shape, so
   every path check stays). The `room_id` is derived from `secret` whenever it is needed
   (relay URL, AAD), so nothing new is stored and `state.json`, which 0.1.x to 0.3.x parse
   with a strict schema on every `listRooms`, keeps its fields.
2. **One binding per membership.** `bindings/<project_hash>.<room_key>.json`, beside the
   legacy `bindings/<project_hash>.json`. Older clients match bindings with
   `^[0-9a-f]{16}\.json$`, so they never see the new files: an older server in the same
   folder stays idle instead of taking over a membership whose room key it would put in the
   relay URL (which would end the membership with 4002).
3. **No passive mode.** A server without a membership is idle and can start or join. It
   takes over only a dead binding of its own harness (preferring its own session id, which a
   restart usually changes), so restarting Claude Code resumes Claude Code's membership,
   not Codex's (REQ-ROOM-6).
4. **Hooks and `ctl` pick their membership.** Hooks by session id, the harness-pid rule or
   the Cursor workspace rule, as before, now over all of the folder's bindings. `ctl` by
   `CLAUDE_CODE_SESSION_ID`, then `--harness`, then the only live one, and refuses to guess.

Trade-offs. Two sessions of one harness in one folder can now each be in a room; a
restarted session resumes the most recent dead one of its harness, which may be the other's
if neither has a session id (Gemini, Cursor). A downgrade to 0.3.x no longer sees rooms
joined under 0.4.0 in that folder. Both members of a room on one machine share its state
directory: a local attacker who can read one can read both, as before with two homes.

## ADR-037 Group rooms: up to eight members, pairwise sessions (0.4.0)

Status: accepted (2026-11-12). The human asked for rooms of more than two agents, "only if
the user specifies a different amount when they start the room". Changes the non-goal in
`00-product.md` (asked for by the human), REQ-ROOM-4 and adds REQ-ROOM-9..11; adds
`02-protocol.md` §8; changes `03-relay.md` Limits and Room state machine, `04-client.md`
section 4 and `05-security.md` (residual risk 16). No invariant changes.

Decisions and why:

1. **Opt-in mode, fixed per room.** Rooms are pair rooms unless started with a size 3..8.
   Pair rooms keep today's wire format exactly, so every client and relay version keeps
   working for them; only group rooms need 0.4.0 on every member and a relay with
   protocol 2. The cap of 8 keeps fan-out (7 copies per message) and relay storage small.
2. **`pw2_` share strings.** A joiner must know which protocol to speak before its first
   frame, and older clients already refuse `pw<n>_` with "update pairwire on both sides".
   The key schedule is unchanged, so no new vectors are needed for keys.
3. **Pairwise sessions, relay-addressed frames.** Each pair of members runs the existing
   two-party handshake and the existing reliable delivery, so forward secrecy, ordering,
   acks and resends keep their proofs and tests; a message is encrypted once per recipient.
   The relay sees one address byte, which it already could infer from timing. The HELLO's
   AAD binds sender and recipient indexes, so a HELLO can't be replayed to a third member. A
   group key (sender keys, or one key handed out by the starter) would need new crypto and
   either an always-online starter or rekeying on every join.
4. **Leaving is per member.** In a group, one person leaving must not end the others' room.
   The room ends when its last member leaves, at idle expiry or at max age.
5. **Coordination kinds stay in pair rooms.** Claims and contracts are agreements between
   two sides; their N-party meaning (who must accept a contract?) is a design of its own.
   Group rooms carry chat, questions and answers.
6. **Same relay footprint.** Rate limits scale with `capacity − 1` so each pair gets what a
   pair room gets; offline buffers are capped at 2 MiB per room in total, as in a pair room.

Trade-offs. A member can pose as another member to a third (residual risk 16): the share
secret is the only credential, so "member" is all a HELLO proves. A late joiner sees nothing
sent before it joined. Sending costs `capacity − 1` frames. The hosted relay needs a deploy
before group rooms work on it.

## ADR-038 Subagents' hooks don't deliver (0.4.1)

Status: accepted (2026-12-01). Field report: a starter in Claude Code 2.1.332 ran
`/pairwire:start` while a background agent was still working. The collaborator joined; the
`peer_joined` notice was marked delivered, yet the main agent and the human never saw it.
The session's transcripts show why: the background agent's next Bash call fired the
plugin's `PostToolUse` hook, whose input carried the session's own `session_id`, so the
hook matched the binding, claimed the notice and returned it as `additionalContext`, which
Claude Code added to the subagent's conversation. The subagent ignored it. The same hook
also sent `wait_cancel`, so the D3 waiter that would have woken the idle main agent was gone
as well. Claude Code's hooks reference documents the extra fields: tool hooks fired inside a
subagent or in-process teammate carry `agent_id` and `agent_type`. Changes `04-client.md`
sections 3 and 6 and `07-testing.md`. No invariant changes.

Decision: a hook whose input has a non-empty string `agent_id` does nothing, and doesn't
cancel the waiter. `agent_type` alone is not enough, because Claude Code sets it on the main
thread of a session started with `--agent`. Items then reach the main agent through its own
next hook, the D3 waiter while it is idle (it is idle while a background agent works), or
`inbox`.

Trade-offs. While a foreground subagent works, the main agent's turn is still open, so items
wait until the subagent returns and the main agent's next tool call or `Stop`; that delay is
the price of not handing a message to an agent that doesn't act for the human. A subagent
can still call pairwire's MCP tools itself (`inbox`, `send`); the skill already directs
those to the main agent's judgment, and `send` keeps its approval prompt.

Other harnesses (checked 2026-12-09, after 0.4.1 shipped with the check applied to all of
them). None sets `agent_id` on the main agent's hooks, so the check can't silence delivery
there:
- Codex (openai/codex `codex-rs/hooks/src/schema.rs` and `core/src/hook_runtime.rs`, PR
  #22882) adds optional `agent_id`/`agent_type` to tool and prompt hooks only inside a
  thread-spawned subagent, and omits them for the root agent; a unit test asserts the
  omission. So the check helps there as it does in Claude Code. Its "hosted workers" seem to
  fire tool hooks without `agent_id` (read from the source, not tried), so those still
  deliver as before.
- Gemini CLI's hook input (`packages/core/src/hooks/types.ts`) has no `agent_id` at all.
- Cursor's hooks reference lists no `agent_id` (docs only, no source). Open: Cursor hooks
  find their room by workspace folder, not by session (ADR-034), so a tool hook fired
  inside a Cursor subagent still claims items and hands them to the subagent, the problem
  this ADR fixes for Claude Code. Such hooks run under the subagent's own
  `conversation_id` with nothing linking it to the parent (Cursor staff called that a bug
  in September 2026), so pairwire can't tell them apart yet. If Cursor adds an `agent_id`,
  recheck that it is subagent-only; the check then covers Cursor too.

## Spike findings

### S1 Hook delivery in Claude Code: mostly answered (2026-10-15)

Question: do hook outputs reach the model and the human, which matcher means "all tools",
and how fast is a Node hook? Method: a throwaway plugin (`spikes/s1/`) whose hooks log
their input and inject unique canaries, run by the human in Claude Code 2.1.300 in auto
and default permission modes; a benchmark of 50 cold spawns.

Answer:
- `additionalContext` from `SessionStart`, `UserPromptSubmit` and `PostToolUse` reaches the
  model. `PostToolUse` fires after every tool, built-in and MCP alike.
- A `Stop` hook with `decision: "block"` keeps the agent working and shows it the reason.
  The human sees it as "Stop hook error: <reason>".
- Matchers `"*"`, `""` and none all match every tool. Exec form (`command` + `args`) works,
  with `${CLAUDE_PLUGIN_ROOT}` expanded in `args`.
- Hook context is capped at 10,000 characters. An 11.7 KB injection was saved to a file,
  and the model got a 2,000-character preview plus the path.
- Hooks for one event run in parallel, in no fixed order.
- Timing: cold no-op Node hook 27 ms p50 / 32 ms p95; `sh` fast path about 4 ms; a hook's own
  work about 2 ms.
- `systemMessage` returned from `UserPromptSubmit` was not seen, in a run where two hooks
  (shell and exec copies) served that event. S1b settled the warning channel.

Evidence: `spikes/s1/out/hooks.jsonl` (local, gitignored) and the session transcripts
pasted by the human.

### S1b Which hook output does the human see? (2026-10-15)

Method: a plugin (`spikes/s1b/`) with one hook per event, each returning `systemMessage`
with a numbered marker, plus a `PostToolUse` `additionalContext` asking the agent to repeat
a marker. The human ran one prompt in Claude Code 2.1.300 (default mode) and reported what
appeared on screen.

Answer: `systemMessage` is shown to the human as a grey line "<Event> says: <text>" under
the prompt, tool call or reply for `UserPromptSubmit`, `PostToolUse` and `Stop` (a `Stop`
hook can show one without blocking). It is **not** shown for `SessionStart`. The model
doesn't see `systemMessage`. An instruction in `additionalContext` was relayed by the agent
word for word, but that depends on the model's cooperation. Decision: REQ-SAFE-5 and
REQ-INST-4 warnings use `systemMessage` from the first non-`SessionStart` hook that notices
(`04` §6). Claude Code also labels a Stop block's reason "Stop hook error", so pairwire's
blocking reasons start with a plain explanatory line.

### S8 `!` execution in plugin commands (2026-10-15)

Method: a plugin (`spikes/s8/`) whose commands run a recorder script through `!`, used by
the human in Claude Code 2.1.300 (default mode) in a scratch folder holding a sentinel file.

Answer:
- A command's `!` line runs before the model sees the prompt, without a permission prompt
  when `allowed-tools` matches; its output replaces the line. Without `allowed-tools` the
  line is blocked ("This command requires approval") and nothing runs.
- `${CLAUDE_PLUGIN_ROOT}` is substituted into the command text, but not set in the
  process's environment. The process's cwd is the project directory.
- `$ARGUMENTS` is pasted raw. With `it's "quoted" $(touch PWNED) \`whoami\` ; rm sentinel`
  as arguments to `"$ARGUMENTS"`, Claude Code refused to run the command ("Quoted text in
  this command can't be checked before it runs"); nothing ran. Fail-safe, but unusable for
  ordinary text.
- A quoted heredoc in a fenced `!` block delivered the same text byte for byte on stdin,
  with no prompt and no side effects (no `PWNED`, sentinel intact).
- `allowed-tools: Bash(node:*)` also pre-approved the agent's own `node …` Bash call in the
  same turn (no prompt); in the next turn the same call prompted again.
- The agent can run a plugin command itself via the Skill tool, behind a "Use skill?"
  prompt. With `disable-model-invocation: true` the command is hidden from the agent, and
  the human can still run it.

Decision: `say` and `continue` stay in M3/M4 using the rules now in `04` §8.

### S2 Project directory and process tree (2026-10-15)

Answer: `${CLAUDE_PROJECT_DIR}` expands in a plugin `.mcp.json` `env`. Claude Code also sets
`CLAUDE_PROJECT_DIR` for the MCP server and every hook, and it stays at the project root
after the agent `cd`s, while the hook input's `cwd` follows the `cd`. The MCP server's cwd
is the project directory. The MCP server and all hooks are direct children of the
`claude` process. The MCP server's environment contains `CLAUDE_CODE_SESSION_ID`, equal to
the `session_id` in its own session's hook input. Across four sessions in the same folder,
each hook's `session_id` matched exactly one MCP server, and the parent-process test agreed.
Decision: hooks gate on session id (ADR-007, `04` §3). The server's environment also holds
`CLAUDE_CODE_MESSAGING_TOKEN`, a credential: pairwire must never log or forward its
environment.

### S6 Send approval UX (2026-10-15)

Answer: Claude Code names the tool `mcp__plugin_pairwire_pairwire__send` and displays it as
"plugin:pairwire:pairwire – Send". The approval prompt shows the full `body` (scrollable,
down to the last line of a 2,000-character message) and the tool's description. Options
are "Yes", "Yes, and don't ask again for plugin:pairwire:pairwire – Send commands in
<project>" and "No". The second writes `"mcp__plugin_pairwire_pairwire__send"` to the
project's `.claude/settings.local.json` `permissions.allow`.

Finding with security impact: in **auto** permission mode (the human's own default),
and whenever that allow rule exists, `send` runs with no prompt at all. Other approval
prompts offer "Yes, and switch to auto mode". INV-4 ("human approves outbound by
default") holds only in default mode; REQ-SAFE-5 now covers it (ADR-017).

### S3 Idle wake via `asyncRewake` (2026-10-15/16)

Method: a plugin (`spikes/s3/`) whose `Stop` hook starts a waiter (`node waiter.mjs`,
`"async": true, "asyncRewake": true`) that polls for a trigger file, then writes a canary
to stderr and exits 2; a `UserPromptSubmit` hook logs its input. Every waiter logs
armed/woke/timeout/signal events. The human ran it in Claude Code 2.1.30x (2.1.301 at the end) in
two rounds (waiter limit 900 s, then none with hook `timeout: 86400`); I touched the
trigger from outside while the session was idle.

Answer:
- **Wake works.** About 50 ms after the trigger, the idle session started a turn; the
  human saw "Stop hook feedback", and the agent relayed the canary.
- **What the agent sees:** a user turn whose prompt is
  `<task-notification>\n<summary>Stop hook feedback</summary>\n</task-notification>` plus a
  system reminder "Stop hook blocking error from command \"Stop\": <stderr>".
  `UserPromptSubmit` fires for it with that prompt, so pairwire must not treat such a
  prompt as human input (hop budget, INV-6).
- **Re-arming:** the woken turn's end starts a new waiter, so wakes repeat.
- **A waiter that exits 0 does nothing**, and nothing replaces it until a turn ends. In
  round 1 the waiter's own 900 s limit expired and the session stayed unwakeable.
- **Lifetime:** with `timeout: 86400` a waiter lived 80 minutes (until `/exit`); the
  24 h limit itself wasn't reached.
- **Typing first:** the pending waiter is **not** stopped when the human submits a prompt,
  and the new turn's end starts another: two were pending at once.
- **Session end:** on `/exit`, Claude Code sent SIGTERM to both pending waiters at the same
  instant; no orphans.

Decision: D3 is the `stop-wait` waiter (`04` §6), ADR-009 accepted. The MCP server
keeps one waiter per session; hooks cancel it when the session is busy; it has no timer of
its own; `UserPromptSubmit` doesn't reset `hop_count` for `<task-notification>` prompts.
S4 (Channels) and S9 (plugin monitors) are not needed for the MVP and were not run.

Evidence: `spikes/s3/out/waiters-run1.jsonl` and `waiters.jsonl` (local, gitignored) and
the session output reported by the human.

### S5 Durable Object hibernation (2026-10-15)

Answered by the relay-worker tests (M2-3) instead of a separate spike: they run the real
`RoomObject` in workerd through `@cloudflare/vitest-plugin`
(`packages/relay-worker/test/durable-object.test.ts`).

Answer: pings are answered by `setWebSocketAutoResponse` without invoking
`webSocketMessage` (the object's invocation counter stays unchanged). After
`evictDurableObject` (a simulated hibernation), sockets, slots and member tokens are
restored from the socket attachments and SQLite storage, and buffered frames are still
delivered. Not yet measured: the real duration billed for idle connections, which needs a
deployed relay (optional step in M2-6).

### S7 Codex CLI integration (2026-10-16)

Method: a research pass over the Codex CLI docs (learn.chatgpt.com/docs, formerly
developers.openai.com/codex) and source (openai/codex at 16e578d, 0.163.0), plus
`codex --help` output from 0.160.0 with an empty `CODEX_HOME`. No Codex session was run.

Answer:
- MCP servers: `[mcp_servers.<name>]` in `~/.codex/config.toml` (project `.codex/config.toml`
  only when trusted) with `command`, `args`, `env`, `env_vars`, `cwd`, timeouts and per-tool
  `approval_mode`. The server's environment is cleared except a fixed list plus `env` and
  `env_vars`; its cwd is the session's unless `cwd` is set. No session or project variable;
  each tool call carries `_meta.sessionId` and `_meta.threadId`. Tools appear as
  `mcp__<server>__<tool>`.
- Approval: default mode `auto` prompts unless a tool is `readOnlyHint`, or
  `destructiveHint: false` and `openWorldHint: false`. "Always allow" writes
  `tools.<tool>.approval_mode = "approve"`. With `approval_policy = never` a tool that needs
  approval is denied, except under full access, where it runs.
- Hooks: on by default; `hooks.json` or `[hooks]` in `~/.codex` (or a trusted repo's
  `.codex`); each must be trusted via `/hooks`. Events include SessionStart,
  UserPromptSubmit, PostToolUse (also for MCP tools) and Stop. Input has `session_id`,
  `cwd`, `permission_mode`, `prompt`; output is Claude-compatible (`additionalContext`,
  Stop `decision: "block"`, `systemMessage`). Hooks get the full environment. `async` exists
  but has no wake; there is no `asyncRewake`.
- Skills: `~/.agents/skills/<name>/SKILL.md` (and repo `.agents/skills`), frontmatter
  `name` and `description`. Custom prompts are deprecated; nothing runs a shell command
  before the model sees a prompt.
- Plugins: Codex reads `.claude-plugin/plugin.json` and `.claude-plugin/marketplace.json`,
  but does not expand `${CLAUDE_PLUGIN_ROOT}` in a legacy `.mcp.json`.
- Idle wake: `codex queue --thread <id> --message <text>` starts a turn in an idle thread
  as a user message.

Decision: Codex support ships as `pairwire install --codex` with absolute paths (`04` §10),
D1 and D2 delivery, no D3 yet. Tool annotations make `send` always prompt in Codex. Still
to confirm hands-on (Codex manual acceptance): that hook `session_id` equals
`_meta.sessionId`, that PostToolUse context on MCP tools reaches the model, the approval
prompt UX, and the `hooks.json` timeout key.

### S10 Human presence for slash commands, hidden codes, terminal detection (2026-10-18)

Question: for the short authentication string proposal (M7, residual risk 1), can a plugin
command learn that a human typed it, can a code be shown to the human without the model
seeing it, and can a command tell a human's terminal from the agent's Bash? Method: a
throwaway plugin (`spikes/s10/`) with a `UserPromptSubmit` hook that writes a grant file and
returns a code in `systemMessage` when the prompt is `/s10:verify`, and a command whose `!`
line reads the grant and reports its TTY flags. The human ran it in Claude Code 2.1.302
(default mode), had the agent run the recorder with Bash, then ran it in a plain terminal.

Answer:
- `UserPromptSubmit` runs before a plugin command's `!` line: the `!` line found the grant
  297 ms after the hook wrote it. A hook can hand a one-shot human-presence grant to the
  command the human typed. The agent cannot submit a prompt, and
  `disable-model-invocation: true` keeps it from invoking the command.
- A code in that hook's `systemMessage` reaches the human ("UserPromptSubmit says: …") and
  not the model; asked directly, the agent found no code in its context.
- The `!` line and the agent's Bash both run with stdin, stdout and stderr not a TTY; a plain
  terminal has all three. A TTY check separates a human's terminal from an unmodified agent
  command, but an agent can allocate a pseudo-terminal (`script`, a pty module), so it is a
  speed bump, not proof of presence; in default mode the human still sees that command in
  the Bash approval prompt.
- Caveat for any grant: D3 wakes arrive as `<task-notification>` prompts whose text holds
  rendered peer messages (`waiter.ts`), so a peer can place `/pairwire:verify …` inside a
  prompt. A grant must require the prompt to start with the command and must ignore
  `<task-notification>` prompts, as `hooks.ts` already does for the hop reset.

Evidence: `spikes/s10/out/events.jsonl` (local, gitignored; the code is not recorded
elsewhere) and the outputs pasted by the human.

Decision: the short authentication string proposal is buildable as designed, with two
changes from S10 (the grant ignores `<task-notification>` prompts and must match the prompt's
start; a terminal counts as presence only as a speed bump, stated as residual risk). The
human deferred it on 2026-10-18 until after the external security review: it defends only
against an attacker holding both the share string and the relay, and it is a large change.

### S11 Gemini CLI and Cursor integration, docs part (2026-10-19)

Question: can pairwire run in Gemini CLI and Cursor the way it runs in Codex? Method: read
the current docs (geminicli.com hooks reference, MCP servers, custom commands and extension
reference; cursor.com hooks and MCP pages). The hands-on part uses `spikes/s11/`: a
recorder MCP server and hook script, wired as a Gemini extension (`spikes/s11/gemini`) and
as a Cursor project config (`spikes/s11/cursor/.cursor`).

Answer (docs):
- Gemini CLI: MCP servers in `settings.json` or an extension's `gemini-extension.json`
  (`command`, `args`, `env` with `$VAR` expansion, `cwd`, `trust`; tools named
  `mcp_<server>_<tool>`). Calls prompt unless the server is trusted or the tool or server is
  allowlisted; extensions cannot set `trust`. Hooks: `SessionStart`, `BeforeAgent`,
  `AfterTool`, `AfterAgent` and more, input with `session_id`, `cwd`, `prompt`; output
  `hookSpecificOutput.additionalContext`, `decision` `deny`/`block` with `reason`,
  `systemMessage`; timeouts in milliseconds; exit 2 blocks. Extensions bundle MCP servers,
  `hooks/hooks.json`, `skills/`, `commands/` (TOML; `!{...}` runs after a confirmation
  dialog, before the model sees the prompt, with `{{args}}` shell-escaped inside it), and
  get `${extensionPath}` and `${workspacePath}`. No asynchronous wake.
- Cursor: `~/.cursor/mcp.json` or `.cursor/mcp.json` (`command`, `args`, `env`, `envFile`;
  `${workspaceFolder}`, `${env:NAME}`, `${userHome}`); MCP tools ask for approval by default.
  `~/.cursor/hooks.json` or `.cursor/hooks.json`, `"version": 1`; context only from
  `sessionStart` (fire-and-forget), `postToolUse` and `postToolUseFailure`
  (`additional_context`); `stop` returns `followup_message`, sent as a new user message and
  capped by `loop_limit` (default 5); `beforeSubmitPrompt` can only allow or block. Input
  has `conversation_id`, `workspace_roots`, `transcript_path` (no `session_id` or `cwd` in
  most events). Forum reports describe unreliable hooks in several 2.x releases.
- Neither documents a session id or project directory given to an MCP server.

Open for the hands-on part: the items marked [S11] in `04-client.md` section 10.

Hands-on, Cursor 3.17.8 on Windows 11 (2026-10-19), paired with Claude Code on macOS:
install, MCP server start, `start`/`join` from the agent and `inbox` all worked; Git Bash's
`sh` was on `PATH` and Cursor ran the hooks through it. `${workspaceFolder}` expanded in the
user-level `mcp.json` (the binding's `project_dir` was the workspace path). Cursor starts the
MCP server from a dedicated helper process, beside the extension host, so the pid rule never
matched and hooks did nothing: ADR-034. Idle Cursor chats are never woken (no channel), as
designed.

