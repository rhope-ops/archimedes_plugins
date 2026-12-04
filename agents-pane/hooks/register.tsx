import { atom, read, update } from 'claude-code'
import type { EngineInterface, Register } from 'claude-code'

import type { AgentSnap, DiffLine, FileEntry, Ledger, LaneInfo, LiveTurn, Metrics, SkillLoad } from '../types'
import { diff, lineOf } from './diff'
import { COMMIT, DIFF, READS, READ_CAP, ROLES, ROLE_HEX, ROLE_NAMED, SPLIT_MIN_COLUMNS, WRITES, change, changeMark, commit, elideLeft, fileKind, fileTree, splitRows, roleOf, splitPath, shortPath, touch, typeLabel, utf8Bytes } from './files'
import type { Role } from './files'
import { KEEP_SESSION, NO_LANE, capLanes, addSkill, baselineOf, briefOf, changedSince, cleanTurns, fitOf, fitSheet, fixRounds, withFit, isCacheBreak, isOverP90, num, pushTurn, recordOf, skillLoad, verdictOf, verdictText } from './metrics'
import { addUsage, costRecord, isSafeId, limitsOf, since, snapOf, splitCells, splitTotal, sync, tokensText, usdText } from './pricing'

const PANE = 'agents-pane'
// Moves the run times of running agents while the pane is open.
const tick = atom({ plugin: 'agents-pane', key: 'tick' } as const, 0)
// Every subagent of the session, also after Claude Code drops it from its own list.
const EMPTY: Ledger = {
  sessionId: '',
  types: [],
  order: [],
  agents: {},
  main: { input: 0, output: 0, cacheRead: 0, cacheWrite: 0 },
  mainTurns: 0,
  sessionUsd: null,
  limits: [],
  limitsAt: null,
}
const ledger = atom({ plugin: 'agents-pane', key: 'ledger' } as const, EMPTY, { shape: 'ledger-4' })
// Files the agents read and changed in this session, with capped diff hunks. Change the tag when
// FileEntry's fields change: it declines older stored values.
const files = atom({ plugin: 'agents-pane', key: 'files' } as const, [], { shape: 'files-3' })
const hiddenRoles = atom({ plugin: 'agents-pane', key: 'hiddenRoles' } as const, [])
const openFile = atom({ plugin: 'agents-pane', key: 'openFile' } as const, '')
// The session-wide files card: open or closed (closed at first), and the path whose diff is open in it.
const filesOpen = atom({ plugin: 'agents-pane', key: 'filesOpen' } as const, false)
// The "Token detail" toggle of the session block, and the lanes whose file rows are open.
const tokenOpen = atom({ plugin: 'agents-pane', key: 'tokenOpen' } as const, false)
const laneFilesOpen = atom({ plugin: 'agents-pane', key: 'laneFilesOpen' } as const, [])
const cardFile = atom({ plugin: 'agents-pane', key: 'cardFile' } as const, '')
// The learning view: this session's turns, the turn that runs now and each lane's extra data (brief, review
// verdict, skills). Change the tag when Metrics' fields change.
const EMPTY_METRICS: Metrics = { sessionId: '', turns: [], live: null, lanes: {}, mainModel: '' }
const metrics = atom({ plugin: 'agents-pane', key: 'metrics' } as const, EMPTY_METRICS, { shape: 'metrics-1' })
// The finished turns of all sessions (newest 200), a mirror of the store key below.
const history = atom({ plugin: 'agents-pane', key: 'history' } as const, [], { shape: 'history-1' })
const HISTORY_KEY = 'turn-history'
const AMBER = 'warning'
const TITLE = 'Agents & files'

// Change the live turn, if one runs. A no-op between turns.
async function live($: EngineInterface, fn: (t: LiveTurn) => LiveTurn): Promise<void> {
  await update($, metrics, m => (m.live === null ? m : { ...m, live: fn(m.live) }))
}

// Change one lane's extra data ('main' for the main conversation).
async function lane($: EngineInterface, id: string, fn: (l: LaneInfo) => LaneInfo): Promise<void> {
  await update($, metrics, m => ({ ...m, lanes: capLanes({ ...m.lanes, [id]: fn(m.lanes[id] ?? NO_LANE) }) }))
}

// Start the ledger over when the session id changed (/clear). The first id seen is adopted.
// Resolves the id, so a caller can drop a reading taken under another session.
async function ensureSession($: EngineInterface): Promise<string> {
  const id = await $.session.id()
  const l = await read($, ledger)
  if (l.sessionId === id) return id
  await update($, ledger, current =>
    current.sessionId === id ? current : current.sessionId === '' ? { ...current, sessionId: id } : { ...EMPTY, sessionId: id },
  )
  return id
}

// True when a reading taken under session `id` still belongs to the ledger ('' = the id is unknown).
const isSameSession = (l: Ledger, id: string) => id === '' || l.sessionId === '' || l.sessionId === id

const STATUS: Record<string, { icon: string; color: string; word: string }> = {
  pending: { icon: '○', color: 'inactive', word: 'waiting to start' },
  running: { icon: '●', color: 'suggestion', word: 'running' },
  waiting: { icon: '◔', color: 'suggestion', word: 'waiting' },
  idle: { icon: '◌', color: 'inactive', word: 'idle' },
  completed: { icon: '✓', color: 'success', word: 'done' },
  failed: { icon: '✕', color: 'error', word: 'failed' },
  killed: { icon: '■', color: 'inactive', word: 'stopped' },
  // Left Claude Code's list while it ran, with no last reading.
  ended: { icon: '✓', color: 'inactive', word: 'ended' },
}
const LIVE = ['running', 'waiting', 'pending']

// The order of /usage readings in this copy of the module: `seq` counts readings in, `applied` is the newest
// one written. After a hot reload both start over together, so the order stays consistent.
const reads = { seq: 0, applied: 0 }

// Read the live list and fold it into the ledger. Writes only when something changed.
async function refresh($: EngineInterface): Promise<void> {
  const id = await ensureSession($).catch(() => '')
  // Without the session id a reading cannot be placed safely: skip it; the next one comes in 2 s.
  if (id === '') return
  const list = (await $.agent.list()).filter(a => a.kind === 'local_agent')
  const t = Date.now()
  const before = await read($, ledger)
  const after = sync(before, list.map(snapOf), t)
  // A reading taken before a /clear reset is dropped, so the old session's agents do not come back.
  if (after !== before) await update($, ledger, current => (isSameSession(current, id) ? sync(current, list.map(snapOf), t) : current))
  const usage = await $.session.usage()
  // The time of this reading: after it resolved, so an overlapping older reading compares as older.
  const readAt = Date.now()
  const usd = usage.cost?.usd ?? null
  // The /usage windows: the newest reading wins (they go down when a window resets), never an older one.
  // An empty list (off a subscription, or no response yet) keeps the earlier reading. An unchanged reading
  // renews its time at most once a minute, so limits_read_at stays close to now without a redraw every 2 s.
  // Readings are ordered by a counter taken once the reading is in, not by the wall clock, which can step back.
  const n = ++reads.seq
  const limits = limitsOf(usage.rateLimits)
  if (limits.length > 0) {
    await update($, ledger, current => {
      if (!isSameSession(current, id) || n < reads.applied) return current
      const isChanged = JSON.stringify(limits) !== JSON.stringify(current.limits)
      if (!isChanged && current.limitsAt !== null && Math.abs(readAt - current.limitsAt) < 60_000) return current
      reads.applied = Math.max(reads.applied, n)
      return { ...current, limits, limitsAt: readAt }
    })
  }
  // The /cost total only grows within a session: an older reading that lands late never lowers it.
  if (usd !== null && usd !== before.sessionUsd) {
    await update($, ledger, current =>
      isSameSession(current, id) && (current.sessionUsd === null || current.sessionUsd < usd) ? { ...current, sessionUsd: usd } : current,
    )
  }
}

function shortModel(id: string | null): string {
  if (!id) return '?'
  const m = /(fable|opus|sonnet|haiku)-(\d{1,2})(?:-(\d{1,2}))?(?!\d)/i.exec(id)
  return m ? `${m[1]?.toLowerCase()} ${m[2]}${m[3] ? `.${m[3]}` : ''}` : id
}

// Save the /cost record where the token-log Stop hook picks it up and pushes it with its rows.
// TOKEN_LOG=off turns it off, as it does the hook; TOKEN_LOG_HOME moves it, as it does the hook's files.
async function writeCost($: EngineInterface, seq: number): Promise<void> {
  if ((await $.env.get('TOKEN_LOG')) === 'off') return
  const home = (await $.env.get('HOME')) ?? ''
  const base = (await $.env.get('TOKEN_LOG_HOME')) || (home === '' ? '' : `${home}/.claude/token-log`)
  const id = await $.session.id()
  if (!base.startsWith('/') || !isSafeId(id)) return
  // Read the ledger now, inside the queue, so the last write holds the newest figures.
  const l = await read($, ledger)
  // Never write one session's figures under another session's id.
  if (l.sessionId !== '' && l.sessionId !== id) return
  const turns = (await read($, metrics)).turns
  const record = costRecord(l, id, Date.now(), turns)
  // A newer write is queued: it reads newer figures, so this one is skipped.
  if (seq !== writes.seq) return
  await $.fs.write(`${base}/cost/${id}.json`, `${JSON.stringify(record, null, 1)}\n`)
}

// One write at a time, the newest only. A write that is already under way when a newer one starts may still
// land after it (a slow disk); the next turn's write corrects that.
const writes: { last: Promise<void>; seq: number } = { last: Promise.resolve(), seq: 0 }
function saveCost($: EngineInterface): void {
  const seq = ++writes.seq
  writes.last = writes.last.then(() => writeCost($, seq)).catch(() => {})
}

function failed(result: unknown): boolean {
  const r = result as { deny?: string; isError?: boolean }
  return r.deny !== undefined || r.isError === true
}

// The file's text before a change, capped; '' when it does not exist yet; null when too long to diff.
async function before($: EngineInterface, path: string): Promise<string | null> {
  try {
    const text = await $.fs.read(path, { length: READ_CAP })
    // A read stops at READ_CAP bytes: a text that long may be cut, so it gets no diff.
    return utf8Bytes(text) >= READ_CAP - 4 ? null : text
  } catch {
    return ''
  }
}

type Change = { lines: DiffLine[]; cut: number; add: number; del: number } | null

// The diff of one file tool call, from its input and the file's text before it ran.
function changeOf(tool: string, args: Record<string, unknown>, old: string | null): Change {
  const str = (v: unknown) => (typeof v === 'string' ? v : '')
  if (tool === 'Edit') {
    const d = diff(str(args.old_string), str(args.new_string), old === null ? null : lineOf(old, str(args.old_string)))
    return d
  }
  if (tool === 'Write' && old !== null) return diff(old, str(args.content), 1)
  return null
}

// The diffs of a MultiEdit's edits, in order. Each edit is applied to the text before the next one is found,
// as MultiEdit does (first match), so each hunk's numbers are those of the file at that step.
function multiChanges(edits: readonly Record<string, unknown>[], old: string | null): Change[] {
  const str = (v: unknown) => (typeof v === 'string' ? v : '')
  let text = old
  return edits.map(raw => {
    const from = str(raw.old_string)
    const to = str(raw.new_string)
    const d = diff(from, to, text === null ? null : lineOf(text, from))
    if (text !== null) {
      const at = text.indexOf(from)
      text = text === '' && from === '' ? to : at < 0 || from === '' ? null : raw.replace_all === true ? text.split(from).join(to) : text.slice(0, at) + to + text.slice(at + from.length)
    }
    return d
  })
}

// The most hunks one MultiEdit adds; more edits are joined into one hunk (40 lines, the rest counted as cut).
const MULTI_HUNKS = 5
function joined(cs: readonly Change[]): Change {
  const lines = cs.flatMap(c => c?.lines ?? [])
  const cut = cs.reduce((n, c) => n + (c?.cut ?? 0), 0)
  return { lines: lines.slice(0, 40), cut: cut + Math.max(0, lines.length - 40), add: cs.reduce((n, c) => n + (c?.add ?? 0), 0), del: cs.reduce((n, c) => n + (c?.del ?? 0), 0) }
}

// Record a file tool call around its run: active while it runs, then read or changed with its diff.
async function trackFile($: EngineInterface, tool: string, args: Record<string, unknown>, path: string, agent: string, ran: unknown): Promise<void> {
  const t = Date.now()
  if (failed(ran) || READS.has(tool)) {
    pending.delete(path + '\u0000' + agent)
    await update($, files, list => touch(list, path, agent, t, false))
    return
  }
  const old = pending.get(path + '\u0000' + agent) ?? null
  pending.delete(path + '\u0000' + agent)
  // A MultiEdit is one hunk per edit, each numbered against the text the edits before it left, so the
  // line numbers (and the right side of the side-by-side view) match the file after each step.
  const edits = tool === 'MultiEdit' && Array.isArray(args.edits) ? multiChanges(args.edits as Record<string, unknown>[], old) : null
  // Past MULTI_HUNKS edits, one joined hunk, so a large MultiEdit cannot push the file's other hunks out of the cap.
  const all = edits === null ? [changeOf(tool, args, old)] : edits.length > MULTI_HUNKS ? [joined(edits)] : edits
  await update($, files, list =>
    all.reduce((acc, c) => change(acc, path, agent, t, c === null ? null : { lines: c.lines, cut: c.cut }, c?.add ?? 0, c?.del ?? 0), list),
  )
}

// File text read before a change runs, by path and agent, until the change ends.
const pending = new Map<string, string | null>()

async function startFile($: EngineInterface, tool: string, path: string, agent: string): Promise<void> {
  const t = Date.now()
  if (tool === 'Edit' || tool === 'MultiEdit' || tool === 'Write') pending.set(path + '\u0000' + agent, await before($, path))
  await update($, files, list => touch(list, path, agent, t, true))
}

const runMs = (a: AgentSnap, now: number) => Math.max(0, (a.endTime ?? now) - a.startTime)

export const register: Register = on => {
  let isOpened = false
  let ticker: { cancel: () => void } | undefined
  let cwd = ''

  on('session.start', async ($, e, next) => {
    cwd = e.cwd
    try {
      const saved = cleanTurns(await $.store.get(HISTORY_KEY))
      await update($, history, () => saved)
    } catch {}
    await $.command.register({ name: 'agents-pane', description: 'Open the agents and files pane' })
    await $.command.register({ name: 'model-fit', description: 'Show the model-fit grading sheet of your newest 20 turns' })
    ticker?.cancel()
    ticker = await $.clock.every(2000, async () => {
      try {
        await refresh($)
        const l = await read($, ledger)
        if (Object.values(l.agents).some(a => LIVE.includes(a.status))) await update($, tick, n => n + 1)
      } catch {}
    })
    return next(e)
  })

  on('command.run', { command: 'agents-pane' }, async $ => {
    await refresh($).catch(() => {})
    await $.ui.open({ id: PANE, title: TITLE })
    return { text: 'Agents & files pane opened. Costs are Claude Code estimates, the same as /cost.' }
  })

  on('command.run', { command: 'model-fit' }, async $ => ({ text: fitSheet(await read($, history)) }))

  // Open the pane at the first spawn, then keep the ledger current on each change.
  on('agent.spawn', async ($, e, next) => {
    // Counted when it starts, so a spawn that runs to its end before it answers still counts in its turn.
    // The number of the turn it is spawned in: its fix rounds are that turn's.
    const turnNo = (await read($, metrics).catch(() => EMPTY_METRICS)).turns.length + 1
    try {
      const isReviewer = roleOf(e.subagentType) === 'reviewer'
      await live($, t => ({ ...t, subs: t.subs + 1, reviewers: t.reviewers + (isReviewer ? 1 : 0) }))
    } catch {}
    const result = await next(e)
    try {
      const id = result.agentId
      if (typeof id === 'string' && id !== '') {
        const brief = briefOf(typeof e.prompt === 'string' ? e.prompt : '')
        await lane($, id, l => ({ ...l, brief, type: e.subagentType ?? l.type, turn: turnNo }))
      }
    } catch {}
    try {
      if (!isOpened) {
        isOpened = true
        $.ui.open({ id: PANE, title: TITLE }).catch(() => {})
      }
      await refresh($)
    } catch {}
    return result
  })

  // Files: each read and change, by agent, with a diff of each change. Observe only: a failure here
  // never stops the tool.
  on('tool.call', async ($, e, next) => {
    const args = e as unknown as Record<string, unknown>
    const raw = args.file_path ?? args.notebook_path
    const path = typeof raw === 'string' ? raw : ''
    const isFile = path !== '' && (READS.has(e.tool) || WRITES.has(e.tool))
    const agent = e.agentId ?? 'main'
    if (isFile) {
      try {
        if (!isOpened) {
          isOpened = true
          $.ui.open({ id: PANE, title: TITLE }).catch(() => {})
        }
        await startFile($, e.tool, path, agent)
      } catch {}
    }
    const ran = await next(e)
    try {
      if (isFile) await trackFile($, e.tool, args, path, agent, ran)
      if (!failed(ran)) {
        const sk = skillLoad(e.tool, args)
        if (sk !== null) {
          await live($, t => ({ ...t, skills: addSkill(t.skills, sk) }))
          await lane($, e.agentId ?? 'main', l => ({ ...l, skills: addSkill(l.skills, sk) }))
        }
      }
      const command = e.tool === 'Bash' && typeof args.command === 'string' ? args.command.trim() : ''
      if (command !== '' && !failed(ran) && COMMIT.test(command)) await update($, files, list => commit(list))
    } catch {}
    return ran
  })

  on('turn.start', async ($, e, next) => {
    await refresh($).catch(() => {})
    if (e.agentId === undefined) {
      try {
        const id = await $.session.id().catch(() => '')
        const startUsd = (await read($, ledger)).sessionUsd
        const fresh: LiveTurn = { startedAt: Date.now(), startUsd, calls: 0, out: 0, subs: 0, reviewers: 0, breaks: 0, skills: [] }
        // A new session id (/clear) starts the session's turns and lanes over.
        await update($, metrics, m => ({ ...(id !== '' && m.sessionId !== id ? EMPTY_METRICS : m), sessionId: id !== '' ? id : m.sessionId, live: fresh }))
      } catch {}
    }
    return next(e)
  })

  // Each model reply of the main conversation and of every subagent: one call, its output tokens, a cache break.
  on('turn.step', async function* ($, e, next) {
    const response = yield* next(e)
    try {
      // The main conversation's model, for its lane.
      if (e.agentId === undefined && typeof e.model === 'string' && e.model !== '') {
        const model = e.model
        await update($, metrics, m => (m.mainModel === model ? m : { ...m, mainModel: model }))
      }
    } catch {}
    try {
      const u = response.usage
      if (u !== null && u !== undefined) {
        const out = typeof u.output_tokens === 'number' ? u.output_tokens : 0
        const isBreak = isCacheBreak(u)
        await live($, t => ({ ...t, calls: t.calls + 1, out: t.out + out, breaks: t.breaks + (isBreak ? 1 : 0) }))
      }
    } catch {}
    return response
  })

  on('turn.complete', async ($, e, next) => {
    const result = await next(e)
    try {
      // A turn with no usage (interrupted, or ended by an API error) adds no tokens and no turn.
      if (e.agentId === undefined && e.usage !== undefined) {
        const u = e.usage
        await ensureSession($).catch(() => {})
        await update($, ledger, l => ({ ...l, main: addUsage(l.main, u), mainTurns: l.mainTurns + 1 }))
      }
    } catch {}
    // Each step on its own: a failed refresh must not stop this turn's record.
    await refresh($).catch(() => {})
    try {
      if (e.agentId !== undefined) {
        // A subagent's last text: a review counts its MAJOR and MINOR lines.
        // Only a reviewer lane has a verdict: a worker's text never sets it.
        const type = (await read($, ledger)).agents[e.agentId]?.type ?? (await read($, metrics)).lanes[e.agentId]?.type ?? ''
        if (roleOf(type) === 'reviewer' && typeof e.answer === 'string' && e.answer !== '') {
          const v = verdictOf(e.answer)
          await lane($, e.agentId, l => ({ ...l, major: v.major, minor: v.minor }))
        }
      } else {
        const m = await read($, metrics)
        if (m.live !== null) {
          const changed = changedSince(await read($, files), m.live.startedAt)
          const base = recordOf(m.live, e.durationMs, (await read($, ledger)).sessionUsd, Date.now())
          // Only a turn that ended with an answer is graded: a stopped turn's size says nothing about the task.
          const rec = e.reason === 'answer' ? withFit(base, m.mainModel, changed) : base
          const fix = fixRounds(m.live.reviewers)
          await update($, metrics, cur => ({ ...cur, live: null, turns: [...cur.turns, { ...rec, n: (cur.turns[cur.turns.length - 1]?.n ?? 0) + 1, fix }].slice(-KEEP_SESSION) }))
          const list = pushTurn(await read($, history), rec)
          await update($, history, () => list)
          await $.store.set(HISTORY_KEY, list)
        }
      }
    } catch {}
    // From a timer, so the turn end never waits for the disk. The token-log hook reads the file when it
    // pushes, in the background, so this turn's figures are there in time.
    try {
      await $.clock.after(1, async () => saveCost($))
    } catch {}
    return result
  })

  // The last turn's timer can be lost when the session ends right after it: write once more, directly.
  on('session.end', async ($, e, next) => {
    try {
      saveCost($)
      await writes.last
    } catch {}
    return next(e)
  })

  on('ui.render', { component: 'Pane', requestId: PANE }, async ($, e) => {
    await read($, tick)
    const l = await read($, ledger)
    const { Box, Button, Code, Text } = $.ui.resolve(e)
    // Two columns of code (old | new) when the pane is wide; else one unified column.
    const isSplit = e.surface !== 'terminal' && (e.props.bodyColumns ?? 0) >= SPLIT_MIN_COLUMNS
    const now = Date.now()
    const isTerminal = e.surface === 'terminal'
    // Colors by role (worker, reviewer, explore), fixed: the same role has the same color everywhere.
    const colorOf = (type: string) => (isTerminal ? ROLE_NAMED : ROLE_HEX)[roleOf(type)]
    const roleColor = (r: Role) => (isTerminal ? ROLE_NAMED : ROLE_HEX)[r]
    const all = l.order.map(id => l.agents[id]).filter((a): a is AgentSnap => a !== undefined)
    const fileList = await read($, files)
    const hidden = new Set(await read($, hiddenRoles))
    const open = await read($, openFile)
    const isCardOpen = await read($, filesOpen)
    const cardKey = await read($, cardFile)
    const met = await read($, metrics)
    const stored = await read($, history)
    const isTokOpen = await read($, tokenOpen)
    const openLanes = new Set(await read($, laneFilesOpen))

    // ---- Numbers used by several sections. ----
    // The main cost is the session's /cost total less the subagents', so it also holds mods' own model calls.
    const subUsd = all.reduce((n, a) => n + (a.usd ?? 0), 0)
    const subTokens = all.reduce((n, a) => n + splitTotal(a.tokens), 0)
    const mainTokens = splitTotal(l.main)
    const mainUsd = l.sessionUsd === null ? undefined : Math.max(0, l.sessionUsd - subUsd)
    // The plan's limits, as /usage shows them (whole account). Rounded down, so 99.5% never shows as 100%.
    const WINDOW: Record<string, string> = { five_hour: '5h', seven_day: '7d', spend_limit: 'spend' }
    const limitsLine =
      l.limits.length === 0 ? '' : `plan limits ${l.limits.map(x => `${WINDOW[x.kind] ?? x.kind} ${Math.floor(x.percentUsed)}%`).join(' · ')}`
    const base = baselineOf(stored)
    const liveT = met.live
    const usdNow = (start: number | null) => (start === null || l.sessionUsd === null ? null : Math.max(0, l.sessionUsd - start))
    const thisTurn = liveT
      ? { calls: liveT.calls, out: liveT.out, usd: usdNow(liveT.startUsd), fix: fixRounds(liveT.reviewers) }
      : met.turns.length > 0
        ? { ...(met.turns[met.turns.length - 1] as Metrics['turns'][number]) }
        : null
    const usdCell = (x: number | null) => (x === null ? 'n/a' : usdText(x))
    // The model-fit grade of the last finished turn: a running turn is still growing, so it gets none. A heuristic.
    const lastT = met.turns[met.turns.length - 1]
    const fit =
      lastT !== undefined && lastT.model !== undefined
        ? fitOf(lastT.model, { calls: lastT.calls, out: lastT.out, subs: lastT.subs, changed: lastT.changed ?? 0 })
        : null
    const dash = (x: number | null | undefined, f: (n: number) => string) => (x === null || x === undefined ? '–' : f(x))

    // ---- 1. THIS TURN: each number next to the median and p90 of your stored turns, with one status word. ----
    const cell = (key: string, text: string, props: Record<string, string | boolean> = {}) => (
      <Box key={key} width={8} flexShrink={0} justifyContent="flex-end">
        <Text tabular wrap="clip" {...props}>
          {text}
        </Text>
      </Box>
    )
    // The status word: "normal" in the ok color, "above p90" in amber; none when there is no p90 or no number.
    const statusCell = (isOver: boolean | null) => (
      <Box key="st" width={11} flexShrink={0} justifyContent="flex-end">
        {isOver === null ? null : isOver ? (
          <Text size="caption" color={AMBER} {...(isTerminal ? {} : { backgroundColor: '#e0a03022' })} wrap="clip">
            above p90
          </Text>
        ) : (
          <Text size="caption" color="success" wrap="clip">
            normal
          </Text>
        )}
      </Box>
    )
    const turnRow = (key: string, label: string, now: string, med: string, p90: string, isOver: boolean | null) => (
      <Box key={key} flexDirection="row" flexWrap="nowrap">
        <Box flexGrow={1} flexShrink={1} minWidth={0}>
          <Text dimColor size="footnote" wrap="end" maxLines={1}>
            {label}
          </Text>
        </Box>
        {cell('n', now, isOver === true ? { color: AMBER, weight: 'semibold' } : { weight: 'semibold' })}
        {cell('m', med, { dimColor: true })}
        {cell('p', p90, { dimColor: true })}
        {statusCell(isOver)}
      </Box>
    )
    const overOf = (v: number | null | undefined, p90: number | null) => (v === null || v === undefined || p90 === null ? null : v > p90)
    const sub = base.source === 'seed' ? base.label : `vs. your last ${base.turns} turns`
    const thisTurnBlock = (
      <Box key="this-turn" flexDirection="column" paddingX={1}>
        <Box flexDirection="row" flexWrap="nowrap" columnGap={1}>
          <Text dimColor size="caption" weight="semibold" wrap="clip">
            THIS TURN
          </Text>
          <Text dimColor size="caption" wrap="end" maxLines={1}>
            {sub}
          </Text>
        </Box>
        {turnRow('h', '', 'now', 'median', 'p90', null)}
        {turnRow('calls', 'API calls', dash(thisTurn?.calls, num), num(base.calls.median), num(base.calls.p90), overOf(thisTurn?.calls, base.calls.p90))}
        {turnRow('out', 'output tokens', dash(thisTurn?.out, tokensText), base.out.median === null ? 'n/a' : tokensText(base.out.median), base.out.p90 === null ? 'n/a' : tokensText(base.out.p90), overOf(thisTurn?.out, base.out.p90))}
        {turnRow('usd', 'cost', thisTurn === null ? '–' : usdCell(thisTurn.usd), usdCell(base.usd.median), usdCell(base.usd.p90), overOf(thisTurn?.usd, base.usd.p90))}
        {fit !== null && (
          <Box key="fit" flexDirection="row" flexWrap="nowrap">
            <Box flexGrow={1} flexShrink={1} minWidth={0} flexDirection="row" flexWrap="nowrap" columnGap={1}>
              <Text dimColor size="footnote" wrap="clip">
                {liveT ? 'model fit (last turn)' : 'model fit'}
              </Text>
              <Text size="footnote" weight="semibold" wrap="end" maxLines={1} {...(fit.verdict === 'fits' ? {} : { color: AMBER })}>
                {fit.text}
              </Text>
            </Box>
            <Box key="st" width={11} flexShrink={0} justifyContent="flex-end">
              {fit.verdict === 'fits' ? (
                <Text size="caption" color="success" wrap="clip">
                  fits
                </Text>
              ) : (
                <Text size="caption" color={AMBER} {...(isTerminal ? {} : { backgroundColor: '#e0a03022' })} wrap="clip">
                  {fit.verdict === 'over' ? 'go lighter' : 'go heavier'}
                </Text>
              )}
            </Box>
          </Box>
        )}
      </Box>
    )

    // ---- 5. TURN HISTORY: one row per turn of this session; amber over p90 in calls or output tokens. ----
    const histRows = [
      ...met.turns.map(t => ({ key: `n${t.n}`, n: String(t.n), ms: t.ms, calls: t.calls, out: t.out, usd: t.usd, breaks: t.breaks })),
      ...(liveT ? [{ key: 'live', n: `${met.turns.length + 1}●`, ms: Math.max(0, now - liveT.startedAt), calls: liveT.calls, out: liveT.out, usd: usdNow(liveT.startUsd), breaks: liveT.breaks }] : []),
    ].slice(-30)
    // Column widths: on desktop the # column takes the free width, so the numbers end at the right edge like
    // THIS TURN; the terminal keeps its fixed widths as before (39 cells: a 40-column pane cuts 1 cell).
    const histCol = (isFirst: boolean) =>
      isTerminal ? { flexShrink: 0, width: isFirst ? 4 : 7 } : isFirst ? { flexGrow: 1, flexShrink: 1, minWidth: 4 } : { flexShrink: 0, width: 8 }
    const historyBlock = (
      <Box key="history" flexDirection="column" paddingX={1}>
        <Text dimColor size="caption" weight="semibold">
          TURNS · this session
        </Text>
        {histRows.length === 0 ? (
          <Text dimColor size="footnote">
            No turn finished yet.
          </Text>
        ) : (
          <Box flexDirection="row" flexWrap="nowrap">
            {['#', 'time', 'calls', 'out', '~$', 'breaks'].map(name => (
              <Box key={name} {...histCol(name === '#')} justifyContent={name === '#' ? 'flex-start' : 'flex-end'}>
                <Text dimColor size="caption" wrap="clip">
                  {name}
                </Text>
              </Box>
            ))}
          </Box>
        )}
        {histRows.map(r => {
          const flag = isOverP90(r.calls, r.out, base)
          const col = flag ? { color: AMBER } : {}
          return (
            <Box key={r.key} flexDirection="row" flexWrap="nowrap">
              {[r.n, since(r.ms), String(r.calls), tokensText(r.out), r.usd === null ? '–' : usdText(r.usd), String(r.breaks)].map((v, i) => (
                <Box key={String(i)} {...histCol(i === 0)} justifyContent={i === 0 ? 'flex-start' : 'flex-end'}>
                  <Text tabular size="footnote" wrap="clip" {...col}>
                    {v}
                  </Text>
                </Box>
              ))}
            </Box>
          )
        })}
      </Box>
    )

    // ---- Lane parts: the verdict badge, fix rounds, and the skill chips. ----
    const AMBER_BG = '#e0a03022'
    const badgesOf = (key: string, id: string, type: string) => {
      const info = met.lanes[id]
      const isReviewer = roleOf(type) === 'reviewer'
      const parts: JSX.Element[] = []
      // A verdict only for a reviewer, and only when its VERDICT line was read.
      if (isReviewer && info !== undefined && info.major !== null) {
        const text = verdictText({ major: info.major, minor: info.minor })
        parts.push(
          info.major > 0 ? (
            <Text key="verdict" size="footnote" weight="bold" tabular color="error">
              {text}
            </Text>
          ) : (
            <Text key="verdict" size="footnote" tabular dimColor>
              {text}
            </Text>
          ),
        )
      }
      // Fix rounds: on a reviewer lane, when more than 1 reviewer ran in the turn.
      // It shows the count of the lane's own turn: the live turn's, or the stored turn's (nothing when unknown).
      const fix = info === undefined || info.turn === 0 ? 0 : liveT !== null && info.turn === met.turns.length + 1 ? fixRounds(liveT.reviewers) : (met.turns.find(t => t.n === info.turn)?.fix ?? 0)
      if (isReviewer && fix > 0) {
        parts.push(
          <Text key="fix" size="footnote" tabular dimColor>
            Fix rounds {fix}
          </Text>,
        )
      }
      for (const x of info?.skills ?? []) {
        parts.push(
          <Text key={`${x.name}-${x.method}`} size="footnote" {...(x.method === 'slice' ? { color: AMBER, ...(isTerminal ? {} : { backgroundColor: AMBER_BG }) } : { dimColor: true })}>
            {x.name} · {x.method}
          </Text>,
        )
      }
      return parts.length === 0 ? null : (
        <Box key={key} flexDirection="row" flexWrap="wrap" columnGap={1} rowGap={0}>
          {parts}
        </Box>
      )
    }

    // ---- Files: one row per file in each agent's lane; a press opens its diff under it. ----
    const GLYPH = { read: '○', changed: '●', committed: '✔' } as const
    const filesOf = (agent: string) =>
      fileList.filter(f => f.agents.includes(agent)).sort((x, y) => y.at - x.at)
    // `agent` null: the card, all hunks of the file from every agent.
    const diffRows = (f: FileEntry, agent: string | null) => {
      const hunks = f.hunks.filter(x => agent === null || x.agent === agent)
      if (hunks.length === 0) {
        return (
          <Box key={`d-${agent}-${f.path}`} paddingX={1}>
            <Text dimColor size="footnote" wrap="wrap">
              {(agent === null ? f.state : (f.by[agent]?.state ?? 'read')) === 'read' ? 'Read only. No changes.' : 'Changed. No line diff (the file is too long, or a notebook).'}
            </Text>
          </Box>
        )
      }
      let shown = 0
      return (
        <Box key={`d-${agent}-${f.path}`} flexDirection="column" overflow="hidden">
          {hunks.map((hk, hi) => {
            const first = hk.lines.find(x => x.n !== null)?.n
            const head = (
              <Box key={`h${hi}`} flexDirection="row" flexWrap="nowrap" columnGap={1} paddingX={1}>
                <Text color={roleColor(roleOf(hk.agent === 'main' ? 'main' : l.agents[hk.agent]?.type))}>■</Text>
                <Text dimColor size="caption" mono wrap="clip" maxLines={1}>
                  {first !== undefined && first !== null ? `line ${first}` : 'change'} · {since(Math.max(0, now - hk.at))} ago
                </Text>
              </Box>
            )
            // One line of code: syntax colors from the file's language; a word-marked line keeps its marks instead.
            const codeOf = (x: { kind: ' ' | '+' | '-'; text: string; mark?: [number, number] }) =>
              x.mark ? (
                [
                  <Text key="a" mono size="caption">{x.text.slice(0, x.mark[0])}</Text>,
                  <Text key="m" mono size="caption" backgroundColor={x.kind === '+' ? DIFF.addMark : DIFF.delMark}>{x.text.slice(x.mark[0], x.mark[1])}</Text>,
                  <Text key="z" mono size="caption">{x.text.slice(x.mark[1])}</Text>,
                ]
              ) : x.text === '' ? (
                <Text mono size="caption">{' '}</Text>
              ) : (
                <Code source={x.text} path={f.path} wrap="truncate-end" />
              )
            if (isSplit) {
              // Side by side: old on the left, new on the right, each with its own number gutter.
              const side = (key: string, x: { n: number | null; kind: ' ' | '+' | '-'; text: string; mark?: [number, number] } | null) => {
                const bg = x === null ? '#8a98ae14' : x.kind === '+' ? DIFF.addBg : x.kind === '-' ? DIFF.delBg : undefined
                return (
                  <Box key={key} flexDirection="row" flexWrap="nowrap" width="50%" flexShrink={1} minWidth={0} {...(bg ? { backgroundColor: bg } : {})}>
                    <Box width={5} flexShrink={0}>
                      <Text mono size="caption" dimColor wrap="clip">{x === null || x.n === null ? '' : String(x.n).padStart(4, ' ')}</Text>
                    </Box>
                    <Box flexDirection="row" flexWrap="nowrap" flexGrow={1} minWidth={0} overflow="hidden">
                      {x === null ? null : codeOf(x)}
                    </Box>
                  </Box>
                )
              }
              const pairs = splitRows(hk.lines)
                .filter(() => shown++ < 60)
                .map((r, li) => (
                  <Box key={`s${hi}-${li}`} flexDirection="row" flexWrap="nowrap">
                    {side('l', r.left)}
                    {side('r', r.right)}
                  </Box>
                ))
              return [head, ...pairs, ...(hk.cut > 0 ? [<Box key={`c${hi}`} paddingX={1}><Text dimColor size="caption">+{hk.cut} more lines</Text></Box>] : [])]
            }
            const rows = hk.lines
              .filter(() => shown++ < 60)
              .map((x, li) => {
                const bg = x.kind === '+' ? DIFF.addBg : x.kind === '-' ? DIFF.delBg : undefined
                const sign = x.kind === ' ' ? ' ' : x.kind
                const n = x.n === null ? '' : String(x.n)
                const text = isTerminal ? <Text mono size="caption">{x.text === '' ? ' ' : x.text}</Text> : codeOf(x)
                return (
                  <Box key={`l${hi}-${li}`} flexDirection="row" flexWrap="nowrap" {...(bg ? { backgroundColor: bg } : {})}>
                    <Box width={5} flexShrink={0}>
                      <Text mono size="caption" dimColor wrap="clip">{n.padStart(4, ' ')}</Text>
                    </Box>
                    <Box width={2} flexShrink={0}>
                      <Text mono size="caption" color={x.kind === '+' ? DIFF.addFg : x.kind === '-' ? DIFF.delFg : undefined} wrap="clip">{sign}</Text>
                    </Box>
                    <Box flexDirection="row" flexWrap="nowrap" flexGrow={1} minWidth={0}>
                      {text}
                    </Box>
                  </Box>
                )
              })
            return [head, ...rows, ...(hk.cut > 0 ? [<Box key={`c${hi}`} paddingX={1}><Text dimColor size="caption">+{hk.cut} more lines</Text></Box>] : [])]
          })}
        </Box>
      )
    }
    // A lane lists only the files its agent changed or committed.
    const changedOf = (agent: string) => filesOf(agent).filter(f => (f.by[agent]?.state ?? 'read') !== 'read')
    const fileRows = (agent: string, color: string) =>
      changedOf(agent).map(f => {
        const key = `${agent}|${f.path}`
        const isOpen = open === key
        // This agent's own part: its state, its counts, its tool on the file now.
        const m = f.by[agent] ?? { state: 'read' as const, add: 0, del: 0, isActive: false }
        const glyph = m.isActive ? '◐' : GLYPH[m.state]
        const counts = m.add + m.del > 0 ? [`+${m.add}`, `−${m.del}`] : m.state === 'read' ? ['read', ''] : ['', '']
        if (isTerminal) {
          return (
            <Text key={key} wrap="end" maxLines={1} {...(m.isActive ? { color } : { dimColor: m.state === 'read' })}>
              {glyph} {shortPath(f.path, cwd)} {counts.filter(c => c !== '').join(' ')}
            </Text>
          )
        }
        return (
          <Box key={key} flexDirection="column">
            <Button key={`f-${key}`} label={shortPath(f.path, cwd)} onPress={() => update($, openFile, v => (v === key ? '' : key))}>
              <Text color={m.isActive ? color : undefined} dimColor={!m.isActive}>
                {isOpen ? '▾ ' : `${glyph} `}
              </Text>
              <Text mono size="footnote" wrap="end" maxLines={1} {...(m.state === 'read' ? { dimColor: true } : {})}>
                {shortPath(f.path, cwd)}
              </Text>
              {counts[0] !== '' && (
                <Text mono size="footnote" tabular color={counts[0]?.startsWith('+') ? DIFF.addFg : undefined} dimColor={counts[0] === 'read'}>
                  {` ${counts[0]}`}
                </Text>
              )}
              {counts[1] !== '' && (
                <Text mono size="footnote" tabular color={DIFF.delFg}>
                  {` ${counts[1]}`}
                </Text>
              )}
            </Button>
            {isOpen && diffRows(f, agent)}
          </Box>
        )
      })

    // A lane's file rows are behind "N files ▸" (state kept per lane); the terminal has no buttons and shows them.
    // N counts the files the agent changed or committed, never the ones it only read.
    const changedCount = (agent: string) => changedOf(agent).length
    const fileWord = (n: number) => `${n} file${n === 1 ? '' : 's'}`
    const laneFiles = (id: string, color: string) => {
      const n = changedCount(id)
      // Nothing changed: nothing to list, so no toggle (the lane shows "0 files").
      if (n === 0) return null
      if (isTerminal) return fileRows(id, color)
      const isOpenLane = openLanes.has(id)
      return (
        <Box key={`lanefiles-${id}`} flexDirection="column">
          <Button key={`lf-${id}`} label={`${fileWord(n)} ${isOpenLane ? '▾' : '▸'}`} onPress={() => update($, laneFilesOpen, list => (list.includes(id) ? list.filter(x => x !== id) : [...list, id]))}>
            <Text dimColor size="footnote">{`${fileWord(n)} ${isOpenLane ? '▾' : '▸'}`}</Text>
          </Button>
          {isOpenLane && fileRows(id, color)}
        </Box>
      )
    }
    // The file count of a lane that changed nothing: plain text, no toggle.
    const zeroFiles = (id: string) => (changedCount(id) === 0 ? <Text key={`zero-${id}`} dimColor size="footnote">0 files</Text> : null)

    // ---- 3. FILES: the files card: every file changed in this session, closed at first; a row opens its diff. ----
    const changed = fileList.filter(f => f.state !== 'read').sort((x, y) => y.at - x.at)
    const sumAdd = changed.reduce((n, f) => n + f.add, 0)
    const sumDel = changed.reduce((n, f) => n + f.del, 0)
    const filesCard =
      changed.length === 0 ? null : (
        <Box key="files-card" flexDirection="column" paddingX={1}>
          {isTerminal ? (
            <Text key="fh" wrap="end" maxLines={1} weight="semibold">
              {changed.length} file{changed.length === 1 ? '' : 's'} changed +{sumAdd} −{sumDel}
            </Text>
          ) : (
            <Button key="fh" label={`${changed.length} file${changed.length === 1 ? '' : 's'} changed`} onPress={() => update($, filesOpen, v => !v)}>
              <Text weight="semibold">
                {changed.length} file{changed.length === 1 ? '' : 's'} changed
              </Text>
              <Text tabular color={DIFF.addFg}>{`  +${sumAdd}`}</Text>
              <Text tabular color={DIFF.delFg}>{`  −${sumDel}`}</Text>
              <Text dimColor>{isCardOpen ? '  ▴' : '  ▾'}</Text>
            </Button>
          )}
          {!isTerminal && isCardOpen &&
            // A tree: one row per folder, its files under it, each with A (added) or M (changed).
            fileTree(changed.map(f => ({ f, rel: shortPath(f.path, cwd) }))).map(g => (
              <Box key={`g-${g.dir}`} flexDirection="column">
                {g.dir !== '' && (
                  <Box key={`gd-${g.dir}`} flexDirection="row" flexWrap="nowrap" columnGap={1}>
                    <Text dimColor size="footnote">▾</Text>
                    <Text dimColor size="footnote" mono wrap="end" maxLines={1}>
                      {elideLeft(g.dir, 48)}
                    </Text>
                  </Box>
                )}
                {g.files.map(({ f, rel }) => {
                  const { name } = splitPath(rel)
                  const isShown = cardKey === f.path
                  const mark = changeMark(f)
                  return (
                    <Box key={`c-${f.path}`} flexDirection="column" paddingLeft={g.dir === '' ? 0 : 2}>
                      <Button key={`cb-${f.path}`} label={rel} onPress={() => update($, cardFile, v => (v === f.path ? '' : f.path))}>
                        <Text size="caption" weight="bold" mono color={mark === 'A' ? DIFF.addFg : undefined} dimColor={mark === 'M'}>{`${mark} `}</Text>
                        <Text size="caption" dimColor>{`${fileKind(f.path)} `}</Text>
                        <Text wrap="clip" weight={isShown ? 'semibold' : undefined}>{name}</Text>
                        <Text tabular size="footnote" color={DIFF.addFg}>{` +${f.add}`}</Text>
                        <Text tabular size="footnote" color={DIFF.delFg}>{` −${f.del}`}</Text>
                        {f.state === 'committed' && <Text size="footnote" dimColor>{' · committed'}</Text>}
                      </Button>
                      {isShown && diffRows(f, null)}
                    </Box>
                  )
                })}
              </Box>
            ))}
        </Box>
      )

    // ---- Role chips: press one to hide or show that role's lanes. ----
    const roleCount = (r: Role) => (r === 'main' ? 1 : all.filter(a => roleOf(a.type) === r).length)
    const chips = isTerminal ? null : (
      <Box key="chips" flexDirection="row" flexWrap="wrap" columnGap={1} rowGap={1} paddingX={1}>
        {ROLES.filter(r => roleCount(r) > 0).map(r => (
          <Button
            key={`role-${r}`}
            label={`${hidden.has(r) ? 'Show' : 'Hide'} ${r}`}
            onPress={() => update($, hiddenRoles, list => (list.includes(r) ? list.filter(x => x !== r) : [...list, r]))}
          >
            <Text color={roleColor(r)} dimColor={hidden.has(r)}>■ </Text>
            <Text size="footnote" dimColor={hidden.has(r)} strikethrough={hidden.has(r)}>
              {r} {roleCount(r)}
            </Text>
          </Button>
        ))}
      </Box>
    )

    // ---- 2. AGENTS: a lane per agent. Line 1: status, role, title, cost. Line 2: model, time, tokens. Line 3: brief.
    //      Line 4: verdict badge and skill chips. Then the files toggle. ----
    const sp = (t: AgentSnap['tokens']) => (
      <Text key="tok" size="footnote" tabular wrap="end" maxLines={1}>
        <Text weight="semibold">{tokensText(t.input + t.output + t.cacheRead + t.cacheWrite)} tok</Text>
        <Text dimColor> · in </Text>
        {tokensText(t.input)}
        <Text dimColor> · out </Text>
        {tokensText(t.output)}
        <Text dimColor> · cache read </Text>
        {tokensText(t.cacheRead)}
        <Text dimColor> · write </Text>
        {tokensText(t.cacheWrite)}
      </Text>
    )
    // The status icon in a fixed-width slot, so a ● that turns into a ✓ does not move the role and the title
    // (one cell in the terminal, where each glyph is one cell).
    const statusSlot = (color: string, icon: string) => (
      <Box key="status" width={isTerminal ? 1 : 2} flexShrink={0} justifyContent="center">
        <Text color={color} wrap="clip">
          {icon}
        </Text>
      </Box>
    )
    const mainLane = hidden.has('main') ? null : (
      <Box key="lane-main" flexDirection="column" borderStyle="round" borderDimColor paddingX={1}>
        <Box flexDirection="row" flexWrap="nowrap" columnGap={1}>
          {statusSlot(liveT ? 'suggestion' : 'success', liveT ? '●' : '✓')}
          <Text color={roleColor('main')} size="caption" weight="bold" wrap="clip">
            MAIN
          </Text>
          <Box flexGrow={1} flexShrink={1} minWidth={0}>
            <Text weight="semibold" wrap="end" maxLines={1}>
              Main conversation
            </Text>
          </Box>
          <Text weight="semibold" tabular wrap="clip">
            {usdText(mainUsd)}
          </Text>
        </Box>
        {/* Line 2: model · time · tokens, as in the other lanes. */}
        <Text dimColor size="footnote" tabular wrap="end" maxLines={1}>
          {[met.mainModel === '' ? '' : shortModel(met.mainModel), liveT ? since(Math.max(0, now - liveT.startedAt)) : met.turns.length > 0 ? since(met.turns[met.turns.length - 1]?.ms ?? 0) : '', `${tokensText(mainTokens)} tok`].filter(x => x !== '').join(' · ')}
        </Text>
        {isTerminal && (
          <Text dimColor size="footnote" tabular wrap="end" maxLines={1}>
            {fileWord(changedCount('main'))}
          </Text>
        )}
        {(isTerminal || isTokOpen) && sp(l.main)}
        {badgesOf('badges-main', 'main', 'main')}
        {!isTerminal && zeroFiles('main')}
        {laneFiles('main', roleColor('main'))}
      </Box>
    )

    const card = (a: AgentSnap) => {
      if (hidden.has(roleOf(a.type))) return null
      const st = STATUS[a.status] ?? { icon: '·', color: 'inactive', word: a.status }
      const isLive = LIVE.includes(a.status)
      const color = colorOf(a.type)
      const t = a.tokens
      const total = t.input + t.output + t.cacheRead + t.cacheWrite
      const label = (a.label.split('\n')[0] ?? '').trim()
      const info = met.lanes[a.id]
      return (
        <Box key={a.id} flexDirection="column" borderStyle="round" borderDimColor={!isLive} paddingX={1}>
          <Box flexDirection="row" flexWrap="nowrap" columnGap={1}>
            {statusSlot(st.color, st.icon)}
            <Text color={color} size="caption" weight="bold" wrap="clip">
              {roleOf(a.type).toUpperCase()}
            </Text>
            <Box flexGrow={1} flexShrink={1} minWidth={0}>
              <Text weight="semibold" wrap="end" maxLines={1}>
                {a.description}
              </Text>
            </Box>
            <Text weight="semibold" tabular wrap="clip">
              {usdText(a.usd ?? undefined)}
            </Text>
          </Box>
          <Box key="meta" flexDirection="row" flexWrap="nowrap" columnGap={1}>
            {/* Left-aligned, as in the main lane. What gives way on a narrow card: the type; the model, the
                time and the tokens stay whole. */}
            <Text dimColor size="footnote" tabular wrap="clip">
              {shortModel(a.model)} · {since(runMs(a, now))} · {tokensText(total)} tok
            </Text>
            <Box flexGrow={1} flexShrink={1} minWidth={0}>
              {typeLabel(a.type) !== '' && (
                <Text dimColor size="footnote" wrap="end" maxLines={1}>
                  · {typeLabel(a.type)}
                </Text>
              )}
            </Box>
          </Box>
          {/* One Text, so a narrow card ends the row with … instead of cutting a number. */}
          {(isTerminal || isTokOpen) && sp(t)}
          {info !== undefined && info.brief !== '' && (
            <Text key="brief" dimColor size="footnote" wrap="end" maxLines={2}>
              {info.brief}
            </Text>
          )}
          {isLive && label !== '' && label !== a.description && (
            <Text italic dimColor size="footnote" wrap="end" maxLines={1}>
              {label}
            </Text>
          )}
          {badgesOf(`badges-${a.id}`, a.id, a.type)}
          {isTerminal && (
            <Text dimColor size="footnote" tabular wrap="end" maxLines={1}>
              {fileWord(changedCount(a.id))}
            </Text>
          )}
          {!isTerminal && zeroFiles(a.id)}
          {laneFiles(a.id, color)}
        </Box>
      )
    }

    const live = all.filter(a => LIVE.includes(a.status)).sort((x, y) => y.startTime - x.startTime)
    const done = all.filter(a => !LIVE.includes(a.status)).sort((x, y) => (y.endTime ?? now) - (x.endTime ?? now))
    const count = (s: string) => all.filter(a => a.status === s).length
    const statusLine = [
      ...(count('running') ? [`${count('running')} running`] : []),
      ...(count('waiting') + count('pending') ? [`${count('waiting') + count('pending')} waiting`] : []),
      `${count('completed') + count('ended')} done`,
      ...(count('failed') ? [`${count('failed')} failed`] : []),
      ...(count('killed') + count('idle') ? [`${count('killed') + count('idle')} stopped`] : []),
    ].join(' · ')
    const agentsBlock = (
      <Box key="agents" flexDirection="column" rowGap={1}>
        <Box flexDirection="row" flexWrap="nowrap" columnGap={1} paddingX={1}>
          <Text dimColor size="caption" weight="semibold" wrap="clip">
            AGENTS
          </Text>
          {all.length > 0 && (
            <Text dimColor size="caption" tabular wrap="end" maxLines={1}>
              {statusLine}
            </Text>
          )}
        </Box>
        {chips}
        {mainLane}
        {live.map(card)}
        {done.map(card)}
        {all.length === 0 && (
          <Box flexDirection="column" paddingX={1} rowGap={1}>
            <Text weight="semibold">No subagents yet</Text>
            <Text dimColor size="footnote" wrap="wrap">
              Each subagent shows here as a lane in its role color, with its task, tokens, cost (the same estimate as
              /cost) and the files it reads and changes. Press a file to see its diff.
            </Text>
          </Box>
        )}
      </Box>
    )

    // ---- 4. SESSION: one total (the /cost estimate), its split, the cost-share bar, one footnote line. ----
    const sum = (f: (a: AgentSnap) => number) => all.reduce((n, a) => n + f(a), 0)
    const tok = {
      input: l.main.input + sum(a => a.tokens.input),
      output: l.main.output + sum(a => a.tokens.output),
      cacheRead: l.main.cacheRead + sum(a => a.tokens.cacheRead),
      cacheWrite: l.main.cacheWrite + sum(a => a.tokens.cacheWrite),
    }
    const tokens = tok.input + tok.output + tok.cacheRead + tok.cacheWrite
    const usd = sum(a => a.usd ?? 0)
    const hasCost = all.some(a => a.usd !== null)
    const isPartial = all.some(a => a.usd === null)
    const totalText = hasCost ? `${usdText(usd)}${isPartial ? '+' : ''}` : usdText(undefined)
    const agentMs = sum(a => runMs(a, now))
    const firstStart = all.length > 0 ? Math.min(...all.map(a => a.startTime)) : now
    const lastEnd = all.length > 0 ? Math.max(...all.map(a => a.endTime ?? now)) : now
    // The cost-share bar: main and each role of the subagents, by cost; by tokens before any cost exists.
    const useCost = l.sessionUsd !== null && hasCost && usd + (mainUsd ?? 0) > 0
    const segs = ROLES.map(r => {
      const of = r === 'main' ? [] : all.filter(a => roleOf(a.type) === r)
      const value = r === 'main' ? (useCost ? (mainUsd ?? 0) : mainTokens) : useCost ? of.reduce((n, a) => n + (a.usd ?? 0), 0) : of.reduce((n, a) => n + splitTotal(a.tokens), 0)
      return { role: r, value }
    }).filter(g => g.value > 0)
    const segTotal = segs.reduce((n, g) => n + g.value, 0)
    const shareOf = (g: { value: number }) => (segTotal > 0 ? g.value / segTotal : 0)
    const RUN = 300
    // One row of the session grid: a label and a value, two columns.
    const sessRow = (key: string, label: string | ReturnType<typeof Text>, cost: string, strong = false) => (
      <Box key={key} flexDirection="row" flexWrap="nowrap" columnGap={2}>
        <Box flexGrow={1} flexShrink={1} minWidth={0}>
          {typeof label === 'string' ? (
            <Text wrap="end" maxLines={1} {...(strong ? { weight: 'semibold' } : { dimColor: true })}>
              {label}
            </Text>
          ) : (
            label
          )}
        </Box>
        <Text tabular wrap="clip" {...(strong ? { weight: 'semibold' } : {})}>
          {cost}
        </Text>
      </Box>
    )
    const stat = (label: string, value: string, key: string) => (
      <Box key={key} flexDirection="row" flexWrap="nowrap" justifyContent="space-between" columnGap={2}>
        <Text dimColor size="footnote" wrap="clip">
          {label}
        </Text>
        <Text tabular wrap="end" maxLines={1}>
          {value}
        </Text>
      </Box>
    )
    const sessionBlock = (
      <Box key="session" flexDirection="column" paddingX={1}>
        <Box flexDirection="row" flexWrap="nowrap" columnGap={1}>
          <Text dimColor size="caption" weight="semibold" wrap="clip">
            SESSION
          </Text>
          <Text dimColor size="caption" wrap="clip">
            {l.mainTurns} turn{l.mainTurns === 1 ? '' : 's'}
          </Text>
        </Box>
        {sessRow(
          'total',
          <Text key="tl" wrap="end" maxLines={1}>
            <Text weight="semibold">Total</Text>
            <Text dimColor size="footnote"> (/cost estimate)</Text>
          </Text>,
          usdText(l.sessionUsd ?? undefined),
          true,
        )}
        {sessRow('main', 'Main conversation', usdText(mainUsd))}
        {sessRow('sub', `Subagents · ${all.length}`, all.length > 0 ? totalText : usdText(0))}
        {segs.length > 0 &&
          (isTerminal ? (
            // Terminal: whole cells, laid out to the pane's width.
            <Box key="share" flexDirection="row" flexWrap="nowrap">
              {splitCells(Math.max(0, (e.props.bodyColumns ?? 40) - 2), segs.map(shareOf)).map((n, i) => (
                <Text key={segs[i]?.role ?? String(i)} color={roleColor(segs[i]?.role ?? 'main')} wrap="clip">
                  {'█'.repeat(n)}
                </Text>
              ))}
            </Box>
          ) : (
            <Box key="share" flexDirection="row" flexWrap="nowrap" overflow="hidden">
              {segs.map((g, i) => (
                <Box
                  key={g.role}
                  overflow="hidden"
                  minWidth={0}
                  {...(i === segs.length - 1 ? { flexGrow: 1, flexShrink: 1 } : { flexShrink: 0, width: `${Math.round(shareOf(g) * 100)}%` })}
                >
                  <Text mono size="caption" color={roleColor(g.role)} wrap="clip" maxLines={1}>
                    {'█'.repeat(RUN)}
                  </Text>
                </Box>
              ))}
            </Box>
          ))}
        {/* One footnote line: agent time · wall clock · plan limits. */}
        <Text dimColor size="footnote" tabular wrap="end" maxLines={1}>
          {all.length > 0 && <Text>{`Agent time ${since(agentMs)} · wall clock ${since(lastEnd - firstStart)}`}</Text>}
          {all.length > 0 && limitsLine !== '' && <Text> · </Text>}
          {limitsLine !== '' && <Text>{limitsLine}</Text>}
        </Text>
        {isTerminal ? null : (
          <Button key="tokbtn" label="Token detail" onPress={() => update($, tokenOpen, v => !v)}>
            <Text dimColor size="footnote">{`Token detail ${isTokOpen ? '▾' : '▸'}`}</Text>
          </Button>
        )}
        {(isTerminal || isTokOpen) && (
          <Box flexDirection="column">
            {stat('Tokens', tokensText(tokens), 'tok')}
            {stat('  input · output', `${tokensText(tok.input)} · ${tokensText(tok.output)}`, 'io')}
            {stat('  cache read · write', `${tokensText(tok.cacheRead)} · ${tokensText(tok.cacheWrite)}`, 'cache')}
          </Box>
        )}
      </Box>
    )

    return (
      <Box flexDirection="column" rowGap={1}>
        {thisTurnBlock}
        {agentsBlock}
        {filesCard}
        {sessionBlock}
        {historyBlock}
      </Box>
    )
  })
}
