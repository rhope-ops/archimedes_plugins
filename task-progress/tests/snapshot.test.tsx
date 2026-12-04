import { expect, test } from 'claude-code/testing'

// Layout snapshots: the exact terminal rows and the desktop row's part order for fixed states, so a layout
// change shows up as a failed test. Update a pinned row only when the change is wanted.

const BAND = (bodyColumns: number) =>
  ({
    plugin: 'task-progress',
    component: 'AbovePrompt',
    props: { hasSurvey: false, isCollapsed: false, isWorking: true, maxRows: 3, bodyColumns, scroll: { offset: 0, bodyRows: 3 }, view: {} },
  }) as const

test('snapshot: terminal rows and desktop parts', async ($, on) => {
  const clock = { ms: 0 }
  const advisor = { n: 0 }
  const store = new Map<string, unknown>()
  let next = 0
  on('command.register', (_, e) => ({ value: { command: e.name } }))
  on('session.start', (_, e) => ({ cwd: e.cwd }))
  on('turn.start', (_, e) => ({ turnId: e.turnId }))
  on('turn.complete', () => ({ text: '' }))
  on('clock.every', () => ({ value: undefined }))
  on('clock.after', () => ({ value: undefined }))
  on('clock.now', () => ({ value: clock.ms }))
  on('settings.read', () => ({ value: { advisorModel: 'fable' } }))
  on('store.get', (_, e) => ({ value: store.get(e.key) }))
  on('store.set', (_, e) => (store.set(e.key, e.value), { value: undefined }))
  on('tool.call', (_, e) => {
    const a = e as unknown as Record<string, unknown>
    if (e.tool === 'TaskCreate') return { result: { task: { id: String(++next), subject: String(a.subject) } } }
    if (e.tool === 'TaskUpdate') return { result: { success: true, taskId: String(a.taskId), updatedFields: [] } }
    return { result: {} }
  })
  on('turn.step', async function* (_, e) {
    const n = advisor.n
    advisor.n = 0
    return {
      turnId: e.turnId,
      index: e.index,
      answer: '',
      toolUses: [],
      serverToolUses: Array.from({ length: n }, (_, i) => ({ id: `a${i}`, name: 'advisor', input: {}, startedAt: 0, endedAt: 1 })),
      stopReason: 'end_turn',
      usage: null,
    }
  })
  const terminal = async (cols: number) => {
    const ui = await $.ui.mount({ ...BAND(cols), surface: 'terminal' })
    const r = (await ui.findAll({ type: 'Text' })).map(t => t.text ?? '').join('')
    await ui.unmount()
    return r
  }
  const parts = async () => {
    const ui = await $.ui.mount({ ...BAND(120), surface: 'desktop' })
    const keys = (await ui.findAll({ type: 'Box' })).map(b => b.key ?? '').filter(k => k !== '')
    await ui.unmount()
    return keys
  }

  await $.session.start({ cwd: '/repo', surface: 'terminal', isInteractive: true })
  await $.turn.start({ text: 'go', turnId: 't1' })
  for (let i = 0; i < 3; i++) await $.tool.call({ tool: 'TaskCreate', subject: `Task ${i + 1}`, description: 'x' })
  clock.ms = 30_000
  await $.tool.call({ tool: 'TaskUpdate', taskId: '1', status: 'completed' })
  await $.tool.call({ tool: 'TaskUpdate', taskId: '2', status: 'in_progress', activeForm: 'Writing the parser' } as never)
  advisor.n = 2
  clock.ms = 40_000
  for await (const _ of $.turn.step({ turnId: 't1', index: 0, model: 'claude-opus-5-5', messageCount: 1 })) {
    // drain
  }
  clock.ms = 100_000
  // Each state is drawn once, in this order: a redraw of a running band may ease the fill on.
  expect(await terminal(100)).toBe('◐ 1:40 step 2 of 3 · Writing the pa…  ✦ Fable 2 · 1m ████▉░░░░░░░░░░░░░░░ 25% · ~3m20s left · plan 1')
  expect(await parts()).toEqual(['row', 'fill', 'edge', 'head', 'goal', 'advisor', 'metrics'])
  clock.ms = 150_000
  await $.turn.complete({ turnId: 't1', reason: 'answer', answer: '', durationMs: 1, isAborted: false })
  expect(await terminal(100)).toBe('● 2:30 step 2 of 3 · Writing the parser    ✦ Fable 2 · 1m ████████████████████ est 1m30s 1.7× slower')
  // Narrow: the chip gives way first.
  expect(await terminal(60)).not.toContain('Fable')
})
