import { expect, test } from 'claude-code/testing'

import { estimate, rough } from '../hooks/view'

// Text renders of each state, pinned: a layout change shows up as a failed test.

const BAND = (bodyColumns: number) =>
  ({
    plugin: 'task-progress',
    component: 'AbovePrompt',
    props: { hasSurvey: false, isCollapsed: false, isWorking: true, maxRows: 3, bodyColumns, scroll: { offset: 0, bodyRows: 3 }, view: {} },
  }) as const

async function engine($: any, on: any) {
  const clock = { ms: 0 }
  let next = 0
  on('command.register', (_: unknown, e: { name: string }) => ({ value: { command: e.name } }))
  on('session.start', (_: unknown, e: { cwd: string }) => ({ cwd: e.cwd }))
  on('turn.start', (_: unknown, e: { turnId: string }) => ({ turnId: e.turnId }))
  on('turn.complete', () => ({ text: '' }))
  on('clock.every', () => ({ value: undefined }))
  on('clock.now', () => ({ value: clock.ms }))
  on('tool.call', (_: unknown, e: { tool: string }) => {
    const a = e as unknown as Record<string, unknown>
    if (e.tool === 'TaskCreate') return { result: { task: { id: String(++next), subject: String(a.subject) } } }
    if (e.tool === 'TaskUpdate') return { result: { success: true, taskId: String(a.taskId), updatedFields: [] } }
    return { result: {} }
  })
  await $.session.start({ cwd: '/repo', surface: 'terminal', isInteractive: true })
  const terminal = async (cols = 80) => {
    const ui = await $.ui.mount({ ...BAND(cols), surface: 'terminal' })
    const r = (await ui.findAll({ type: 'Text' })).map((t: { text?: string }) => t.text ?? '').join('')
    await ui.unmount()
    return r.trimEnd()
  }
  const desktop = async () => {
    const ui = await $.ui.mount({ ...BAND(120), surface: 'desktop' })
    const keys = (await ui.findAll({ type: 'Box' })).map((b: { key?: string }) => b.key ?? '').filter((k: string) => k !== '')
    const text = (await ui.findAll({ type: 'Text' })).map((t: { text?: string }) => t.text ?? '').join(' | ')
    await ui.unmount()
    return { keys, text }
  }
  return { clock, terminal, desktop }
}

test('the row in each state (text renders)', async ($, on) => {
  const env = await engine($, on)
  // No turn yet: no row.
  expect(await env.terminal()).toBe('')

  await $.turn.start({ text: 'fix the pane', turnId: 't1' })
  env.clock.ms = 41_000
  await $.tool.call({ tool: 'Read', file_path: '/repo/README.md' } as never)
  // No task list: the last thing that ran, no percent, no estimate.
  expect(await env.terminal()).toBe('◓ 0:41  Read: /repo/README.md')

  for (let i = 0; i < 4; i++) await $.tool.call({ tool: 'TaskCreate', subject: `Task ${i + 1}`, description: 'x' } as never)
  env.clock.ms = 60_000
  await $.tool.call({ tool: 'TaskUpdate', taskId: '1', status: 'completed' } as never)
  await $.tool.call({ tool: 'TaskUpdate', taskId: '2', status: 'in_progress', activeForm: 'Writing the pane tests' } as never)
  env.clock.ms = 192_000
  // 1 of 4 done in 3:12: 3 left × 3:12 each ≈ 10m, labeled as an estimate.
  expect(await env.terminal()).toBe('◐ 3:12  step 2/4 · Writing the pane tests                       ~10m left (est.)')
  const d = await env.desktop()
  expect(d.keys).toEqual(['row', 'fill', 'head', 'text', 'right'])
  expect(d.text).toBe('◐ 3:12 | step 2/4 · Writing the pane tests | ~10m left (est.)')
  // Narrow: the estimate gives way first.
  expect(await env.terminal(40)).toBe('◐ 3:12  step 2/4 · Writing the pane tes…')

  env.clock.ms = 570_000
  await $.turn.complete({ turnId: 't1', reason: 'answer', answer: '', durationMs: 1, isAborted: false } as never)
  expect(await env.terminal()).toBe('✓ 9:30  Done · 1/4 tasks')

  await $.turn.start({ text: 'next thing', turnId: 't2' })
  env.clock.ms = 700_000
  await $.turn.complete({ turnId: 't2', reason: 'aborted', answer: '', durationMs: 1, isAborted: true } as never)
  expect(await env.terminal()).toBe('✕ 2:10  Stopped')
})

test('a notification soon after the end continues the clock; a typed prompt starts it again', async ($, on) => {
  const env = await engine($, on)
  await $.turn.start({ text: 'go', turnId: 't1' })
  env.clock.ms = 30_000
  await $.turn.complete({ turnId: 't1', reason: 'answer', answer: '', durationMs: 1, isAborted: false } as never)
  env.clock.ms = 60_000
  await $.turn.start({ text: '<task-notification>done</task-notification>', turnId: 't2' })
  expect(await env.terminal()).toContain('1:00')
  await $.turn.complete({ turnId: 't2', reason: 'answer', answer: '', durationMs: 1, isAborted: false } as never)
  env.clock.ms = 90_000
  await $.turn.start({ text: 'a new prompt', turnId: 't3' })
  expect(await env.terminal()).toContain('0:00')
})

test('/progress hides and shows the row', async ($, on) => {
  const env = await engine($, on)
  await $.turn.start({ text: 'go', turnId: 't1' })
  expect(await env.terminal()).not.toBe('')
  await $.command.run({ command: 'progress', args: '' } as never)
  expect(await env.terminal()).toBe('')
})

test('estimate: a fact share and an estimated time, none before a task is done', async () => {
  const t = (s: 'pending' | 'completed') => ({ id: Math.random().toString(), status: s, title: '' })
  expect(estimate([], 0, 1000)).toEqual({ frac: null, leftMs: null })
  expect(estimate([t('completed'), t('pending')], 0, 1000)).toEqual({ frac: 0.5, leftMs: null })
  expect(estimate([t('completed'), t('pending'), t('pending')], 1, 60_000)).toEqual({ frac: 1 / 3, leftMs: 120_000 })
  expect(estimate([t('completed')], 1, 60_000).leftMs).toBe(null)
  expect(rough(4_000)).toBe('~10s')
  expect(rough(125_000)).toBe('~2m')
})
