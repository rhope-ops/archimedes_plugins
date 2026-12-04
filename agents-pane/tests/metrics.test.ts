import { expect, test } from 'claude-code/testing'

import { change as changeFn, changeMark, fileTree, splitRows, touch as touchFn } from '../hooks/files'

import {
  SEED,
  addSkill,
  baselineOf,
  briefOf,
  capLanes,
  changedSince,
  cleanTurns,
  fitOf,
  fitSheet,
  needOf,
  fixRounds,
  isCacheBreak,
  isOverP90,
  median,
  percentile,
  pushTurn,
  recordOf,
  skillLoad,
  verdictOf,
} from '../hooks/metrics'
import { elideLeft, fileKind, splitPath } from '../hooks/files'
import type { TurnRec } from '../types'

const rec = (calls: number, out: number, usd: number | null = null): TurnRec => ({ startedAt: 0, at: 1, ms: 1000, calls, out, usd, subs: 0, skills: [], breaks: 0 })

test('median and p90 (nearest rank)', async () => {
  expect(median([5, 1, 3])).toBe(3)
  expect(median([1, 2, 3, 4])).toBe(2.5)
  expect(median([])).toBeNull()
  const ten = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10]
  expect(percentile(ten, 90)).toBe(9)
  expect(percentile([7], 90)).toBe(7)
  expect(percentile([], 90)).toBeNull()
})

test('baseline: the seed until 20 turns are stored, then the stored median and p90', async () => {
  const few = Array.from({ length: 19 }, (_, i) => rec(i, i * 10))
  expect(baselineOf(few)).toMatchObject({ source: 'seed', label: 'seed (week of 2026-11-23)', calls: { median: 7, p90: 53 }, out: { median: 3400, p90: 38000 } })
  expect(SEED.usd).toEqual({ median: null, p90: null })
  const many = Array.from({ length: 20 }, (_, i) => rec(i + 1, (i + 1) * 100, i < 10 ? null : 1))
  const b = baselineOf(many)
  expect(b.source).toBe('stored')
  expect(b.calls).toEqual({ median: 10.5, p90: 18 })
  expect(b.out.p90).toBe(1800)
  // Turns with no cost are left out of the cost figures, never taken as 0.
  expect(b.usd).toEqual({ median: 1, p90: 1 })
  expect(baselineOf(Array.from({ length: 20 }, () => rec(1, 1))).usd).toEqual({ median: null, p90: null })
})

test('amber over p90 in calls or in output tokens', async () => {
  expect(isOverP90(54, 10, SEED)).toBe(true)
  expect(isOverP90(10, 38_001, SEED)).toBe(true)
  expect(isOverP90(53, 38_000, SEED)).toBe(false)
})

test('cache break: input plus cache writes over 100,000', async () => {
  expect(isCacheBreak({ input_tokens: 60_000, cache_creation_input_tokens: 40_001 })).toBe(true)
  expect(isCacheBreak({ input_tokens: 60_000, cache_creation_input_tokens: 40_000 })).toBe(false)
  // Cache reads do not count.
  expect(isCacheBreak({ input_tokens: 10, cache_creation_input_tokens: 0 })).toBe(false)
  expect(isCacheBreak(null)).toBe(false)
})

test('verdict: only the last VERDICT line counts', async () => {
  expect(verdictOf('text\nVERDICT: MAJOR 1 · MINOR 2')).toEqual({ major: 1, minor: 2 })
  expect(verdictOf('text\n`VERDICT: MAJOR 0 · MINOR 5`\n')).toEqual({ major: 0, minor: 5 })
  expect(verdictOf('VERDICT: MAJOR 3 | MINOR 4')).toEqual({ major: 3, minor: 4 })
  expect(verdictOf('VERDICT: MAJOR 3, MINOR 4')).toEqual({ major: 3, minor: 4 })
  // Trailing text: a period, bold, spaces.
  expect(verdictOf('VERDICT: MAJOR 2 · MINOR 1.')).toEqual({ major: 2, minor: 1 })
  expect(verdictOf('**VERDICT: MAJOR 2 · MINOR 1**')).toEqual({ major: 2, minor: 1 })
  expect(verdictOf('**VERDICT:** MAJOR 0 · MINOR 4')).toEqual({ major: 0, minor: 4 })
  expect(verdictOf('VERDICT: MAJOR 5 · MINOR 6   ')).toEqual({ major: 5, minor: 6 })
  // The colon is required, once.
  expect(verdictOf('VERDICT MAJOR 1 · MINOR 2')).toEqual({ major: null, minor: null })
  expect(verdictOf('VERDICT:: MAJOR 1 · MINOR 2')).toEqual({ major: null, minor: null })
  expect(verdictOf('**VERDICT**: MAJOR 1 · MINOR 2')).toEqual({ major: 1, minor: 2 })
  // Still a whole line with both numbers.
  expect(verdictOf('VERDICT: MAJOR 2')).toEqual({ major: null, minor: null })
  expect(verdictOf('Total VERDICT: MAJOR 2 · MINOR 1')).toEqual({ major: null, minor: null })
  // The last of two lines wins.
  expect(verdictOf('VERDICT: MAJOR 9 · MINOR 9\nmore\nVERDICT: MAJOR 1 · MINOR 0')).toEqual({ major: 1, minor: 0 })
  // No line: unknown, whatever the text says.
  expect(verdictOf('No MAJOR findings.')).toEqual({ major: null, minor: null })
  expect(verdictOf('**MAJOR**\n1. a\n2. b\n- MAJOR: x\nMAJOR MAJOR MAJOR')).toEqual({ major: null, minor: null })
  expect(verdictOf('The VERDICT: MAJOR 1 · MINOR 2 is inline')).toEqual({ major: null, minor: null })
  expect(fixRounds(0)).toBe(0)
  expect(fixRounds(1)).toBe(0)
  expect(fixRounds(3)).toBe(2)
})

test('caps: lanes keep the newest 500', async () => {
  const lanes = Object.fromEntries(Array.from({ length: 502 }, (_, i) => [`a${i}`, i]))
  const kept = Object.keys(capLanes(lanes))
  expect(kept.length).toBe(500)
  expect(kept[0]).toBe('a2')
})

test('skill load method: tool, read, slice', async () => {
  expect(skillLoad('Skill', { skill: 'verify' })).toEqual({ name: 'verify', method: 'tool' })
  expect(skillLoad('Read', { file_path: '/r/.claude/skills/deliver/SKILL.md' })).toEqual({ name: 'deliver', method: 'read' })
  expect(skillLoad('Read', { file_path: '/r/src/app.ts' })).toBeNull()
  for (const cmd of ['sed -n 1,40p .claude/skills/deliver/SKILL.md', 'grep -n x .claude/skills/deliver/SKILL.md', 'head -20 .claude/skills/deliver/SKILL.md', 'tail -5 skills/deliver/SKILL.md', 'cat skills/deliver/SKILL.md', "awk 'NR<9' skills/deliver/SKILL.md"]) {
    expect(skillLoad('Bash', { command: cmd })).toEqual({ name: 'deliver', method: 'slice' })
  }
  expect(skillLoad('Bash', { command: 'ls skills/deliver/SKILL.md' })).toBeNull()
  expect(skillLoad('Bash', { command: 'npm test' })).toBeNull()
  expect(skillLoad('Edit', { file_path: '/a/skills/x/SKILL.md' })).toBeNull()
  expect(addSkill([{ name: 'a', method: 'tool' }], { name: 'a', method: 'tool' })).toEqual([{ name: 'a', method: 'tool' }])
  expect(addSkill([{ name: 'a', method: 'tool' }], { name: 'a', method: 'slice' }).length).toBe(2)
})

test('brief: first 2 non-empty lines, at most 160 characters', async () => {
  expect(briefOf('\nFix the totals\n\nin the pane\nthird line')).toBe('Fix the totals / in the pane')
  const long = briefOf('x'.repeat(300))
  expect(long.length).toBe(160)
  expect(long.endsWith('…')).toBe(true)
  expect(briefOf('')).toBe('')
})

test('turn records: cost is the session cost change; newest 200; bad stored values dropped', async () => {
  const live = { startedAt: 0, startUsd: 1, calls: 4, out: 90, subs: 1, reviewers: 0, breaks: 1, skills: [] }
  expect(recordOf(live, 61_400, 1.5, 9)).toEqual({ startedAt: 0, at: 9, ms: 61_400, calls: 4, out: 90, usd: 0.5, subs: 1, skills: [], breaks: 1 })
  expect(recordOf(live, 1000, null, 9).usd).toBeNull()
  expect(recordOf({ ...live, startUsd: null }, 1000, 2, 9).usd).toBeNull()
  let list: TurnRec[] = []
  for (let i = 0; i < 210; i++) list = pushTurn(list, rec(i, 0))
  expect(list.length).toBe(200)
  expect(list[0]?.calls).toBe(10)
  expect(cleanTurns('x')).toEqual([])
  expect(cleanTurns([rec(1, 2), { at: 'x' }, null]).length).toBe(1)
})

test('file card helpers: type label, split path, left elision', async () => {
  expect(fileKind('/a/b.ts')).toBe('TS')
  expect(fileKind('x.tsx')).toBe('TSX')
  expect(fileKind('README.md')).toBe('MD')
  expect(fileKind('a/plugin.json')).toBe('{ }')
  expect(fileKind('Makefile')).toBe('FILE')
  expect(fileKind('a.markdown')).toBe('MARK')
  expect(splitPath('agents-pane/hooks/a.ts')).toEqual({ dir: 'agents-pane/hooks', name: 'a.ts' })
  expect(splitPath('README.md')).toEqual({ dir: '.', name: 'README.md' })
  expect(elideLeft('agents-pane/hooks', 24)).toBe('agents-pane/hooks')
  expect(elideLeft('agents-pane/hooks/deep/folder/much/longer', 24)).toBe('…/folder/much/longer')
  expect(elideLeft('agents-pane/hooks/deep/folder/much/longer', 24).length).toBeLessThanOrEqual(24)
})

test('model fit: size of the turn, verdict by tier gap, unknown model gives none', async () => {
  expect(needOf({ calls: 3, out: 1000, changed: 0, subs: 0 })).toBe('light')
  expect(needOf({ calls: 3, out: 1000, changed: 1, subs: 0 })).toBe('medium')
  expect(needOf({ calls: 41, out: 1000, changed: 0, subs: 0 })).toBe('heavy')
  expect(needOf({ calls: 10, out: 1000, changed: 9, subs: 0 })).toBe('heavy')
  const light = { calls: 2, out: 500, changed: 0, subs: 0 }
  const heavy = { calls: 80, out: 50_000, changed: 12, subs: 3 }
  expect(fitOf('claude-opus-5-5', light)?.verdict).toBe('over')
  expect(fitOf('claude-sonnet-5-5', light)?.verdict).toBe('fits')
  expect(fitOf('claude-haiku-5-5', light)?.verdict).toBe('fits')
  expect(fitOf('claude-sonnet-5-5', heavy)?.verdict).toBe('under')
  expect(fitOf('claude-sonnet-5-5', heavy)?.text).toBe('Sonnet · heavy turn · try Opus')
  expect(fitOf('claude-opus-5-5', heavy)?.verdict).toBe('fits')
  expect(fitOf('claude-fable-5-2', heavy)?.verdict).toBe('fits')
  expect(fitOf('claude-fable-5-2', { calls: 10, out: 5000, changed: 2, subs: 0 })?.verdict).toBe('over')
  expect(fitOf('some-other-model', light)).toBeNull()
  expect(fitSheet([])).toContain('No stored turns yet')
})

test('split rows: removed beside added, kept lines on both sides with the right offset', async () => {
  const rows = splitRows([
    { kind: ' ', n: 4, text: 'a' },
    { kind: '-', n: 5, text: 'b' },
    { kind: '+', n: 5, text: 'B' },
    { kind: '+', n: 6, text: 'C' },
    { kind: ' ', n: 6, text: 'd' },
  ])
  expect(rows.length).toBe(4)
  expect(rows[1]).toMatchObject({ left: { text: 'b' }, right: { text: 'B' } })
  expect(rows[2]).toMatchObject({ left: null, right: { text: 'C' } })
  expect(rows[3]).toMatchObject({ left: { n: 6 }, right: { n: 7 } })
  expect(changeMark({ del: 0, hunks: [{ lines: [{ kind: '+', n: 1, text: 'x' }] }] })).toBe('A')
  expect(changeMark({ del: 0, hunks: [{ lines: [{ kind: '+', n: 9, text: 'x' }] }] })).toBe('M')
  expect(changeMark({ del: 1, hunks: [] })).toBe('M')
  expect(fileTree([{ rel: 'b/x.ts' }, { rel: 'top.md' }, { rel: 'a/y.ts' }]).map(g => g.dir)).toEqual(['', 'a/', 'b/'])
})

test('review fixes: a read of a file changed earlier is not a change this turn; a new file stays A after an edit', async () => {
  const change = changeFn
  const touch = touchFn
  let list = change([], '/r/a.ts', 'main', 100, { lines: [{ kind: '+', n: 1, text: 'a' }, { kind: '+', n: 2, text: 'b' }], cut: 0 }, 2, 0)
  expect(changeMark(list[0] as never)).toBe('A')
  list = change(list, '/r/a.ts', 'main', 200, { lines: [{ kind: '-', n: 2, text: 'b' }, { kind: '+', n: 2, text: 'B' }], cut: 0 }, 1, 1)
  expect(changeMark(list[0] as never)).toBe('A')
  list = touch(list, '/r/a.ts', 'main', 500, false)
  expect(changedSince(list, 400)).toBe(0)
  expect(changedSince(list, 150)).toBe(1)
  // An existing file read first, then edited: M.
  let other = touch([], '/r/b.ts', 'main', 10, false)
  other = change(other, '/r/b.ts', 'main', 20, { lines: [{ kind: '-', n: 3, text: 'x' }, { kind: '+', n: 3, text: 'y' }], cut: 0 }, 1, 1)
  expect(changeMark(other[0] as never)).toBe('M')
  // A change with no line diff (a notebook) still counts in its turn.
  const nb = change([], '/r/n.ipynb', 'main', 700, null, 0, 0)
  expect(changedSince(nb, 650)).toBe(1)
})
