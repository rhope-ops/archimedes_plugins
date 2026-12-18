// The /cost record for the token-log Stop hook. Costs come from Claude Code itself (the `/cost` estimate on each
// agent), the most complete estimate in a session: it prices 5-minute and 1-hour cache writes, fast mode,
// long prompts and search fees. Source of truth for prices: platform.claude.com/docs/en/about-claude/pricing.

import type { AgentInfo } from 'claude-code'
import type { AgentSnap, Ledger, TokenSplit, UsageLimit } from '../types'

export type Usage = {
  model: string
  input_tokens: number
  output_tokens: number
  cache_read_input_tokens: number
  cache_creation_input_tokens: number
}

// What the pane keeps of one live agent. endTime is set by `sync`.
export function snapOf(a: AgentInfo): AgentSnap {
  const usage = (a.usage ?? []) as readonly Usage[]
  const sum = (f: (u: Usage) => number) => usage.reduce((n, u) => n + f(u), 0)
  return {
    id: a.id,
    description: a.description,
    type: a.type,
    model: a.model ?? null,
    status: a.status,
    label: a.label,
    startTime: a.startTime,
    endTime: null,
    tokens: {
      input: sum(u => u.input_tokens),
      output: sum(u => u.output_tokens),
      cacheRead: sum(u => u.cache_read_input_tokens),
      cacheWrite: sum(u => u.cache_creation_input_tokens),
    },
    usd: a.cost?.usd ?? null,
  }
}

const ENDED = ['completed', 'failed', 'killed', 'idle']

// Fold the live list into the ledger. Agents missing from the list keep their last snapshot.
// Returns the same object when nothing changed, so a caller can skip the write.
export function sync(before: Ledger, live: readonly AgentSnap[], now: number): Ledger {
  let changed = false
  const agents = { ...before.agents }
  const order = [...before.order]
  const types = [...before.types]
  for (const s of [...live].sort((x, y) => x.startTime - y.startTime)) {
    const old = agents[s.id]
    const isEnded = ENDED.includes(s.status)
    const endTime = isEnded ? (old?.endTime ?? now) : null
    // Never let a later reading lower what an earlier one counted.
    const next: AgentSnap = {
      ...s,
      endTime,
      tokens: old
        ? {
            input: Math.max(old.tokens.input, s.tokens.input),
            output: Math.max(old.tokens.output, s.tokens.output),
            cacheRead: Math.max(old.tokens.cacheRead, s.tokens.cacheRead),
            cacheWrite: Math.max(old.tokens.cacheWrite, s.tokens.cacheWrite),
          }
        : s.tokens,
      usd: s.usd ?? old?.usd ?? null,
    }
    if (!old) order.push(s.id)
    if (!types.includes(s.type)) types.push(s.type)
    if (JSON.stringify(old) !== JSON.stringify(next)) {
      agents[s.id] = next
      changed = true
    }
  }
  // A live agent that left the list without a last reading has ended: stop its clock.
  const seen = new Set(live.map(s => s.id))
  for (const id of order) {
    const old = agents[id]
    if (old && !seen.has(id) && !ENDED.includes(old.status) && old.status !== 'ended') {
      agents[id] = { ...old, status: 'ended', endTime: now }
      changed = true
    }
  }
  if (types.length !== before.types.length || order.length !== before.order.length) changed = true
  return changed ? { ...before, types, order, agents } : before
}

// Add one main-loop turn's usage (the API's field names) to the running split.
export function addUsage(t: TokenSplit, u: Partial<Usage> | undefined): TokenSplit {
  const n = (x: unknown) => (typeof x === 'number' && Number.isFinite(x) ? x : 0)
  return {
    input: t.input + n(u?.input_tokens),
    output: t.output + n(u?.output_tokens),
    cacheRead: t.cacheRead + n(u?.cache_read_input_tokens),
    cacheWrite: t.cacheWrite + n(u?.cache_creation_input_tokens),
  }
}

// The /cost record the token-log Stop hook pushes next to its rows (kit scripts/token_log.py reads it).
// Claude Code's own estimate, as /cost shows it. No task text: only ids, types, models and numbers.
export type CostRecord = {
  version: 1
  session_id: string
  written_at: string
  session_usd: number | null
  main_usd: number | null
  subagents_usd: number
  // The plan's usage limits (/usage), for the whole account, as read at `limits_read_at`.
  limits: { window: string; percent_used: number; resets_at: string | null }[]
  limits_read_at: string | null
  main: { turns: number; input: number; output: number; cache_read: number; cache_write: number }
  subagents: {
    agent_id: string
    type: string
    model: string | null
    status: string
    usd: number | null
    input: number
    output: number
    cache_read: number
    cache_write: number
    started_at: string
    ended_at: string | null
  }[]
  // The measured cost of each finished turn of this session (newest 200): the change of the session
  // /cost estimate over the turn. A turn with no cost estimate is left out.
  turns: { started_at: string; ended_at: string; usd: number }[]
}

const iso = (ms: number) => new Date(ms).toISOString()

export function costRecord(l: Ledger, sessionId: string, now: number, turns: readonly { startedAt: number; at: number; usd: number | null }[] = []): CostRecord {
  const agents = l.order.map(id => l.agents[id]).filter((a): a is AgentSnap => a !== undefined)
  const subUsd = agents.reduce((n, a) => n + (a.usd ?? 0), 0)
  return {
    version: 1,
    session_id: sessionId,
    written_at: iso(now),
    session_usd: l.sessionUsd,
    main_usd: l.sessionUsd === null ? null : Math.max(0, l.sessionUsd - subUsd),
    subagents_usd: subUsd,
    limits: l.limits.map(x => ({ window: x.kind, percent_used: x.percentUsed, resets_at: x.resetsAt })),
    limits_read_at: l.limitsAt === null ? null : iso(l.limitsAt),
    main: {
      turns: l.mainTurns,
      input: l.main.input,
      output: l.main.output,
      cache_read: l.main.cacheRead,
      cache_write: l.main.cacheWrite,
    },
    turns: turns
      .filter((t): t is { startedAt: number; at: number; usd: number } => t.usd !== null)
      .slice(-200)
      .map(t => ({ started_at: iso(t.startedAt), ended_at: iso(t.at), usd: t.usd })),
    subagents: agents.map(a => ({
      agent_id: a.id,
      type: a.type,
      model: a.model,
      status: a.status,
      usd: a.usd,
      input: a.tokens.input,
      output: a.tokens.output,
      cache_read: a.tokens.cacheRead,
      cache_write: a.tokens.cacheWrite,
      started_at: iso(a.startTime),
      ended_at: a.endTime === null ? null : iso(a.endTime),
    })),
  }
}

// Only a plain id may name the file.
export const isSafeId = (id: string) => /^[A-Za-z0-9._-]{1,128}$/.test(id) && !id.startsWith('.')

// The /usage windows as the engine reports them, kept to plain data with sane numbers.
export function limitsOf(raw: readonly { kind: string; percentUsed: number; resetsAt?: string }[] | undefined): UsageLimit[] {
  return (raw ?? [])
    .filter(r => typeof r.kind === 'string' && Number.isFinite(r.percentUsed))
    .map(r => ({ kind: r.kind, percentUsed: r.percentUsed, resetsAt: typeof r.resetsAt === 'string' ? r.resetsAt : null }))
}
