// Pure parts of the learning view: the stored turn records, the baseline (median and p90), review
// verdicts, skill load methods, agent briefs and result states. No engine calls: tested alone.

import type { LaneInfo, LiveTurn, SkillLoad, TurnRec } from '../types'

// The newest turn records kept between sessions, and the fewest records before the stored baseline
// replaces the seed.
export const KEEP_TURNS = 200
export const MIN_TURNS = 20
// A reply that reads or writes more than this many input tokens without the cache is a cache break.
export const BREAK_TOKENS = 100_000
// A brief is the first lines of the spawn prompt, cut to this many characters.
export const BRIEF_LINES = 2
export const BRIEF_CHARS = 160

// The percentile `p` (0..100) by the nearest-rank rule: the smallest value with at least p% of the
// values at or below it. Null for an empty list.
export function percentile(xs: readonly number[], p: number): number | null {
  if (xs.length === 0) return null
  const s = [...xs].sort((a, b) => a - b)
  const rank = Math.max(1, Math.ceil((p / 100) * s.length))
  return s[Math.min(s.length, rank) - 1] ?? null
}

// The median: the mean of the two middle values for an even count. Null for an empty list.
export function median(xs: readonly number[]): number | null {
  if (xs.length === 0) return null
  const s = [...xs].sort((a, b) => a - b)
  const mid = Math.floor(s.length / 2)
  return s.length % 2 === 1 ? (s[mid] ?? null) : ((s[mid - 1] ?? 0) + (s[mid] ?? 0)) / 2
}

// What a turn is measured against: median and p90 of calls, output tokens and cost.
export type Baseline = {
  // 'seed' while fewer than MIN_TURNS turns are stored, else 'stored'.
  source: 'seed' | 'stored'
  turns: number
  label: string
  calls: { median: number | null; p90: number | null }
  out: { median: number | null; p90: number | null }
  usd: { median: number | null; p90: number | null }
}

// The seed: measured over the week of 2026-11-23, used until enough turns are stored. It has no cost.
export const SEED: Baseline = {
  source: 'seed',
  turns: 0,
  label: 'seed (week of 2026-11-23)',
  calls: { median: 7, p90: 53 },
  out: { median: 3400, p90: 38000 },
  usd: { median: null, p90: null },
}

// The stored baseline from MIN_TURNS turns on, else the seed. A turn with no cost counts for the cost
// figures of no turn: its cost is left out, never taken as 0.
export function baselineOf(records: readonly TurnRec[]): Baseline {
  if (records.length < MIN_TURNS) return { ...SEED, turns: records.length }
  const usd = records.map(r => r.usd).filter((x): x is number => x !== null)
  return {
    source: 'stored',
    turns: records.length,
    label: `stored · ${records.length} turns`,
    calls: { median: median(records.map(r => r.calls)), p90: percentile(records.map(r => r.calls), 90) },
    out: { median: median(records.map(r => r.out)), p90: percentile(records.map(r => r.out), 90) },
    usd: { median: median(usd), p90: percentile(usd, 90) },
  }
}

// True when a turn is over the baseline's p90 in calls or in output tokens (shown amber).
export function isOverP90(calls: number, out: number, b: Baseline): boolean {
  return (b.calls.p90 !== null && calls > b.calls.p90) || (b.out.p90 !== null && out > b.out.p90)
}

// One model reply is a cache break when its input and its cache writes together pass BREAK_TOKENS.
export function isCacheBreak(u: { input_tokens?: unknown; cache_creation_input_tokens?: unknown } | null | undefined): boolean {
  const n = (x: unknown) => (typeof x === 'number' && Number.isFinite(x) ? x : 0)
  return n(u?.input_tokens) + n(u?.cache_creation_input_tokens) > BREAK_TOKENS
}

// A review's verdict: only the last line `VERDICT: MAJOR <n> · MINOR <m>` of its final text (the separator may
// also be | or ,; backticks or **bold** around the line or around VERDICT, a trailing period and trailing spaces are accepted). No such line: both null, and the verdict stays hidden.
const VERDICT = /^\s*(?:`|\*\*)*VERDICT(?:\*\*)?:(?:\*\*)?\s*MAJOR\s+(\d+)\s*[·|,]\s*MINOR\s+(\d+)[\s.`*]*$/gm
export function verdictOf(text: string): { major: number | null; minor: number | null } {
  const all = [...text.matchAll(VERDICT)]
  const last = all[all.length - 1]
  return last === undefined ? { major: null, minor: null } : { major: Number(last[1]), minor: Number(last[2]) }
}

export const verdictText = (v: { major: number; minor: number | null }) => `MAJOR ${v.major} · MINOR ${v.minor ?? '?'}`

// Reviewer agents spawned in a turn after the first are fix rounds.
export const fixRounds = (reviewersSpawned: number) => Math.max(0, reviewersSpawned - 1)

// The first BRIEF_LINES non-empty lines of a spawn prompt, joined by " / ", cut to BRIEF_CHARS.
export function briefOf(prompt: string): string {
  const lines = prompt
    .split('\n')
    .map(l => l.trim())
    .filter(l => l !== '')
    .slice(0, BRIEF_LINES)
  const text = lines.join(' / ')
  return text.length > BRIEF_CHARS ? `${text.slice(0, BRIEF_CHARS - 1)}…` : text
}

// How a skill was loaded: the Skill tool ('tool'), a Read of its SKILL.md ('read'), or a shell command that
// shows part of it with grep, sed, head, tail, cat or awk ('slice'). Null when the call loads no skill.
export function skillLoad(tool: string, args: Record<string, unknown>): SkillLoad | null {
  const str = (k: string) => (typeof args[k] === 'string' ? (args[k] as string) : '')
  if (tool === 'Skill') {
    const name = str('skill')
    return name === '' ? null : { name, method: 'tool' }
  }
  if (tool === 'Read') {
    const m = /([^/\\]+)[/\\]SKILL\.md$/.exec(str('file_path'))
    return m ? { name: m[1] ?? '', method: 'read' } : null
  }
  if (tool === 'Bash') {
    const cmd = str('command')
    const m = /([^/\s'"\\]+)\/SKILL\.md/.exec(cmd)
    if (m && /(^|[\s;&|(])(grep|egrep|rg|sed|head|tail|cat|awk)(\s|$)/.test(cmd)) return { name: m[1] ?? '', method: 'slice' }
  }
  return null
}

// Add a skill load once per name and method.
export function addSkill(list: readonly SkillLoad[], s: SkillLoad): SkillLoad[] {
  return list.some(x => x.name === s.name && x.method === s.method) ? [...list] : [...list, s]
}

// Per-session caps: the newest turns and lanes kept, the oldest dropped.
export const KEEP_SESSION = 500
export function capLanes<T>(lanes: Record<string, T>): Record<string, T> {
  const keys = Object.keys(lanes)
  return keys.length <= KEEP_SESSION ? lanes : Object.fromEntries(keys.slice(-KEEP_SESSION).map(k => [k, lanes[k] as T]))
}

export const NO_LANE: LaneInfo = { brief: '', type: '', major: null, minor: null, skills: [], turn: 0 }

// The record of a finished turn, from its live counts, its end clock and its cost.
export function recordOf(live: LiveTurn, durationMs: number, endUsd: number | null, at: number): TurnRec {
  return {
    // The moment the start /cost reading was taken.
    startedAt: live.startedAt,
    at,
    ms: Math.max(0, Math.round(durationMs)),
    calls: live.calls,
    out: live.out,
    usd: live.startUsd === null || endUsd === null ? null : Math.max(0, endUsd - live.startUsd),
    subs: live.subs,
    skills: live.skills,
    breaks: live.breaks,
  }
}

// The record with the main model and the count of files changed in the turn, for the model-fit grade.
export function withFit(r: TurnRec, model: string, changed: number): TurnRec {
  return { ...r, ...(model === '' ? {} : { model }), changed }
}

// Files with a change that worked since `startedAt`, also one with no line diff (a notebook). A read of a file
// changed in an earlier turn does not count. Older entries with no `changedAt` fall back to their hunks.
export function changedSince(list: readonly { changedAt?: number; hunks: readonly { at: number }[] }[], startedAt: number): number {
  return list.filter(f => (f.changedAt ?? -1) >= startedAt || f.hunks.some(h => h.at >= startedAt)).length
}

// The list with one more record, newest last, at most KEEP_TURNS.
export function pushTurn(records: readonly TurnRec[], r: TurnRec): TurnRec[] {
  return [...records, r].slice(-KEEP_TURNS)
}

// What the store gave back, kept to well-formed records.
export function cleanTurns(raw: unknown): TurnRec[] {
  if (!Array.isArray(raw)) return []
  const num = (x: unknown) => typeof x === 'number' && Number.isFinite(x)
  const ok: TurnRec[] = []
  for (const x of raw as Record<string, unknown>[]) {
    if (x && num(x.at) && num(x.ms) && num(x.calls) && num(x.out) && num(x.subs) && num(x.breaks) && (x.usd === null || num(x.usd))) {
      const skills = Array.isArray(x.skills)
        ? (x.skills as Record<string, unknown>[]).filter(s => typeof s?.name === 'string' && ['tool', 'read', 'slice'].includes(String(s.method)))
        : []
      ok.push({ ...(x as unknown as TurnRec), startedAt: num(x.startedAt) ? (x.startedAt as number) : (x.at as number) - (x.ms as number), skills: skills as unknown as SkillLoad[] })
    }
  }
  return ok.slice(-KEEP_TURNS)
}

// A number with a thousands separator, for the baseline table.
export const num = (n: number | null) => (n === null ? 'n/a' : Math.round(n).toLocaleString('en-US'))

// ---- Model fit: was the model the right size for the turn? A heuristic, not a measurement. ----

// The model tiers, smallest first, and the size of turn each one fits.
export type Tier = 'haiku' | 'sonnet' | 'opus' | 'fable'
export type Need = 'light' | 'medium' | 'heavy'
const TIER_RANK: Record<Tier, number> = { haiku: 1, sonnet: 2, opus: 3, fable: 4 }
const NEED_RANK: Record<Need, number> = { light: 1, medium: 2, heavy: 3 }
const NEED_TIER: Record<Need, string> = { light: 'Haiku', medium: 'Sonnet', heavy: 'Opus' }

// The thresholds. Light: all of these at or under. Heavy: any of these over. Medium: the rest.
// Tune them with /model-fit (the grading sheet); the seed baseline is median 7 calls, p90 53.
export const FIT = {
  light: { calls: 6, out: 4000, changed: 0, subs: 0 },
  heavy: { calls: 40, out: 30000, changed: 8, subs: 2 },
} as const

export type FitSignals = { calls: number; out: number; changed: number; subs: number }
export type ModelFit = { tier: Tier; need: Need; verdict: 'fits' | 'over' | 'under'; text: string }

export function tierOf(model: string | null | undefined): Tier | null {
  const m = /(fable|opus|sonnet|haiku)/i.exec(model ?? '')
  return m ? (m[1]?.toLowerCase() as Tier) : null
}

export function needOf(s: FitSignals): Need {
  const h = FIT.heavy
  if (s.calls > h.calls || s.out > h.out || s.changed > h.changed || s.subs > h.subs) return 'heavy'
  const l = FIT.light
  if (s.calls <= l.calls && s.out <= l.out && s.changed <= l.changed && s.subs <= l.subs) return 'light'
  return 'medium'
}

// "over" when the model is two or more tiers above the turn's size (Opus on a light turn); "under" when the
// turn needs a larger tier than the model (Sonnet on a heavy turn); else "fits". Null for an unknown model.
export function fitOf(model: string | null | undefined, s: FitSignals): ModelFit | null {
  const tier = tierOf(model)
  if (tier === null) return null
  const need = needOf(s)
  const gap = TIER_RANK[tier] - NEED_RANK[need]
  const verdict = gap >= 2 ? 'over' : gap < 0 ? 'under' : 'fits'
  const name = tier.charAt(0).toUpperCase() + tier.slice(1)
  const text =
    verdict === 'fits'
      ? `${name} · ${need} turn`
      : verdict === 'over'
        ? `${name} · ${need} turn · ${NEED_TIER[need]} would likely do`
        : `${name} · ${need} turn · try ${NEED_TIER[need]}`
  return { tier, need, verdict, text }
}

// The grading sheet: the newest `n` stored turns with their signals and the grade, as a Markdown table
// with an empty column for the person's own answer.
export function fitSheet(records: readonly TurnRec[], n = 20): string {
  const rows = records.slice(-n).map((r, i) => {
    const f = r.model === undefined ? null : fitOf(r.model, { calls: r.calls, out: r.out, changed: r.changed ?? 0, subs: r.subs })
    const when = new Date(r.startedAt).toISOString().slice(0, 16).replace('T', ' ')
    return `| ${i + 1} | ${when} UTC | ${r.model ?? '?'} | ${r.calls} | ${Math.round(r.out / 100) / 10}k | ${r.changed ?? '?'} | ${r.subs} | ${f?.need ?? '?'} | ${f?.verdict ?? '?'} |  |`
  })
  if (rows.length === 0) return 'No stored turns yet. Finish a few turns, then run /model-fit again.'
  return [
    `Model fit grading sheet: the newest ${rows.length} turns. Thresholds now: light = calls ≤ ${FIT.light.calls}, output ≤ ${FIT.light.out}, no files changed, no subagents; heavy = calls > ${FIT.heavy.calls}, output > ${FIT.heavy.out}, files > ${FIT.heavy.changed} or subagents > ${FIT.heavy.subs}.`,
    '',
    '| # | Started | Model | Calls | Output | Files | Subagents | Size | Grade | Your model |',
    '|---|---|---|---|---|---|---|---|---|---|',
    ...rows,
    '',
    'Fill "Your model" with the model that the turn needed (haiku, sonnet, opus or fable). Send the table back to Claude to tune the thresholds.',
  ].join('\n')
}
