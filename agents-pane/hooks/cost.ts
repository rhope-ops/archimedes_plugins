// The /cost record the token-log Stop hook pushes (kit scripts/token_log.py reads it). No UI.
// At each main turn end the record is written to ~/.claude/token-log/cost/<session>.json: the session
// /cost total, main and subagent tokens, the plan limits, and each turn's change of the /cost total.
// TOKEN_LOG=off turns it off, as it does the hook; TOKEN_LOG_HOME moves it, as it does the hook's files.
import { atom, read, update } from 'claude-code'
import type { EngineInterface } from 'claude-code'

import type { CostTurns, Ledger } from '../types'
import { addUsage, costRecord, isSafeId, limitsOf, snapOf, sync } from './pricing'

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
export const ledger = atom({ plugin: 'agents-pane', key: 'ledger' } as const, EMPTY, { shape: 'ledger-4' })
export const costTurns = atom({ plugin: 'agents-pane', key: 'costTurns' } as const, { sessionId: '', live: null, done: [] }, { shape: 'cost-turns-2' })

// Read the agents and /usage now and fold them into the ledger. A new session id (/clear) starts it over.
export async function refreshCost($: EngineInterface): Promise<void> {
  const id = await $.session.id().catch(() => '')
  if (id === '') return
  const list = (await $.agent.list()).filter(a => a.kind === 'local_agent').map(snapOf)
  const usage = await $.session.usage()
  const t = Date.now()
  const usd = usage.cost?.usd ?? null
  const limits = limitsOf(usage.rateLimits)
  await update($, ledger, before => {
    const base = before.sessionId === id ? before : { ...EMPTY, sessionId: id }
    const synced = sync(base, list, t)
    // The /cost total only grows within a session; an empty limits list keeps the earlier reading.
    const sessionUsd = usd !== null && (synced.sessionUsd === null || usd > synced.sessionUsd) ? usd : synced.sessionUsd
    return { ...synced, sessionUsd, ...(limits.length > 0 ? { limits, limitsAt: t } : {}) }
  })
}

export async function costTurnStart($: EngineInterface): Promise<void> {
  await refreshCost($).catch(() => {})
  const l = await read($, ledger)
  // A new session id (/clear) starts the turns over, as the ledger does: never carry one session's turns into another's record.
  await update($, costTurns, c => ({ ...(l.sessionId !== '' && c.sessionId !== l.sessionId ? { sessionId: l.sessionId, done: [] } : c), live: { startedAt: Date.now(), startUsd: l.sessionUsd } }))
}

export async function costTurnEnd($: EngineInterface, usage: unknown): Promise<void> {
  if (usage !== undefined) await update($, ledger, l => ({ ...l, main: addUsage(l.main, usage as never), mainTurns: l.mainTurns + 1 }))
  await refreshCost($).catch(() => {})
  const endUsd = (await read($, ledger)).sessionUsd
  await update($, costTurns, c => {
    if (c.live === null) return c
    const usd = endUsd === null || c.live.startUsd === null ? null : Math.max(0, endUsd - c.live.startUsd)
    return { ...c, live: null, done: [...c.done, { startedAt: c.live.startedAt, at: Date.now(), usd }].slice(-200) }
  })
}

// One write at a time, the newest only.
const writes: { last: Promise<void>; seq: number } = { last: Promise.resolve(), seq: 0 }

async function writeCost($: EngineInterface, seq: number): Promise<void> {
  if ((await $.env.get('TOKEN_LOG')) === 'off') return
  const home = (await $.env.get('HOME')) ?? ''
  const base = (await $.env.get('TOKEN_LOG_HOME')) || (home === '' ? '' : `${home}/.claude/token-log`)
  const id = await $.session.id()
  if (!base.startsWith('/') || !isSafeId(id)) return
  const l = await read($, ledger)
  // Never write one session's figures under another session's id.
  if (l.sessionId !== '' && l.sessionId !== id) return
  const ct = await read($, costTurns)
  const record = costRecord(l, id, Date.now(), ct.sessionId === '' || ct.sessionId === id ? ct.done : [])
  if (seq !== writes.seq) return
  await $.fs.write(`${base}/cost/${id}.json`, `${JSON.stringify(record, null, 1)}\n`)
}

export function saveCost($: EngineInterface): Promise<void> {
  const seq = ++writes.seq
  writes.last = writes.last.then(() => writeCost($, seq)).catch(() => {})
  return writes.last
}
