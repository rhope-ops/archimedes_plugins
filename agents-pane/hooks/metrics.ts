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

const ITEM = /^(\s*)([-*]|\d+[.)])\s+/
// A heading line: a markdown heading, a line of bold text alone, or a bare MAJOR / MINOR / Checked line.
const bare = (line: string) => line.replace(/[#*_:\s]+/g, ' ').trim().toLowerCase()
function isHeading(line: string): boolean {
  if (ITEM.test(line)) return false
  if (/^\s*#{1,6}\s/.test(line) || /^\s*\*\*[^*]+\*\*:?\s*$/.test(line)) return true
  const b = bare(line)
  return b === 'major' || b === 'major findings' || b === 'minor' || b === 'minor findings' || b.startsWith('checked')
}

// The count for one level (MAJOR or MINOR) in a review's free text, or null when the text does not say.
// Rules, in order: (a) "no MAJOR findings" or "MAJOR ... none" is 0; (b) under a heading of the level, the
// top-level list items up to the next heading; (c) else the list items that begin with the word; (d) else unknown.
export function levelCount(text: string, word: 'MAJOR' | 'MINOR'): number | null {
  if (new RegExp(`\\bno ${word} findings?\\b`, 'i').test(text) || new RegExp(`\\b${word}[^\\n]{0,15}\\bnone\\b`, 'i').test(text)) return 0
  const lines = text.split('\n')
  const level = word.toLowerCase()
  const at = lines.findIndex(l => !ITEM.test(l) && (bare(l) === level || bare(l) === `${level} findings`))
  if (at >= 0) {
    let n = 0
    let indent: number | null = null
    for (const l of lines.slice(at + 1)) {
      if (isHeading(l)) break
      const m = ITEM.exec(l)
      if (m === null) continue
      const ind = (m[1] ?? '').length
      if (indent === null) indent = ind
      if (ind <= indent) n++
    }
    return n
  }
  const inline = new RegExp(`^\\s*([-*]|\\d+[.)])\\s+(\\*\\*)?${word}\\b`)
  const n = lines.filter(l => inline.test(l)).length
  return n > 0 ? n : null
}

// A review's verdict from its final text; a level the text does not state is null (the verdict then stays hidden).
export function verdictOf(text: string): { major: number | null; minor: number | null } {
  return { major: levelCount(text, 'MAJOR'), minor: levelCount(text, 'MINOR') }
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

// What a lane shows as its result: 'MAJOR found' when its review found a MAJOR, else running / done / failed
// from its status (a stopped agent counts as failed).
export type ResultState = 'running' | 'done' | 'failed' | 'MAJOR found'
export function resultState(status: string, major: number | null): ResultState {
  if (['running', 'waiting', 'pending'].includes(status)) return 'running'
  if (status === 'failed' || status === 'killed') return 'failed'
  return major !== null && major > 0 ? 'MAJOR found' : 'done'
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

export const NO_LANE: LaneInfo = { brief: '', type: '', major: null, minor: null, skills: [] }

// The record of a finished turn, from its live counts, its end clock and its cost.
export function recordOf(live: LiveTurn, durationMs: number, endUsd: number | null, at: number): TurnRec {
  return {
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
      ok.push({ ...(x as unknown as TurnRec), skills: skills as unknown as SkillLoad[] })
    }
  }
  return ok.slice(-KEEP_TURNS)
}

// A number with a thousands separator, for the baseline table.
export const num = (n: number | null) => (n === null ? 'n/a' : Math.round(n).toLocaleString('en-US'))
