// ---- The token-log /cost record (no UI) ----
export type TokenSplit = { input: number; output: number; cacheRead: number; cacheWrite: number }

// What the record keeps of one subagent.
export type AgentSnap = {
  id: string
  description: string
  type: string
  model: string | null
  status: string
  label: string
  startTime: number
  // When it was seen ended; null while it runs.
  endTime: number | null
  tokens: TokenSplit
  // Claude Code's own /cost estimate for the agent; null when it has none.
  usd: number | null
}

export type Ledger = {
  // The session the figures belong to; '' until the first reading.
  sessionId: string
  types: string[]
  order: string[]
  agents: Record<string, AgentSnap>
  main: TokenSplit
  mainTurns: number
  // The session /cost total; null when Claude Code has none.
  sessionUsd: number | null
  limits: UsageLimit[]
  limitsAt: number | null
}

export type UsageLimit = { kind: string; percentUsed: number; resetsAt: string | null }

// One finished main turn for the record: its start and end, and the change of the /cost total.
export type CostTurn = { startedAt: number; at: number; usd: number | null }
export type CostTurns = { sessionId: string; live: { startedAt: number; startUsd: number | null } | null; done: CostTurn[] }

// ---- Waits on me and the fleet ----

// One thing that waits on the person: a dialog in this session, one added by the waits_add tool,
// or a blocked child session.
export type Wait = { id: string; what: string; first: string; link: string; at: number; source: 'dialog' | 'tool' | 'child' }

// One child session of this coordinator, as list_sessions gives it.
export type Child = {
  id: string
  title: string
  bucket: 'working' | 'blocked' | 'ready' | 'done' | 'failed'
  updatedAt: number
  needsAction: string
  isArchived: boolean
}

export type Pr = { owner: string; repo: string; number: number; url: string; state: 'open' | 'merged' | 'closed'; sha: string }
export type Ci = { state: 'pass' | 'fail' | 'running' | 'none'; failed: number; total: number }

// What the mod knows of a child's GitHub work; `at` is when it was read (ms).
// `at` is when PR and CI were last read well; `checkedAt` when a read was last tried (a failed read keeps the last good values).
export type ChildGit = { repo: string; isSkipped: boolean; pr: Pr | null; ci: Ci | null; at: number; checkedAt: number }

export type Fleet = {
  children: Child[]
  // When the list was last read well (ms); 0 before the first good read.
  at: number
  // Why the last read failed; '' when it worked.
  error: string
  // True when the server answered in a shape the mod does not know: shown even before a good read.
  isShapeError: boolean
  // This session's own link, for its dialogs.
  selfUrl: string
}

declare module 'claude-code' {
  interface PluginState {
    'agents-pane': {
      ledger: Shaped<Ledger>
      costTurns: Shaped<CostTurns>
      waits: Shaped<Wait[]>
      fleet: Shaped<Fleet>
      git: Shaped<Record<string, ChildGit>>
      // The clock the ages are drawn from, moved by the poll.
      now: number
    }
  }
}
