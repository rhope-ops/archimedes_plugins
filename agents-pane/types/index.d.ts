export type Tick = number

// Tokens of one agent, split by kind.
export type TokenSplit = { input: number; output: number; cacheRead: number; cacheWrite: number }

// What the pane keeps of one subagent. Claude Code drops a finished subagent from its list after a
// while; the ledger keeps it, so the totals never go down.
export type AgentSnap = {
  id: string
  description: string
  type: string
  model: string | null
  status: string
  label: string
  startTime: number
  // When the pane first saw it finished; null while it runs.
  endTime: number | null
  tokens: TokenSplit
  // The /cost estimate; null before Claude Code has one.
  usd: number | null
}

export type Ledger = {
  // The session these figures belong to. After /clear the id changes and the ledger starts over.
  sessionId: string
  // Agent types in the order the pane first saw them: the color slot of each type.
  types: string[]
  // Agent ids in spawn order.
  order: string[]
  agents: Record<string, AgentSnap>
  // The main conversation: its turns' tokens, summed at each turn end.
  main: TokenSplit
  mainTurns: number
  // The whole session's /cost estimate (main, subagents and mods' model calls); null before one exists.
  sessionUsd: number | null
  // The plan's usage limits as /usage shows them (5-hour and 7-day windows), for the whole account, at
  // the time `limitsAt`; empty off a subscription or before the first API response.
  limits: UsageLimit[]
  limitsAt: number | null
}

export type UsageLimit = { kind: string; percentUsed: number; resetsAt: string | null }

// One line of a diff: kept (' '), added ('+') or removed ('-'); its line number when known; and the
// changed middle of the line [start, end) in characters, when it pairs with a line on the other side.
export type DiffLine = { kind: ' ' | '+' | '-'; n: number | null; text: string; mark?: [number, number] }

// One change to a file by one agent ('main' for the main conversation).
export type FileHunk = { agent: string; at: number; lines: DiffLine[]; cut: number }

// A file an agent read or changed in this session. Content is kept only as capped diff hunks.
export type FileEntry = {
  path: string
  state: 'read' | 'changed' | 'committed'
  // True while a tool works on it.
  isActive: boolean
  at: number
  // Agent ids that touched it ('main' for the main conversation), first toucher first.
  agents: string[]
  add: number
  del: number
  hunks: FileHunk[]
  // What each agent did to it: its own state, line counts and whether its tool runs on it now.
  by: Record<string, AgentFile>
  // True when this session created the file: its first change only added lines from line 1. Absent in older entries.
  isNew?: boolean
  // When a change that worked last landed (a Read does not move it). Absent in older entries.
  changedAt?: number
}

export type AgentFile = { state: 'read' | 'changed' | 'committed'; add: number; del: number; isActive: boolean }

// How a skill was loaded: the Skill tool, a Read of its SKILL.md, or a shell slice of it.
export type SkillLoad = { name: string; method: 'tool' | 'read' | 'slice' }

// One finished turn of the main conversation, kept between sessions (newest 200): its length, the model
// replies of the main conversation and its subagents, the output tokens of those replies, the cost estimate
// (null when Claude Code had none), the subagents spawned, the skills loaded and the cache breaks.
// `model` (the main model) and `changed` (files changed in the turn) feed the model-fit grade; absent in older records.
export type TurnRec = { startedAt: number; at: number; ms: number; calls: number; out: number; usd: number | null; subs: number; skills: SkillLoad[]; breaks: number; model?: string; changed?: number }

// The turn that runs now: the same counts, still adding up. `startUsd` is the session cost estimate at its start.
export type LiveTurn = {
  startedAt: number
  startUsd: number | null
  calls: number
  out: number
  subs: number
  // Reviewer agents spawned in this turn: all after the first are fix rounds.
  reviewers: number
  breaks: number
  skills: SkillLoad[]
}

// What the pane keeps of one agent beyond the ledger ('main' for the main conversation): the first lines of
// its prompt, its type, its review verdict (null until it ends with a text), the skills it loaded and the number of the turn it was spawned in (0 when unknown).
export type LaneInfo = { brief: string; type: string; major: number | null; minor: number | null; skills: SkillLoad[]; turn: number }

// This session's turns, the turn that runs now, and the lanes' extra data. Starts over when the session id changes.
export type Metrics = { sessionId: string; turns: (TurnRec & { n: number; fix: number })[]; live: LiveTurn | null; lanes: Record<string, LaneInfo>; mainModel: string }

declare module 'claude-code' {
  interface PluginState {
    'agents-pane': {
      tick: Tick
      ledger: Shaped<Ledger>
      files: Shaped<FileEntry[]>
      // Roles hidden by the role chips.
      hiddenRoles: string[]
      // The open diff: "<agent id>|<path>", or '' when none.
      openFile: string
      // The session-wide files card: open or closed, and the path whose diff is open in it ('' when none).
      filesOpen: boolean
      cardFile: string
      // The "Token detail" toggle of the session block, and the lanes whose file rows are open.
      tokenOpen: boolean
      laneFilesOpen: string[]
      metrics: Shaped<Metrics>
      // The newest 200 finished turns, a mirror of the store key 'turn-history'.
      history: Shaped<TurnRec[]>
    }
  }
}
