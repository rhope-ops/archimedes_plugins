import { expect, test } from 'claude-code/testing'

const BAND = {
  plugin: 'task-progress',
  component: 'AbovePrompt',
  props: {
    hasSurvey: false,
    isCollapsed: false,
    isWorking: true,
    maxRows: 3,
    bodyColumns: 80,
    scroll: { offset: 0, bodyRows: 3 },
    view: {},
  },
} as const

const DONE = { reason: 'answer', answer: '', durationMs: 1000, isAborted: false } as const

test('the band shows the running tool; with no task done there is no estimate', async ($, on) => {
  let clockMs = 0
  const store = new Map<string, unknown>()
  on('command.register', (_, e) => ({ value: { command: e.name } }))
  on('session.start', (_, e) => ({ cwd: e.cwd }))
  on('turn.start', (_, e) => ({ turnId: e.turnId }))
  on('turn.complete', () => ({ text: '' }))
  on('tool.call', () => ({ result: {} }))
  on('clock.every', () => ({ value: undefined }))
  on('clock.now', () => ({ value: clockMs }))
  on('agent.list', () => ({ value: [] }))
  on('store.get', (_, e) => ({ value: store.get(e.key) }))
  on('store.set', (_, e) => (store.set(e.key, e.value), { value: undefined }))

  await $.session.start({ cwd: '/', surface: 'terminal', isInteractive: true })

  // First turn: no history yet.
  await $.turn.start({ text: 'go', turnId: 't1' })
  await $.tool.call({ tool: 'Bash', command: 'npm test', description: 'Run tests' })
  {
    const ui = await $.ui.mount({ ...BAND, surface: 'terminal' })
    // No history yet: no estimate and no "learning" label; the meter sweeps.
    expect(await ui.find({ type: 'Text', text: /learning/ })).toBeUndefined()
    await ui.unmount()
  }
  {
    // Desktop: one row: clock, goal, slim meter. No step counts, and no row for the tool.
    const ui = await $.ui.mount({ ...BAND, surface: 'desktop' })
    expect((await ui.find({ key: 'row' }))?.text).not.toContain('learning')
    expect(await ui.find({ key: 'row2' })).toBeUndefined()
    expect((await ui.findAll({ type: 'Text' })).map(t => t.text ?? '').join(' ')).not.toContain('steps')
    await ui.unmount()
  }
  clockMs = 60_000
  await $.turn.complete({ turnId: 't1', ...DONE })

  // Later turns with no task list: still no estimate. Each finished turn leaves one record in the store.
  for (const id of ['t2', 't3', 't4', 't5']) {
    clockMs += 1000
    await $.turn.start({ text: 'go', turnId: id })
    clockMs += 60_000
    await $.turn.complete({ turnId: id, ...DONE })
  }
  expect(store.get('eta-history')).toEqual(Array.from({ length: 5 }, () => ({ guess: null, actual: expect.any(Number), tasks: 0, startedAt: expect.any(Number) })))
  const end = await $.ui.mount({ ...BAND, surface: 'terminal' })
  // Done with no estimate: the outcome alone, green.
  const doneText = await end.find({ type: 'Text', text: /Done/ })
  expect(doneText?.props?.color).toBe('green')
  expect((await end.findAll({ type: 'Text' })).map(t => t.text ?? '').join(' ')).not.toContain('est ')
  await end.unmount()
})

type Body = Extract<Parameters<typeof test>[1], (...args: never[]) => unknown>
type Status = 'pending' | 'in_progress' | 'completed' | 'deleted'

// An engine stand-in whose task tools answer as the real ones do.
function taskEngine(on: Parameters<Body>[1], clock: { ms: number }, saved?: unknown) {
  let nextId = 0
  const known = new Set<string>()
  on('command.register', (_, e) => ({ value: { command: e.name } }))
  on('session.start', (_, e) => ({ cwd: e.cwd }))
  on('turn.start', (_, e) => ({ turnId: e.turnId }))
  on('turn.complete', () => ({ text: '' }))
  on('clock.every', () => ({ value: undefined }))
  on('clock.now', () => ({ value: clock.ms }))
  on('agent.list', () => ({ value: [] }))
  on('store.get', () => ({ value: saved }))
  on('store.set', () => ({ value: undefined }))
  on('tool.call', (_, e) => {
    const a = e as unknown as Record<string, unknown>
    if (e.tool === 'TaskCreate') {
      const id = String(++nextId)
      known.add(id)
      return { result: { task: { id, subject: String(a.subject) } } }
    }
    if (e.tool === 'TaskUpdate') {
      const ok = known.has(String(a.taskId))
      return { result: { success: ok, taskId: String(a.taskId), updatedFields: [] } }
    }
    if (e.tool === 'TodoWrite') return { result: { oldTodos: [], newTodos: a.todos } }
    return { result: {} }
  })
}

async function band($: Parameters<Body>[0]) {
  const ui = await $.ui.mount({ ...BAND, surface: 'terminal' })
  const eta = (await ui.find({ type: 'Text', text: /left|learning|longer/ }))?.text?.trim()
    await ui.unmount()
  return { eta }
}

const create = (s: string) => ({ tool: 'TaskCreate', subject: s, description: s }) as const
const set = (taskId: string, status: Status) => ({ tool: 'TaskUpdate', taskId, status }) as const
const END = { reason: 'answer', answer: '', durationMs: 1, isAborted: false } as const

test('a task list drives the ETA', async ($, on) => {
  const clock = { ms: 0 }
  taskEngine(on, clock)
  await $.session.start({ cwd: '/', surface: 'terminal', isInteractive: true })
  await $.turn.start({ text: 'build it', turnId: 't1' })
  for (const s of ['a', 'b', 'c', 'd']) await $.tool.call(create(s))
  clock.ms = 30_000
  await $.tool.call(set('1', 'completed'))
  // 30 s for 1 task, 3 tasks left: 90 s.
  const b = await band($)
  expect(b.eta).toContain('~1m30s left')
})

test('a new list in a later turn still drives the ETA', async ($, on) => {
  const clock = { ms: 0 }
  taskEngine(on, clock)
  await $.session.start({ cwd: '/', surface: 'terminal', isInteractive: true })
  await $.turn.start({ text: 'one', turnId: 't1' })
  await $.tool.call(create('a'))
  await $.tool.call(create('b'))
  await $.tool.call(set('1', 'completed'))
  await $.tool.call(set('2', 'completed'))
  await $.turn.complete({ turnId: 't1', ...END })

  clock.ms = 100_000
  await $.turn.start({ text: 'two', turnId: 't2' })
  for (const s of ['c', 'd', 'e']) await $.tool.call(create(s))
  clock.ms = 120_000
  await $.tool.call(set('5', 'completed'))
  // 20 s for 1 task of the new list, 2 left: 40 s.
  const b = await band($)
  expect(b.eta).toContain('~40s left')
})

test('TodoWrite replaces the list, and a new list counts in its own turn', async ($, on) => {
  const clock = { ms: 0 }
  taskEngine(on, clock)
  const todo = (done: number, all: number) => ({
    tool: 'TodoWrite' as const,
    todos: Array.from({ length: all }, (_, i) => ({
      content: `step ${i}`,
      status: (i < done ? 'completed' : 'pending') as 'completed' | 'pending',
      activeForm: `doing ${i}`,
    })),
  })
  await $.session.start({ cwd: '/', surface: 'terminal', isInteractive: true })
  await $.turn.start({ text: 'one', turnId: 't1' })
  await $.tool.call(todo(4, 4))
  await $.turn.complete({ turnId: 't1', ...END })

  clock.ms = 50_000
  await $.turn.start({ text: 'two', turnId: 't2' })
  await $.tool.call(todo(0, 3))
  clock.ms = 60_000
  await $.tool.call(todo(1, 3))
  // 10 s for 1 task, 2 left: 20 s.
  expect((await band($)).eta).toContain('~20s left')
})

test('a reopened task, an unknown id and a failed update count for nothing', async ($, on) => {
  const clock = { ms: 0 }
  taskEngine(on, clock)
  await $.session.start({ cwd: '/', surface: 'terminal', isInteractive: true })
  await $.turn.start({ text: 'go', turnId: 't1' })
  for (const s of ['a', 'b', 'c']) await $.tool.call(create(s))
  clock.ms = 30_000
  await $.tool.call(set('1', 'completed'))
  await $.tool.call(set('1', 'in_progress'))
  await $.tool.call(set('99', 'deleted'))
  await $.tool.call(set('98', 'completed'))
  const b = await band($)
  // 0 done, 3 tasks: no estimate by tasks yet.
  expect(b.eta ?? '').toBe('')
})

test('parallel task calls lose no update', async ($, on) => {
  const clock = { ms: 0 }
  taskEngine(on, clock)
  await $.session.start({ cwd: '/', surface: 'terminal', isInteractive: true })
  await $.turn.start({ text: 'go', turnId: 't1' })
  await Promise.all(['a', 'b', 'c', 'd'].map(s => $.tool.call(create(s))))
  clock.ms = 20_000
  await Promise.all([$.tool.call(set('1', 'completed')), $.tool.call(set('2', 'completed'))])
  const b = await band($)
  // 20 s for 2 tasks, 2 left: 20 s.
  expect(b.eta).toContain('~20s left')
})

test('todos with the same text stay separate tasks', async ($, on) => {
  const clock = { ms: 0 }
  taskEngine(on, clock)
  const todos = (done: number) => ({
    tool: 'TodoWrite' as const,
    todos: [0, 1, 2, 3].map(i => ({
      content: 'run tests',
      status: (i < done ? 'completed' : 'pending') as 'completed' | 'pending',
      activeForm: 'running tests',
    })),
  })
  await $.session.start({ cwd: '/', surface: 'terminal', isInteractive: true })
  await $.turn.start({ text: 'go', turnId: 't1' })
  await $.tool.call(todos(0))
  clock.ms = 20_000
  await $.tool.call(todos(2))
  // 10 s per task, 2 left: 20 s.
  expect((await band($)).eta).toContain('~20s left')
})

test('the band shows the goal, not "Thinking": the model summary, then the task in progress', async ($, on) => {
  const asked: string[] = []
  on('command.register', (_, e) => ({ value: { command: e.name } }))
  on('session.start', (_, e) => ({ cwd: e.cwd }))
  on('turn.start', (_, e) => ({ turnId: e.turnId }))
  on('turn.step', async function* () {
    return { stop: 'end_turn' } as never
  })
  on('turn.complete', () => ({ text: '' }))
  on('tool.call', (_, e) => ({ result: e.tool === 'TaskCreate' ? { task: { id: '1' } } : { success: true } }))
  on('clock.every', () => ({ value: undefined }))
  on('clock.after', () => ({ value: undefined }))
  on('clock.now', () => ({ value: 0 }))
  on('agent.list', () => ({ value: [] }))
  on('store.get', () => ({ value: undefined }))
  on('store.set', () => ({ value: undefined }))
  on('model.complete', (_, e) => {
    asked.push(e.prompt)
    return { value: { isAnswered: true, text: '"Polish the subagents pane."\n', usage: {} } as never }
  })
  const texts = async (surface: 'desktop' | 'terminal') => {
    const ui = await $.ui.mount({ ...BAND, surface })
    const all = (await ui.findAll({ type: 'Text' })).map(t => t.text ?? '').join(' | ')
    await ui.unmount()
    return all
  }

  await $.session.start({ cwd: '/', surface: 'desktop', isInteractive: true })
  await $.turn.start({ text: 'make the subagents pane show all totals', turnId: 't1' })
  expect(asked).toEqual(['make the subagents pane show all totals'])
  for (const surface of ['desktop', 'terminal'] as const) {
    const all = await texts(surface)
    expect(all).toContain('Polish the subagents pane')
    expect(all).not.toContain('Thinking')
  }

  await $.tool.call({ tool: 'Bash', command: 'npm test', description: 'Run tests' })
  // A running tool does not show: the band is one row, the goal alone.
  for (const surface of ['desktop', 'terminal'] as const) {
    const all = await texts(surface)
    expect(all).toContain('Polish the subagents pane')
    expect(all).not.toContain('Bash: Run tests')
  }

  // A task in progress names the goal instead.
  await $.tool.call({ tool: 'TaskCreate', subject: 'Fix totals', description: 'x', activeForm: 'Fixing the totals' })
  await $.tool.call({ tool: 'TaskUpdate', taskId: '1', status: 'in_progress' })
  expect(await texts('desktop')).toContain('Fixing the totals')

  // A short reply keeps the goal and asks no model.
  await $.turn.complete({ turnId: 't1', reason: 'answer', answer: '', durationMs: 1000, isAborted: false })
  await $.tool.call({ tool: 'TaskUpdate', taskId: '1', status: 'completed' })
  await $.turn.start({ text: 'yes', turnId: 't2' })
  expect(asked.length).toBe(1)
  expect(await texts('desktop')).toContain('Polish the subagents pane')
})

test('the goal line shows the step and the task in progress', async ($, on) => {
  const clock = { ms: 0 }
  taskEngine(on, clock)
  await $.session.start({ cwd: '/', surface: 'terminal', isInteractive: true })
  await $.turn.start({ text: 'go', turnId: 't1' })
  for (const s of ['a', 'b', 'c']) await $.tool.call(create(s))
  await $.tool.call(set('1', 'completed'))
  await $.tool.call(set('2', 'in_progress'))
  const ui = await $.ui.mount({ ...BAND, surface: 'desktop' })
  const all = (await ui.findAll({ type: 'Text' })).map(t => t.text ?? '').join(' | ')
  await ui.unmount()
  expect(all).toContain('step 2 of 3 · b')
})

test('stored turns calibrate the guess and the band shows the sample count', async ($, on) => {
  const clock = { ms: 0 }
  // Five stored turns, each twice as long as its guess.
  taskEngine(on, clock, Array.from({ length: 5 }, () => ({ guess: 60, actual: 120, tasks: 3 })))
  on('model.complete', () => ({ value: { isAnswered: true, text: 'Polish the pane\nseconds: 100', usage: {} } as never }))
  on('clock.after', () => ({ value: undefined }))
  await $.session.start({ cwd: '/', surface: 'terminal', isInteractive: true })
  await $.turn.start({ text: 'make the pane better please', turnId: 't1' })
  clock.ms = 10_000
  // Guess 100 s x 2 = 200 s, less 10 s on the clock.
  expect((await band($)).eta).toContain('~3m10s left · guess cal 5')
})

// An engine stand-in for the goal and clock tests: the answer of the goal model and the clock are set by the test.
function goalEngine(on: Parameters<Body>[1], env: { ms: number; answer: string; asked: string[]; store?: Map<string, unknown> }) {
  on('command.register', (_, e) => ({ value: { command: e.name } }))
  on('session.start', (_, e) => ({ cwd: e.cwd }))
  on('turn.start', (_, e) => ({ turnId: e.turnId }))
  on('turn.complete', () => ({ text: '' }))
  on('tool.call', () => ({ result: {} }))
  on('clock.every', () => ({ value: undefined }))
  on('clock.after', () => ({ value: undefined }))
  on('clock.now', () => ({ value: env.ms }))
  on('agent.list', () => ({ value: [] }))
  on('store.get', () => ({ value: undefined }))
  on('store.set', (_, e) => (env.store?.set(e.key, e.value), { value: undefined }))
  on('model.complete', (_, e) => {
    env.asked.push(e.prompt)
    return { value: { isAnswered: true, text: env.answer, usage: {} } as never }
  })
}
const bandText = async ($: Parameters<Body>[0]) => {
  const ui = await $.ui.mount({ ...BAND, surface: 'desktop' })
  const all = (await ui.findAll({ type: 'Text' })).map(t => t.text ?? '').join(' | ')
  await ui.unmount()
  return all
}

test('a notification does not ask the goal model and keeps the goal', async ($, on) => {
  const env = { ms: 0, answer: 'Polish the pane\nseconds: 60', asked: [] as string[] }
  goalEngine(on, env)
  await $.session.start({ cwd: '/', surface: 'desktop', isInteractive: true })
  await $.turn.start({ text: 'make the pane show all totals', turnId: 't1' })
  await $.turn.complete({ turnId: 't1', ...DONE })
  env.ms = 200_000
  await $.turn.start({ text: '<task-notification>agent done</task-notification>', turnId: 't2' })
  expect(env.asked.length).toBe(1)
  expect(await bandText($)).toContain('Polish the pane')
})

test('the model says unclear: the band never shows that text; fallbacks in order', async ($, on) => {
  const env = { ms: 0, answer: 'Goal phrase unclear', asked: [] as string[] }
  goalEngine(on, env)
  await $.session.start({ cwd: '/', surface: 'desktop', isInteractive: true })
  // No earlier goal: the first 7 words of the prompt.
  await $.turn.start({ text: 'please check the totals in the side pane now and again', turnId: 't1' })
  let all = await bandText($)
  expect(all).not.toContain('unclear')
  expect(all).toContain('please check the totals in the side')
  await $.turn.complete({ turnId: 't1', ...DONE })
  // An earlier goal: it stays.
  env.answer = 'Check the totals\nseconds: 30'
  env.ms = 500_000
  await $.turn.start({ text: 'another typed request that is long enough', turnId: 't2' })
  expect(await bandText($)).toContain('Check the totals')
  await $.turn.complete({ turnId: 't2', ...DONE })
  env.answer = 'none'
  env.ms = 900_000
  await $.turn.start({ text: 'something else that is long enough', turnId: 't3' })
  all = await bandText($)
  expect(all).toContain('Check the totals')
  expect(all).not.toContain('none')
  // A task in progress wins.
  await $.tool.call({ tool: 'TodoWrite', todos: [{ content: 'Fix totals', status: 'in_progress', activeForm: 'Fixing the totals' }] })
  expect(await bandText($)).toContain('step 1 of 1 · Fixing the totals')
})

test('the clock shows the whole turn: mid-turn and notification turn.start continue it; a typed prompt restarts it', async ($, on) => {
  const env = { ms: 0, answer: 'none', asked: [] as string[] }
  goalEngine(on, env)
  await $.session.start({ cwd: '/', surface: 'desktop', isInteractive: true })
  await $.turn.start({ text: 'first typed request here', turnId: 't1' })
  env.ms = 30_000
  // A message in the middle of the turn.
  await $.turn.start({ text: 'one more thing please', turnId: 't2' })
  expect(await bandText($)).toContain('0:30')
  await $.turn.complete({ turnId: 't2', ...DONE })
  // A notification 60 s after the end continues the same clock.
  env.ms = 90_000
  await $.turn.start({ text: '<task-notification>done</task-notification>', turnId: 't3' })
  expect(await bandText($)).toContain('1:30')
  await $.turn.complete({ turnId: 't3', ...DONE })
  // A notification after 120 s, and a typed prompt, start at 0:00.
  env.ms = 500_000
  await $.turn.start({ text: '<task-notification>late</task-notification>', turnId: 't4' })
  expect(await bandText($)).toContain('0:00')
  await $.turn.complete({ turnId: 't4', ...DONE })
  env.ms = 510_000
  await $.turn.start({ text: 'a fresh typed prompt', turnId: 't5' })
  expect(await bandText($)).toContain('0:00')
})

test('a continued turn replaces its ETA record, never adds a second one', async ($, on) => {
  const store = new Map<string, unknown>()
  const env = { ms: 0, answer: 'none', asked: [] as string[], store }
  goalEngine(on, env)
  await $.session.start({ cwd: '/', surface: 'desktop', isInteractive: true })
  await $.turn.start({ text: 'first typed request here', turnId: 't1' })
  env.ms = 30_000
  await $.turn.complete({ turnId: 't1', ...DONE })
  // 30 s idle, then 30 s more work: the record holds 60 s, not 90 s.
  env.ms = 60_000
  await $.turn.start({ text: '<task-notification>done</task-notification>', turnId: 't2' })
  env.ms = 90_000
  await $.turn.complete({ turnId: 't2', ...DONE })
  const list = store.get('eta-history') as { actual: number }[]
  expect(list.length).toBe(1)
  expect(list[0]?.actual).toBe(60)
})

test('two idle gaps in one turn: the stored length leaves out both', async ($, on) => {
  const store = new Map<string, unknown>()
  const env = { ms: 0, answer: 'none', asked: [] as string[], store }
  goalEngine(on, env)
  await $.session.start({ cwd: '/', surface: 'desktop', isInteractive: true })
  await $.turn.start({ text: 'first typed request here', turnId: 't1' })
  env.ms = 30_000
  await $.turn.complete({ turnId: 't1', ...DONE })
  env.ms = 60_000
  await $.turn.start({ text: '<task-notification>one</task-notification>', turnId: 't2' })
  env.ms = 90_000
  await $.turn.complete({ turnId: 't2', ...DONE })
  env.ms = 120_000
  await $.turn.start({ text: '<task-notification>two</task-notification>', turnId: 't3' })
  env.ms = 150_000
  await $.turn.complete({ turnId: 't3', ...DONE })
  const list = store.get('eta-history') as { actual: number }[]
  expect(list.length).toBe(1)
  // 30 s + 30 s + 30 s of work; 60 s idle left out.
  expect(list[0]?.actual).toBe(90)
})
