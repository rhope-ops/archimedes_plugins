import { expect, test } from 'claude-code/testing'

import { duration, estimate, guessOf } from '../hooks/eta'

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
