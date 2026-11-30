import { expect, test } from 'claude-code/testing'

import { calibrate, cleanRecords, duration, estimate, guessOf, median, pushRecord, upsertRecord } from '../hooks/eta'
import type { EtaRecord } from '../hooks/eta'

test('no task done in this turn: no estimate', async () => {
  expect(estimate(60_000, { total: 0, done: 0, doneThisTurn: 0 })).toEqual({ kind: 'learning' })
  // Tasks done in an earlier turn do not count: their time is not in this turn's clock.
  expect(estimate(60_000, { total: 5, done: 2, doneThisTurn: 0 })).toEqual({ kind: 'learning' })
  // All done: nothing left to estimate.
  expect(estimate(60_000, { total: 2, done: 2, doneThisTurn: 2 })).toEqual({ kind: 'learning' })
})

test('time per task done in this turn times tasks left', async () => {
  const e = estimate(60_000, { total: 5, done: 2, doneThisTurn: 2 })
  expect(e).toEqual({ kind: 'eta', leftMs: 90_000, basis: 'plan', samples: 2 })
})

test('durations', async () => {
  expect(duration(45_000)).toBe('45s')
  expect(duration(240_000)).toBe('4m')
  expect(duration(90_000)).toBe('1m30s')
  expect(duration(725_000)).toBe('12m')
  expect(duration(5_400_000)).toBe('1h30')
})

test('no task done, but a guess from the prompt: the time left is the guess minus the clock', async () => {
  const none = { total: 0, done: 0, doneThisTurn: 0 }
  expect(estimate(30_000, none, 120_000)).toEqual({ kind: 'eta', leftMs: 90_000, basis: 'guess', samples: 0 })
  // Tasks done in this turn win over the guess.
  expect(estimate(60_000, { total: 5, done: 2, doneThisTurn: 2 }, 600_000)).toMatchObject({ basis: 'plan', leftMs: 90_000 })
})

test('a turn that outruns its guess keeps time left, so the bar never reaches 100% early', async () => {
  const none = { total: 0, done: 0, doneThisTurn: 0 }
  for (const elapsed of [120_000, 300_000, 3_600_000]) {
    const e = estimate(elapsed, none, 120_000)
    expect(e.kind).toBe('eta')
    if (e.kind === 'eta') expect(elapsed / (elapsed + e.leftMs)).toBeLessThan(0.9)
  }
})

test('the guess is read from "seconds: N" and refused when absurd', async () => {
  expect(guessOf('Polish the pane\nseconds: 90')).toBe(90_000)
  expect(guessOf('Polish the pane')).toBeNull()
  expect(guessOf('x\nseconds: 1')).toBeNull()
  expect(guessOf('x\nseconds: 99999')).toBeNull()
})

const rec = (guess: number | null, actual: number): EtaRecord => ({ guess, actual, tasks: 0 })

test('median: odd, even, empty', async () => {
  expect(median([3, 1, 2])).toBe(2)
  expect(median([4, 1, 2, 3])).toBe(2.5)
  expect(median([])).toBeNull()
})

test('calibration: fewer than 5 samples keeps the raw guess', async () => {
  const four = [rec(60, 120), rec(60, 120), rec(60, 120), rec(60, 120)]
  expect(calibrate(90_000, four)).toEqual({ ms: 90_000, samples: 0 })
  // A record with no guess is not a sample.
  expect(calibrate(90_000, [...four, rec(null, 500)])).toEqual({ ms: 90_000, samples: 0 })
})

test('calibration: guess times the median of actual/guess, from 5 samples', async () => {
  const five = [rec(60, 120), rec(60, 120), rec(100, 100), rec(50, 200), rec(10, 5), rec(null, 999)]
  // Ratios 2, 2, 1, 4, 0.5: median 2.
  expect(calibrate(90_000, five)).toEqual({ ms: 180_000, samples: 5 })
})

test('estimate uses the calibrated guess and reports the sample count', async () => {
  const none = { total: 0, done: 0, doneThisTurn: 0 }
  const five = Array.from({ length: 5 }, () => rec(60, 120))
  expect(estimate(30_000, none, 100_000, five)).toEqual({ kind: 'eta', leftMs: 170_000, basis: 'guess', samples: 5 })
  // A plan-based estimate still wins.
  expect(estimate(60_000, { total: 5, done: 2, doneThisTurn: 2 }, 600_000, five)).toMatchObject({ basis: 'plan', leftMs: 90_000 })
})

test('records: newest 50 kept; bad stored values dropped', async () => {
  let list: EtaRecord[] = []
  for (let i = 0; i < 60; i++) list = pushRecord(list, rec(10, i))
  expect(list.length).toBe(50)
  expect(list[0]?.actual).toBe(10)
  expect(list[49]?.actual).toBe(59)
  expect(cleanRecords('x')).toEqual([])
  expect(cleanRecords([{ guess: 5, actual: 9, tasks: 2 }, { actual: 'a' }, null])).toEqual([{ guess: 5, actual: 9, tasks: 2 }])
})

test('upsertRecord: the same start replaces the last record; a new start adds one', async () => {
  const a = { guess: 10, actual: 5, tasks: 0, startedAt: 100 }
  expect(upsertRecord([a], { ...a, actual: 9 })).toEqual([{ ...a, actual: 9 }])
  expect(upsertRecord([a], { ...a, startedAt: 200 }).length).toBe(2)
  expect(upsertRecord([{ guess: 1, actual: 1, tasks: 0 }], { ...a }).length).toBe(2)
})
