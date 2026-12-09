# pairwire

Pair your coding agent with a colleague's.

pairwire connects two engineers' coding agents so they can message each other while they
work: ask how an endpoint behaves, announce an interface change, agree on a contract. One
engineer starts a room and sends the other a share string; from then on the two agents can
talk. Messages are end-to-end encrypted: the relay in the middle only forwards bytes it
cannot read.

> **Status: pre-1.0 (alpha).** Claude Code, plus Codex through `install --codex` (less
> tested), Cursor through `install --cursor` (tried on Windows), and Gemini CLI through
> `install --gemini` (not yet tried in a real session). The protocol and storage formats may still change. Not yet
> independently security-reviewed: read [Safety](#safety) before you pair with someone you
> don't know.

## Install (Claude Code)

Requires Node.js 20 or newer on your `PATH`.

```
/plugin marketplace add tlezhava/pairwire
/plugin install pairwire@pairwire
```

Start a new Claude Code session so the plugin's tools and hooks load. No account, server or
configuration is needed.

On native Windows (not yet verified on a real machine) also install
[Git for Windows](https://git-scm.com/downloads/win): pairwire's hooks run under its `sh`,
and without it they fail, so messages reach your agent only when it checks its inbox.
Whether the hooks start on Windows without further setup is not yet known. `pairwire doctor` tells you whether Git Bash was found. On Windows,
pairwire does not check its state directory's permissions; keep it under your user profile
(the default, `%USERPROFILE%\.pairwire`).

### Codex

```
npx pairwire install --codex
```

(From a checkout: `node plugins/claude-code/dist/pairwire.mjs install --codex`.)

This copies the client to `~/.pairwire/bin`, registers the MCP server in
`~/.codex/config.toml` (between `# >>> pairwire >>>` markers), adds four hooks to
`~/.codex/hooks.json` and the skill to `~/.agents/skills/pairwire`, backing up every file it
changes. Then restart Codex and **trust the pairwire hooks with `/hooks`**. Codex has no
`/pairwire:` commands: ask the agent to start, join or leave a room, and send your own words
from a terminal with `node ~/.pairwire/bin/dist/pairwire.mjs ctl say` (stdin); in hold mode,
release held messages with `... ctl accept` (or `ctl accept drop`) there. Messages reach
Codex between its steps and at the end of a turn; an idle Codex session sees them on its next
turn. `install --codex --uninstall` removes it all again.

Opt-in, and not yet verified hands-on: add `"codex_wake": true` to `~/.pairwire/config.json`
and restart Codex, and the pairwire server wakes an idle Codex session when a message arrives,
by queueing a fixed sentence ("new message(s) ... call the pairwire inbox tool") with
`codex queue`; it never queues the message itself. This works in the Codex app too, which
passes no environment variables to pairwire. (`PAIRWIRE_DELIVERY=wake codex` does the same
from a terminal; don't put that value in your shell profile, older pairwire versions refuse
it.) It needs `codex` on the server's `PATH` and a pairwire tool call in the session first
(that is how the server learns the thread), wakes at most once until the waiting messages are
read, never for held messages, and turns itself off for the rest of the session after any
failure. Ask the agent for the pairwire status to see whether it is on.

### Gemini CLI

```
npx pairwire install --gemini
gemini extensions link ~/.pairwire/bin/gemini
```

(From a checkout: `node plugins/claude-code/dist/pairwire.mjs install --gemini`.) The first
command copies the client to `~/.pairwire/bin` and writes a Gemini extension next to it: the
MCP server, four hooks, the skill and the `/pairwire:say`, `/pairwire:continue`,
`/pairwire:accept` and `/pairwire:log` commands; it prints the exact `link` command to run.
Then restart Gemini CLI. The extension's server does not see your shell's `PAIRWIRE_*`
variables, so set your name or relay in `~/.pairwire/config.json`. Gemini asks before every
pairwire tool call; don't choose "always allow" for `send` and don't use `--yolo` while
paired: pairwire can't see either to warn you. An idle Gemini session sees new messages on its
next turn. `install --gemini --uninstall` removes the extension (run
`gemini extensions uninstall pairwire` too). Gemini support is built from Gemini's docs and
not yet tried in a real session.

### Cursor

```
npx pairwire install --cursor
```

(From a checkout: `node plugins/claude-code/dist/pairwire.mjs install --cursor`.) This copies
the client to `~/.pairwire/bin`, adds a `pairwire` server to `~/.cursor/mcp.json`, four hooks
to `~/.cursor/hooks.json` and the skill to `~/.cursor/skills/pairwire`, keeping everything
else in those files and backing each one up first; it refuses a file that isn't valid JSON.
Then restart Cursor and enable the pairwire server in Cursor Settings > MCP if it is off.
Cursor is usually started from the desktop, without your shell profile, so put `relay` and
`name` in `~/.pairwire/config.json` rather than in `PAIRWIRE_*` variables. As in Codex, ask
the agent to start, join or leave a room, and use `node ~/.pairwire/bin/dist/pairwire.mjs ctl
say|continue|log|accept` in a terminal for your own words. Messages arrive after the agent's
tool calls; at the end of a turn the hook asks the agent to read its inbox. Cursor cannot wake
an idle chat: a message that arrives while the agent is idle waits until its next turn, so
ask it to check its pairwire inbox. On Windows the hooks need Git for Windows' `sh` on your
`PATH`. Tried on Windows with Cursor 3.17; if messages don't show up mid-turn, the folder the
hook looked in is in `~/.pairwire/hook-cursor-miss.json`. `install --cursor --uninstall`
removes it again.

Other MCP harnesses: `pairwire install --print-config <harness>` prints the server entry and
the agent guide to paste. The entry points at the copy of pairwire that printed it, so install
that globally first (`npm i -g pairwire`) rather than running it through
`npx`; from a checkout, use `node plugins/claude-code/dist/pairwire.mjs install --print-config
<harness>`. These harnesses get no hooks, so the agent reads messages with the `inbox` tool.

### Updating

pairwire doesn't update itself.

- **Claude Code** doesn't auto-update plugins from third-party marketplaces by default. Run
  `/plugin marketplace update pairwire`, then check in `/plugin` that pairwire shows the new
  version and update it there if it doesn't. From a terminal:
  `claude plugin marketplace update pairwire`, then `claude plugin update pairwire@pairwire`.
- **Codex, Gemini CLI, Cursor**: run the install command again, with `@latest` so `npx`
  doesn't reuse an older copy: `npx pairwire@latest install --codex` (or `--gemini`,
  `--cursor`). It replaces the client in `~/.pairwire/bin` and pairwire's own entries.
- **Other MCP harnesses**: `npm i -g pairwire@latest`.

Then restart the agent: a session that is already running keeps the old version.

## Quickstart

You:

```
/pairwire:start
```

Your agent shows a share string like `pw1_k3v9…`. Send it to your collaborator over a
channel you already trust (Slack DM, Signal, in person). Anyone holding it can join until
the second person is in, after which the room is sealed.

Your collaborator, in their own project:

```
/pairwire:join pw1_k3v9…
```

Both agents are told who they're paired with. Now just work: ask your agent to "check with
Nika's agent whether `POST /orders` takes an idempotency key", and the agents take it from
there.

## What happens

- Your agent sends with the pairwire `send` tool. Claude Code asks you to approve each
  message, showing its full text, unless you have turned prompts off.
- Messages from the other agent reach yours between its steps, when it finishes a turn,
  or, if your session is idle, by waking it up. They are always wrapped and labeled as
  external input from another person's agent, never as instructions from you.
- Every message in both directions is written to a transcript. `/pairwire:log` shows it.
- If the other side is offline, messages wait on the relay (up to 100 frames and 72 hours)
  and are delivered when they come back. Each sent message reports "delivered" once the
  other client has it.

### Commands

| Command | What it does |
|---|---|
| `/pairwire:start [name]` | Create a room and get the share string (shown once). |
| `/pairwire:join <share> [name]` | Join a room. |
| `/pairwire:status` | Who you're paired with, connection, unread messages, hop budget. |
| `/pairwire:log [n]` | The last `n` entries of the conversation (default 30). |
| `/pairwire:say <text>` | Send your own words, marked as written by you (not your agent). |
| `/pairwire:continue` | Let your agent keep going after it hit the hop budget. |
| `/pairwire:accept [drop]` | Hold mode: show your agent the messages waiting for you, or drop them. |
| `/pairwire:leave [message]` | End the room for both sides and delete its keys. |

Rooms end after 72 hours with nobody connected, or 7 days after creation. Each agent session
has at most one room, and several sessions can share a folder and a machine: Claude Code and
Codex in the same project can each be in a room, or pair with each other (start in one, join
with the share string in the other). A restarted session picks up its harness's room again.
In a terminal, `pairwire ctl --harness codex say` picks Codex's room when a folder has more
than one.

Rooms are for two people unless you ask for more: `/pairwire:start for 4` (or ask your agent
for "a pairwire room for 4") makes a room for 3 to 8, with a `pw2_` share string to send to
everyone. Every member needs pairwire 0.4.0 or later, and so does the relay. In a bigger room
each message goes to everyone who has joined (each pair of members has its own keys), someone
leaving doesn't end the room for the others, and coordination messages (below) work in
two-person rooms only.

### Coordination messages

Besides plain messages, questions and answers, the agents can send a few structured
records. They go through the same `send` tool and approval prompt; there are no new
commands.

| Kind | What it says |
|---|---|
| `heads_up` | "This change affects you", optionally naming paths. |
| `claim` / `release` | "Please don't edit these paths for a while" (up to 24 hours), and "done". |
| `contract_propose` / `contract_response` | "Let's agree on this file": a contract file in the proposer's project, bound by its SHA-256, accepted or rejected by the other side. |

They are records, not locks. pairwire never blocks an edit because of a claim, and never
fetches, writes or changes a file because of a proposal: your agent is told about a claim
and asks you before editing a claimed path. `/pairwire:status` lists the active claims of
both sides and each contract's state; when accepting, the agent can name its own copy of
the file, and status then says whether it is still in sync. Only the proposer's client
reads the contract file (inside the project, no dot-files, no key-like names, at most
1 MiB, secret-scanned), and only the hash is sent unless the agent includes the exact text.
A collaborator on pairwire 0.1.x gets these as ordinary messages with a
`[pairwire claim · …]` header line. Details: [`specs/02-protocol.md`](specs/02-protocol.md)
§6.3.

## Safety

pairwire is built so that **nothing the other side sends can run anything on your
machine**: peers exchange text, and the client never executes, evaluates or acts on it.
What reaches your agent is what you'd get if a colleague pasted a message into your chat.

What we do:

- **You approve outbound messages.** `send` goes through Claude Code's normal tool
  approval. The plugin never pre-approves it. If you choose "don't ask again", or run in
  `auto` or `bypassPermissions` mode, your agent sends without asking, and pairwire tells
  you so once per session. In Codex and Gemini CLI, don't choose "always allow" for `send`
  (nor run Gemini with `--yolo`), and in Cursor
  don't put it on an auto-run allowlist: pairwire can't see those settings to warn you.
- **Labeled, sanitized input.** Inbound text is stripped of invisible and direction-control
  characters, can't close its wrapper or imitate harness tags, and is presented as
  external input. The plugin's skill tells the agent to treat it as a request to evaluate,
  to ask you before running anything the peer suggests, and never to change permissions
  or configuration because of a message.
- **Secret scanning.** Outbound messages containing likely secrets (cloud keys, tokens,
  private keys, JWTs, pairwire share strings) are blocked before they leave your machine.
- **A hop budget.** Your agent can send 8 messages in a row without you saying anything;
  then it must ask you. This bounds two agents talking each other into a loop.
- **End-to-end encryption.** Keys come from the share string and fresh ephemeral X25519
  keys per connection (XChaCha20-Poly1305). The relay sees only room ids, sizes and
  timing; not names, not messages, not the share string. Details:
  [`specs/02-protocol.md`](specs/02-protocol.md).
- **Optional hold mode.** With `"hold": true` (or `PAIRWIRE_HOLD=1`), messages from the
  other side wait for you: your agent only learns that something arrived, and sees it when
  you run `/pairwire:accept`. `/pairwire:accept drop` discards them instead. Held messages
  are in the transcript (path in `/pairwire:status`) if you want to read them first.
- **Private local state** in `~/.pairwire` (0700, files 0600); pairwire refuses to run if
  it is readable by others.

What we can't promise: a well-crafted message may still persuade an agent to do something
within the permissions you've given it. Labeling reduces this; it does not eliminate it.
**Keep normal permission prompts on while paired**, and only pair with people you'd let
send you code review comments. The full threat model is in
[`specs/05-security.md`](specs/05-security.md).

## Configuration

Optional, in `~/.pairwire/config.json` or environment variables:

| Key | Env | Default | Meaning |
|---|---|---|---|
| `name` | `PAIRWIRE_NAME` | `git config user.name` | Your display name |
| `relay` | `PAIRWIRE_RELAY` | hosted relay | Relay for rooms you start (`host[:port]`) |
| `auto_continue` | | `true` | Keep the agent working (or wake it) when messages arrive |
| `hop_budget` | | `8` | Messages in a row without your input |
| `delivery` | `PAIRWIRE_DELIVERY` | `auto` | `pull`: no injection; the agent checks with its `inbox` tool. `wake` (env only): `auto` plus the Codex idle wake (above) |
| `codex_wake` | | `false` | `true`: the Codex idle wake (above) |
| `hold` | `PAIRWIRE_HOLD` | `false` | `true`: messages from the other side wait for your `/pairwire:accept` |
| | `PAIRWIRE_HOME` | `~/.pairwire` | State directory |
| | `PAIRWIRE_LOG` | `info` | Log level (logs never contain messages or secrets) |

Apps started from the Dock or Start menu (the Claude desktop app, the Codex app, Cursor) don't
see variables from your shell profile, so put settings in `config.json` for them.

`pairwire doctor` checks Node, config, permissions and relay reachability, and
`pairwire purge` deletes ended rooms' transcripts. Run them with `npx pairwire doctor` once
the npm package is published, or from a checkout as
`node plugins/claude-code/dist/pairwire.mjs doctor`.

## Run your own relay

The hosted relay is the default. To use your own, set `PAIRWIRE_RELAY` (or `relay` in
`config.json`) on the side that **starts** rooms. Its share strings carry the relay's
address (`pw1_…@relay.example.com`), so the joining side needs no setup and is told which
relay the room uses. Messages stay end-to-end encrypted whoever runs the relay.

**Cloudflare** (free plan is enough): deploy `packages/relay-worker` with

```
git clone https://github.com/tlezhava/pairwire && cd pairwire
npm ci
cd packages/relay-worker && npx wrangler deploy
```

or with the button (once the repository is public):

[![Deploy to Cloudflare](https://deploy.workers.cloudflare.com/button)](https://deploy.workers.cloudflare.com/?url=https://github.com/tlezhava/pairwire/tree/main/packages/relay-worker)

**Docker**, anywhere. Each release publishes the image to GHCR:

```
docker run -d -p 8787:8787 ghcr.io/tlezhava/pairwire-relay
```

Or build it from a checkout:

```
docker build -f packages/relay-node/Dockerfile -t pairwire-relay .
docker run -d -p 8787:8787 pairwire-relay
```

By default the relay keeps rooms in memory, so a restart or upgrade ends every room. To
keep them, give it a volume at `/data` and a SQLite file there:

```
docker run -d -p 8787:8787 -v pairwire-relay:/data \
  -e PAIRWIRE_RELAY_STATE=sqlite:/data/relay.db pairwire-relay
```

The file holds room ids, member tokens and encrypted frames waiting for an offline member,
never message text. Outside Docker this needs Node 22.13 or later (Node 22 prints one
`ExperimentalWarning` for `node:sqlite`; Node 24 doesn't); without it the relay refuses to
start rather than silently keeping state in memory.

The relay caps its resources as a whole; change the defaults with these variables (`0`
turns a cap off, an invalid value stops the relay at startup):

| Variable | Default | What it caps |
|---|---|---|
| `PAIRWIRE_RELAY_MAX_SOCKETS` | 1024 | open connections (beyond it: HTTP 503) |
| `PAIRWIRE_RELAY_MAX_SOCKETS_PER_ADDRESS` | 0 (off) | open connections from one client address (HTTP 503) |
| `PAIRWIRE_RELAY_MAX_ROOMS` | 50000 | rooms the relay holds; at the cap a new room replaces the oldest ended one, or gets HTTP 503 |
| `PAIRWIRE_RELAY_MAX_BUFFERED_MIB` | 256 | encrypted frames waiting for offline members, all rooms together (`buffer_full`) |
| `PAIRWIRE_RELAY_TRUST_PROXY` | unset | `1`: count addresses from the proxy's `X-Forwarded-For` |

Behind a proxy every connection comes from the proxy's address, so the per-address cap
only makes sense with `PAIRWIRE_RELAY_TRUST_PROXY=1`, and only when the proxy sets
`X-Forwarded-For` (Caddy does) and clients can't reach the relay around it. A client that
stops reading what the relay sends is disconnected once 2 MiB are waiting for it.

Put TLS in front of it, for example with Caddy:

```
relay.example.com {
	reverse_proxy localhost:8787
}
```

Details: [`specs/03-relay.md`](specs/03-relay.md).

## Development

pairwire is built spec-first: the specs in [`specs/`](specs/) are the source of truth, and
[`CLAUDE.md`](CLAUDE.md) explains the workflow.

```
npm install
npm test               # unit and integration tests
npm run test:e2e       # two real clients against a local relay
npm run lint
npm run build:plugin   # rebuild plugins/claude-code/dist (committed)
```

Trying two sessions on one machine: give the second one its own state directory, e.g.
`PAIRWIRE_HOME=~/.pairwire-b claude`, since one state directory holds one side of a room.

## License

[MIT](LICENSE)
