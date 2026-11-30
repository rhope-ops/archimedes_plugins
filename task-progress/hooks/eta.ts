// Pure estimate of the time left in a turn. No engine calls: tested alone.
import type { EtaRecord, Plan } from '../types'

export type { EtaRecord }

// `samples` of a 'guess' is the number of stored turns that calibrated it; 0 = the raw guess.
export type Estimate =
  | { kind: 'learning' }
  | { kind: 'eta'; leftMs: number; basis: 'plan'; samples: number }
  | { kind: 'eta'; leftMs: number; basis: 'guess'; samples: number }

// The newest records kept, and the fewest samples before a guess is calibrated.
export const KEEP = 50
export const MIN_SAMPLES = 5

// Median of a list of numbers; null for an empty list.
export function median(xs: readonly number[]): number | null {
  if (xs.length === 0) return null
  const s = [...xs].sort((a, b) => a - b)
  const mid = Math.floor(s.length / 2)
  return s.length % 2 === 1 ? (s[mid] ?? null) : ((s[mid - 1] ?? 0) + (s[mid] ?? 0)) / 2
}

// The guess times the median of actual/guess over the stored turns that had a guess, when at least
// MIN_SAMPLES of them exist; else the raw guess with 0 samples.
export function calibrate(guessMs: number, records: readonly EtaRecord[]): { ms: number; samples: number } {
  const ratios = records.filter(r => r.guess !== null && r.guess > 0 && r.actual > 0).map(r => r.actual / (r.guess as number))
  const m = ratios.length >= MIN_SAMPLES ? median(ratios) : null
  return m === null ? { ms: guessMs, samples: 0 } : { ms: guessMs * m, samples: ratios.length }
}

// The list with one more record, newest last, at most KEEP.
export function pushRecord(records: readonly EtaRecord[], r: EtaRecord): EtaRecord[] {
  return [...records, r].slice(-KEEP)
}

// The list with the record of a turn: a continued turn (the same start) replaces its earlier record
// instead of adding a second one.
export function upsertRecord(records: readonly EtaRecord[], r: EtaRecord): EtaRecord[] {
  const last = records[records.length - 1]
  if (r.startedAt !== undefined && last?.startedAt === r.startedAt) return pushRecord(records.slice(0, -1), r)
  return pushRecord(records, r)
}

// What the store gave back, kept to well-formed records (a hand-edited or older value never breaks the band).
export function cleanRecords(raw: unknown): EtaRecord[] {
  if (!Array.isArray(raw)) return []
  const ok: EtaRecord[] = []
  for (const x of raw as Record<string, unknown>[]) {
    const g = x?.guess
    if (typeof x?.actual === 'number' && Number.isFinite(x.actual) && typeof x?.tasks === 'number' && (g === null || typeof g === 'number')) {
      ok.push({ guess: g as number | null, actual: x.actual, tasks: x.tasks, ...(typeof x.startedAt === 'number' ? { startedAt: x.startedAt } : {}) })
    }
  }
  return ok.slice(-KEEP)
}

// The time left, from the turn's own task list alone: time per task done in this turn, times
// the tasks left. The same rule in every session and on every computer, so nothing is stored.
// No task done yet, but the model guessed the turn's length from the prompt (`guessMs`): the time
// left is that guess minus the clock. A turn that outruns its guess keeps a floor of time left that
// grows with the clock, so the bar creeps toward the end and never claims 100% before the turn is done.
// With 5 or more stored turns, the guess is first calibrated by `calibrate`.
// Neither: no estimate ('learning', drawn as the meter's sweep).
export function estimate(elapsedMs: number, plan: Plan, guessMs: number | null = null, records: readonly EtaRecord[] = []): Estimate {
  const left = plan.total - plan.done
  if (plan.doneThisTurn > 0 && left > 0) {
    return { kind: 'eta', leftMs: (elapsedMs / plan.doneThisTurn) * left, basis: 'plan', samples: plan.doneThisTurn }
  }
  if (guessMs !== null && guessMs > 0 && !(plan.doneThisTurn > 0 && left <= 0)) {
    const cal = calibrate(guessMs, records)
    return { kind: 'eta', leftMs: Math.max(cal.ms - elapsedMs, elapsedMs * 0.12 + 10_000), basis: 'guess', samples: cal.samples }
  }
  return { kind: 'learning' }
}

export function duration(ms: number): string {
  const s = Math.max(0, Math.round(ms / 1000))
  if (s < 60) return `${s}s`
  // Under 10 minutes the seconds matter: 1m30s, not 2m.
  if (s < 600) return s % 60 === 0 ? `${s / 60}m` : `${Math.floor(s / 60)}m${String(s % 60).padStart(2, '0')}s`
  const m = Math.round(s / 60)
  return m < 60 ? `${m}m` : `${Math.floor(m / 60)}h${String(m % 60).padStart(2, '0')}`
}

// The model's guess of the turn's length, in ms, from the "seconds: N" line; null when absent or absurd.
export function guessOf(text: string): number | null {
  const m = /seconds:\s*(\d{1,5})/i.exec(text)
  if (m === null) return null
  const s = Number(m[1])
  return s >= 5 && s <= 14400 ? s * 1000 : null
}
