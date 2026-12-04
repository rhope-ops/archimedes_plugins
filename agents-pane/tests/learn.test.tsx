import { expect, test } from 'claude-code/testing'

import { fitSheet } from '../hooks/metrics'

const PANE = {
  plugin: 'agents-pane',
  component: 'Pane',
  requestId: 'agents-pane',
  props: { title: 'Agents & files', isFocused: false, bodyColumns: 50, placement: 'dock', scroll: { offset: 0, bodyRows: 30 }, view: {} },
} as const

const usage = (input: number, output: number, cacheWrite = 0) => ({ model: 'claude-sonnet-5-5', input_tokens: input, output_tokens: output, cache_read_input_tokens: 0, cache_creation_input_tokens: cacheWrite })
const agent = (id: string, type: string, status: string, usd: number) => ({
  id,
  description: `Task ${id}`,
  type,
  status,
  kind: 'local_agent',
  taskStatus: status === 'running' ? 'running' : 'completed',
  label: `Task ${id}`,
  startTime: 1,
  cwd: '/',
  model: 'claude-sonnet-5-5',
  tokenCount: 0,
  tokenSamples: [],
  usage: [usage(10, 20)],
  cost: { usd },
})

type Env = { spawnIds: string[]; sessionUsd: number; list: unknown[]; stepUsage: ReturnType<typeof usage> | null; store: Map<string, unknown>; files: Map<string, string> }

async function engine($: any, on: any, cwd = '/'): Promise<Env> {
  const env: Env = { spawnIds: [], sessionUsd: 1, list: [], stepUsage: usage(100, 50), store: new Map(), files: new Map() }
  on('command.register', (_: unknown, e: { name: string }) => ({ value: { command: e.name } }))
  on('session.start', (_: unknown, e: { cwd: string }) => ({ cwd: e.cwd }))
  on('clock.every', () => ({ value: undefined }))
  on('clock.after', () => ({ value: undefined }))
  on('session.id', () => ({ value: 'sess-1' }))
  on('agent.list', () => ({ value: env.list as never }))
  on('session.usage', () => ({ value: { startedAt: 0, context: {}, rateLimits: [], cost: { usd: env.sessionUsd } } as never }))
  on('store.get', (_: unknown, e: { key: string }) => ({ value: env.store.get(e.key) }))
  on('store.set', (_: unknown, e: { key: string; value: unknown }) => (env.store.set(e.key, e.value), { value: undefined }))
  on('env.get', (_: unknown, e: { name: string }) => ({ value: e.name === 'HOME' ? '/h' : undefined }))
  on('fs.write', (_: unknown, e: { path: string; text: string }) => (env.files.set(e.path, e.text), { value: undefined }))
  on('turn.start', (_: unknown, e: { turnId: string }) => ({ turnId: e.turnId }))
  on('turn.complete', () => ({ text: '' }))
  on('tool.call', () => ({ result: {} }))
  on('agent.spawn', (_: unknown, e: { subagentType: string }) => ({ agentId: env.spawnIds.shift() ?? (e.subagentType === 'reviewer' ? 'r1' : 'w1'), model: 'sonnet' }) as never)
  on('turn.step', async function* (_: unknown, e: { turnId: string; index: number }) {
    return { turnId: e.turnId, index: e.index, answer: '', toolUses: [], serverToolUses: [], stopReason: 'end_turn', usage: env.stepUsage }
  })
  await $.session.start({ cwd, surface: 'desktop', isInteractive: true })
  return env
}

const step = async ($: any, agentId?: string) => {
  for await (const _ of $.turn.step({ turnId: 'x', index: 0, model: 'claude-sonnet-5-5', messageCount: 1, ...(agentId ? { agentId } : {}) })) {
    // drain the stream
  }
}

async function texts($: any, surface: 'desktop' | 'terminal' = 'desktop'): Promise<string[]> {
  const ui = await $.ui.mount({ ...PANE, surface })
  const out = (await ui.findAll({ type: 'Text' })).map((t: { text?: string }) => t.text ?? '')
  await ui.unmount()
  return out
}

test('a turn counts replies of main and subagents, output tokens, cache breaks and cost; one record is stored', async ($, on) => {
  const env = await engine($, on)
  await $.turn.start({ text: 'go', turnId: 't1' })
  await $.agent.spawn({ prompt: 'Fix the totals\nin the pane', description: 'Fix', subagentType: 'worker' } as never)
  await step($)
  await step($, 'w1')
  env.stepUsage = usage(60_000, 70, 40_001)
  await step($)
  env.sessionUsd = 1.75
  await $.turn.complete({ turnId: 't1', reason: 'answer', answer: '', durationMs: 61_000, isAborted: false })
  const saved = env.store.get('turn-history') as Record<string, unknown>[]
  expect(saved.length).toBe(1)
  expect(saved[0]).toMatchObject({ ms: 61_000, calls: 3, out: 170, usd: 0.75, subs: 1, breaks: 1, skills: [] })
  const all = (await texts($)).join('\n')
  expect(all).toContain('seed (week of 2026-11-23)')
  expect(all).toContain('TURNS · this session')
  // History row: number, time, calls, output, cost, breaks.
  expect(await texts($)).toEqual(expect.arrayContaining(['1', '1m01s', '3', '170', '$0.75']))
})

test('a turn over p90 shows amber in the history', async ($, on) => {
  const env = await engine($, on)
  env.stepUsage = usage(10, 38_001)
  await $.turn.start({ text: 'go', turnId: 't1' })
  await step($)
  await $.turn.complete({ turnId: 't1', reason: 'answer', answer: '', durationMs: 1000, isAborted: false })
  const ui = await $.ui.mount({ ...PANE, surface: 'desktop' })
  const all = await ui.findAll({ type: 'Text', text: '38.0k' })
  await ui.unmount()
  // The history row is amber; the p90 cell of the baseline is not.
  expect(all.map((t: { props?: { color?: string } }) => t.props?.color)).toContain('warning')
})

test('history of earlier sessions loads from the store', async ($, on) => {
  const env: Env = { spawnIds: [], sessionUsd: 0, list: [], stepUsage: null, store: new Map(), files: new Map() }
  env.store.set('turn-history', Array.from({ length: 20 }, () => ({ at: 1, ms: 1, calls: 5, out: 1000, usd: 0.2, subs: 0, skills: [], breaks: 0 })))
  on('command.register', (_: unknown, e: { name: string }) => ({ value: { command: e.name } }))
  on('session.start', (_: unknown, e: { cwd: string }) => ({ cwd: e.cwd }))
  on('clock.every', () => ({ value: undefined }))
  on('session.id', () => ({ value: 's' }))
  on('agent.list', () => ({ value: [] }))
  on('session.usage', () => ({ value: { startedAt: 0, context: {}, rateLimits: [] } as never }))
  on('store.get', (_: unknown, e: { key: string }) => ({ value: env.store.get(e.key) }))
  await $.session.start({ cwd: '/', surface: 'desktop', isInteractive: true })
  const all = (await texts($)).join('\n')
  expect(all).toContain('vs. your last 20 turns')
  expect(all).not.toContain('seed')
})

test('reviewer lane: brief, verdict, fix rounds, skills with method; MAJOR found state', async ($, on) => {
  const env = await engine($, on)
  env.list = [agent('w1', 'worker', 'completed', 0.1), agent('r1', 'reviewer', 'completed', 0.2)]
  await $.turn.start({ text: 'go', turnId: 't1' })
  await $.agent.spawn({ prompt: 'Build the thing\nsecond line\nthird line', description: 'Build', subagentType: 'worker' } as never)
  await $.agent.spawn({ prompt: 'Review the diff', description: 'Review', subagentType: 'reviewer' } as never)
  await $.agent.spawn({ prompt: 'Review again', description: 'Review 2', subagentType: 'reviewer' } as never)
  await $.tool.call({ tool: 'Skill', skill: 'verify', agentId: 'w1' })
  await $.tool.call({ tool: 'Bash', command: 'sed -n 1,20p .claude/skills/deliver/SKILL.md', agentId: 'r1' })
  await $.turn.complete({ turnId: 'r', agentId: 'r1', reason: 'answer', answer: '- guard gone\n- typo\n- name\nVERDICT: MAJOR 1 · MINOR 2', durationMs: 5, isAborted: false })
  for (const surface of ['desktop', 'terminal'] as const) {
    const t = await texts($, surface)
    const all = t.join('\n')
    expect(all).toContain('Build the thing / second line')
    expect(all).not.toContain('third line')
    expect(t).toContain('MAJOR 1 · MINOR 2')
    // One badge carries the MAJOR; there is no separate state word.
    expect(t).not.toContain('MAJOR found')
    expect(all).toContain('verify · tool')
    expect(all).toContain('deliver · slice')
    expect(all).toContain('Fix rounds 1')
  }
  // The slice is amber.
  const ui = await $.ui.mount({ ...PANE, surface: 'desktop' })
  const slices = await ui.findAll({ type: 'Text', text: /deliver · slice/ })
  expect(slices.map((t: { props?: { color?: string } }) => t.props?.color)).toContain('warning')
  const tools = await ui.findAll({ type: 'Text', text: /verify · tool/ })
  expect(tools.map((t: { props?: { color?: string } }) => t.props?.color)).not.toContain('warning')
  await ui.unmount()
})

test('a worker never gets a verdict or the MAJOR found state', async ($, on) => {
  const env = await engine($, on)
  env.list = [agent('w1', 'worker', 'completed', 0.1)]
  await $.turn.start({ text: 'go', turnId: 't1' })
  await $.agent.spawn({ prompt: 'Fix it', description: 'Fix', subagentType: 'worker' } as never)
  await $.turn.complete({ turnId: 'w', agentId: 'w1', reason: 'answer', answer: 'Fixed the MAJOR finding from the review\nVERDICT: MAJOR 1 · MINOR 0', durationMs: 5, isAborted: false })
  const t = await texts($)
  expect(t).not.toContain('MAJOR found')
  expect(t.join('\n')).not.toContain('MAJOR 1')
  // Done: the ✓ icon in the success color.
  const ui0 = await $.ui.mount({ ...PANE, surface: 'desktop' })
  expect((await ui0.find({ key: 'w1' }))?.text).toContain('✓')
  expect((await ui0.findAll({ type: 'Text', text: '✓' })).map((x: { props?: { color?: string } }) => x.props?.color)).toContain('success')
  await ui0.unmount()
})

test('the /cost record keeps its old keys and adds turns: started_at, ended_at, usd', async ($, on) => {
  const env = await engine($, on)
  const before = Date.now()
  await $.turn.start({ text: 'go', turnId: 't1' })
  const after = Date.now()
  await step($)
  env.sessionUsd = 1.5
  await $.turn.complete({ turnId: 't1', reason: 'answer', answer: '', durationMs: 60_000, isAborted: false })
  for (let i = 0; i < 20 && env.files.size === 0; i++) await texts($)
  const r = JSON.parse(env.files.get('/h/.claude/token-log/cost/sess-1.json') ?? '{}')
  for (const k of ['version', 'session_id', 'written_at', 'session_usd', 'main_usd', 'subagents_usd', 'limits', 'limits_read_at', 'main', 'subagents']) expect(k in r).toBe(true)
  expect(r.version).toBe(1)
  expect(r.turns.length).toBe(1)
  expect(Object.keys(r.turns[0])).toEqual(['started_at', 'ended_at', 'usd'])
  expect(r.turns[0].usd).toBe(0.5)
  // started_at is the moment of the start /cost reading, not end minus the length.
  expect(Date.parse(r.turns[0].started_at)).toBeGreaterThanOrEqual(before)
  expect(Date.parse(r.turns[0].started_at)).toBeLessThanOrEqual(after)
  expect(r.turns[0].started_at).toMatch(/^\d{4}-\d\d-\d\dT[\d:.]+Z$/)
})

test('a reviewer with MAJOR 0 is done; a reviewer with no VERDICT line shows no verdict', async ($, on) => {
  const env = await engine($, on)
  env.list = [agent('r1', 'reviewer', 'completed', 0.2)]
  await $.turn.start({ text: 'go', turnId: 't1' })
  await $.agent.spawn({ prompt: 'Review', description: 'Review', subagentType: 'reviewer' } as never)
  await $.turn.complete({ turnId: 'r', agentId: 'r1', reason: 'answer', answer: 'No MAJOR findings.\nVERDICT: MAJOR 0 · MINOR 3', durationMs: 5, isAborted: false })
  for (const surface of ['desktop', 'terminal'] as const) {
    const t = await texts($, surface)
    expect(t).toContain('MAJOR 0 · MINOR 3')
    expect(t).not.toContain('MAJOR found')
    expect(t).toContain('✓')
  }
  // A second turn: the same lane ends with no VERDICT line.
  await $.turn.complete({ turnId: 'r2', agentId: 'r1', reason: 'answer', answer: '**MAJOR**\n1. a\n2. b\nMAJOR MAJOR', durationMs: 5, isAborted: false })
  const t = await texts($)
  expect(t.join('\n')).not.toContain('MINOR')
  expect(t).not.toContain('MAJOR found')
  expect(t).toContain('✓')
})

test('the files card: closed shows totals; open lists only changed files; a row opens its diff; lanes show a file count', async ($, on) => {
  const disk = new Map<string, string>([
    ['/repo/agents-pane/hooks/deep/folder/much/longer/a.ts', 'one\nold line\nthree\n'],
    ['/repo/README.md', 'a\nb\n'],
    ['/repo/agents-pane/.claude-plugin/plugin.json', '{\n  "v": 1\n}\n'],
  ])
  on('fs.read', (_: unknown, e: { path: string }) => {
    const text = disk.get(e.path)
    if (text === undefined) throw new Error('ENOENT')
    return { value: text }
  })
  on('ui.open', () => ({ value: { isPlaced: true } }))
  const env = await engine($, on, '/repo')
  env.list = [agent('w1', 'worker', 'completed', 0.1)]
  await $.turn.start({ text: 'go', turnId: 't1' })
  await $.agent.spawn({ prompt: 'Fix', description: 'Fix', subagentType: 'worker' } as never)
  await $.tool.call({ tool: 'Read', file_path: '/repo/docs/only-read.md' })
  await $.tool.call({ tool: 'Edit', file_path: '/repo/agents-pane/hooks/deep/folder/much/longer/a.ts', old_string: 'old line', new_string: 'new line', agentId: 'w1' } as never)
  await $.tool.call({ tool: 'Edit', file_path: '/repo/README.md', old_string: 'b', new_string: 'c\nd' } as never)
  await $.tool.call({ tool: 'Edit', file_path: '/repo/agents-pane/.claude-plugin/plugin.json', old_string: '"v": 1', new_string: '"v": 2' } as never)
  // Sums: a.ts +1 -1, README +2 -1, plugin.json +1 -1.
  const words = async () => {
    const ui = await $.ui.mount({ ...PANE, surface: 'desktop' })
    const t = (await ui.findAll({ type: 'Text' })).map((x: { text?: string }) => x.text ?? '')
    return { ui, t }
  }
  let { ui, t } = await words()
  // Closed: the totals, no rows.
  expect(t).toContain('3 files changed')
  expect(t).toContain('  +4')
  expect(t).toContain('  −3')
  expect(t).toContain('  ▾')
  expect(await ui.find({ key: 'cb-/repo/README.md' })).toBeUndefined()
  // The lane shows its file count.
  // The lane toggles count the files each agent changed.
  expect(t).toContain('1 file ▸')
  expect(t).toContain('2 files ▸')
  await ui.press({ key: 'fh' })
  await ui.unmount()
  ;({ ui, t } = await words())
  expect(t).toContain('  ▴')
  const row = await ui.find({ key: 'cb-/repo/agents-pane/hooks/deep/folder/much/longer/a.ts' })
  expect(row?.text).toContain('TS ')
  expect(row?.text).toContain('a.ts')
  // A tree: the folder is its own row above its files; the file row holds the name and the mark (M: changed).
  expect(row?.text).toMatch(/^M /)
  expect(row?.text).not.toContain('longer')
  const folder = await ui.find({ key: 'gd-agents-pane/hooks/deep/folder/much/longer/' })
  expect(folder?.text).toContain('longer/')
  // Folders A→Z, and a file at the top level comes first.
  const keys = (await ui.findAll({ type: 'Box' })).map((x: { key?: string }) => x.key ?? '').filter((k: string) => k.startsWith('g-'))
  expect(keys).toEqual(['g-', 'g-agents-pane/.claude-plugin/', 'g-agents-pane/hooks/deep/folder/much/longer/'])
  expect(row?.text).toContain('+1')
  expect(row?.text).toContain('−1')
  expect((await ui.find({ key: 'cb-/repo/README.md' }))?.text).toContain('MD ')
  expect((await ui.find({ key: 'cb-/repo/agents-pane/.claude-plugin/plugin.json' }))?.text).toContain('{ } ')
  // A file that was only read is not listed.
  expect(await ui.find({ key: 'cb-/repo/docs/only-read.md' })).toBeUndefined()
  // A row opens its diff: added line green, removed line red.
  await ui.press({ key: 'cb-/repo/README.md' })
  await ui.unmount()
  ;({ ui, t } = await words())
  expect(t.join('|')).toContain('c')
  const colors = (await ui.findAll({ type: 'Text' })).map((x: { props?: { color?: string } }) => x.props?.color)
  expect(colors).toContain('#2ea865')
  expect(colors).toContain('#e05252')
  await ui.unmount()
})

test('section order: this turn, agents, files, session, turn history', async ($, on) => {
  on('fs.read', () => ({ value: 'a\n' }))
  const env = await engine($, on, '/repo')
  env.list = [agent('w1', 'worker', 'completed', 0.1)]
  await $.turn.start({ text: 'go', turnId: 't1' })
  await $.tool.call({ tool: 'Edit', file_path: '/repo/a.md', old_string: 'a', new_string: 'b' } as never)
  const t = (await texts($)).join('\n')
  const at = (s: string) => t.indexOf(s)
  expect(at('THIS TURN')).toBeGreaterThanOrEqual(0)
  expect(at('THIS TURN')).toBeLessThan(at('AGENTS'))
  expect(at('AGENTS')).toBeLessThan(at('1 file changed'))
  expect(at('1 file changed')).toBeLessThan(at('SESSION'))
  expect(at('SESSION')).toBeLessThan(at('TURNS · this session'))
  // The terminal keeps the same order.
  const term = (await texts($, 'terminal')).join('\n')
  expect(term.indexOf('THIS TURN')).toBeLessThan(term.indexOf('AGENTS'))
  expect(term.indexOf('SESSION')).toBeLessThan(term.indexOf('TURNS · this session'))
})

test('this turn: normal / above p90 pills; seed cost is n/a with no pill; no session column', async ($, on) => {
  const env = await engine($, on)
  env.stepUsage = usage(10, 38_001)
  await $.turn.start({ text: 'go', turnId: 't1' })
  await step($)
  const t = await texts($)
  expect(t).toContain('above p90')
  expect(t).toContain('normal')
  expect(t.filter(x => x === 'normal' || x === 'above p90').length).toBe(2)
  expect(t).toContain('seed (week of 2026-11-23)')
  expect(t).not.toContain('session')
  // The cost row: no source for a median or p90 in the seed, so no pill.
  expect(t.filter(x => x === 'n/a').length).toBeGreaterThanOrEqual(2)
})

test('empty state: files only read give no files card; the terminal card is one totals line', async ($, on) => {
  on('fs.read', () => ({ value: 'a\nb\n' }))
  const env = await engine($, on, '/repo')
  env.list = []
  await $.turn.start({ text: 'go', turnId: 't1' })
  await $.tool.call({ tool: 'Read', file_path: '/repo/only-read.md' })
  expect((await texts($)).join('\n')).not.toContain('changed')
  expect((await texts($, 'terminal')).join('\n')).not.toContain('changed')
  // The main lane counts changed files only: the read file is not counted.
  expect(await texts($)).toContain('0 files')
  expect(await texts($)).not.toContain('0 files ▸')
  await $.tool.call({ tool: 'Edit', file_path: '/repo/changed.md', old_string: 'a', new_string: 'c' } as never)
  expect(await texts($)).toContain('1 file ▸')
  // Terminal: only the totals line; no rows, no buttons.
  const term = await texts($, 'terminal')
  expect(term).toContain('1 file changed +1 −1')
  const ui = await $.ui.mount({ ...PANE, surface: 'terminal' })
  expect(await ui.findAll({ type: 'Button' })).toEqual([])
  await ui.unmount()
})

test('toggles keep their state: token detail, lane files; the card label is neutral', async ($, on) => {
  on('fs.read', () => ({ value: 'a\n' }))
  const env = await engine($, on, '/repo')
  env.list = [agent('w1', 'worker', 'completed', 0.1)]
  await $.turn.start({ text: 'go', turnId: 't1' })
  await $.agent.spawn({ prompt: 'Fix', description: 'Fix', subagentType: 'worker' } as never)
  await $.tool.call({ tool: 'Edit', file_path: '/repo/a.md', old_string: 'a', new_string: 'b', agentId: 'w1' } as never)
  let t = await texts($)
  expect(t).toContain('Token detail ▸')
  expect(t).not.toContain('  input · output')
  let ui = await $.ui.mount({ ...PANE, surface: 'desktop' })
  await ui.press({ key: 'tokbtn' })
  await ui.press({ key: 'lf-w1' })
  await ui.press({ key: 'fh' })
  await ui.unmount()
  t = await texts($)
  expect(t).toContain('Token detail ▾')
  expect(t).toContain('  input · output')
  expect(t).toContain('1 file ▾')
  ui = await $.ui.mount({ ...PANE, surface: 'desktop' })
  // The file-type label is dim, not a role color.
  const label = await ui.find({ type: 'Text', text: 'MD ' })
  expect(label?.props?.dimColor).toBe(true)
  expect(label?.props?.color).toBeUndefined()
  await ui.unmount()
})

test('verdict badge: red for MAJOR above 0, neutral for 0; fix rounds only with more than 1 reviewer', async ($, on) => {
  const env = await engine($, on)
  env.list = [agent('r1', 'reviewer', 'completed', 0.2)]
  await $.turn.start({ text: 'go', turnId: 't1' })
  await $.agent.spawn({ prompt: 'Review', description: 'Review', subagentType: 'reviewer' } as never)
  await $.turn.complete({ turnId: 'r', agentId: 'r1', reason: 'answer', answer: 'VERDICT: MAJOR 2 · MINOR 0', durationMs: 5, isAborted: false })
  let ui = await $.ui.mount({ ...PANE, surface: 'desktop' })
  const badge = await ui.find({ type: 'Text', text: 'MAJOR 2 · MINOR 0' })
  expect(badge?.props?.color).toBe('error')
  expect(await ui.find({ type: 'Text', text: /Fix rounds/ })).toBeUndefined()
  await ui.unmount()
  await $.agent.spawn({ prompt: 'Review again', description: 'Review 2', subagentType: 'reviewer' } as never)
  await $.turn.complete({ turnId: 'r', agentId: 'r1', reason: 'answer', answer: 'VERDICT: MAJOR 0 · MINOR 1', durationMs: 5, isAborted: false })
  ui = await $.ui.mount({ ...PANE, surface: 'desktop' })
  const calm = await ui.find({ type: 'Text', text: 'MAJOR 0 · MINOR 1' })
  expect(calm?.props?.color).toBeUndefined()
  expect(calm?.props?.dimColor).toBe(true)
  expect(await ui.find({ type: 'Text', text: 'Fix rounds 1' })).toBeDefined()
  await ui.unmount()
})

test('fix rounds belong to the lane\'s own turn; waiting is the accent color; the main lane has model, time, tokens', async ($, on) => {
  const env = await engine($, on)
  env.list = [agent('r1', 'reviewer', 'completed', 0.2), agent('r2', 'reviewer', 'completed', 0.2), agent('r3', 'reviewer', 'completed', 0.2), agent('q1', 'worker', 'waiting', 0.1)]
  // Turn 1: two reviewers (r1, r2), so one fix round. The spawn answers with r1, then r2.
  env.spawnIds = ['r1', 'r2', 'r3']
  await $.turn.start({ text: 'go', turnId: 't1' })
  await step($)
  await $.agent.spawn({ prompt: 'a', description: 'a', subagentType: 'reviewer' } as never)
  await $.agent.spawn({ prompt: 'b', description: 'b', subagentType: 'reviewer' } as never)
  await $.turn.complete({ turnId: 't1', reason: 'answer', answer: '', durationMs: 1000, isAborted: false })
  // Turn 2: one reviewer (r3): no fix round for it; the lanes of turn 1 keep their own count.
  await $.turn.start({ text: 'go again', turnId: 't2' })
  await $.agent.spawn({ prompt: 'c', description: 'c', subagentType: 'reviewer' } as never)
  await $.turn.complete({ turnId: 'r3', agentId: 'r3', reason: 'answer', answer: 'VERDICT: MAJOR 0 · MINOR 0', durationMs: 5, isAborted: false })
  await $.turn.complete({ turnId: 'r1', agentId: 'r1', reason: 'answer', answer: 'VERDICT: MAJOR 0 · MINOR 0', durationMs: 5, isAborted: false })
  const ui = await $.ui.mount({ ...PANE, surface: 'desktop' })
  const lane = async (id: string) => (await ui.find({ key: id }))?.text ?? ''
  expect(await lane('r1')).toContain('Fix rounds 1')
  expect(await lane('r3')).not.toContain('Fix rounds')
  // A waiting agent shows the accent color, not amber.
  const waiting = await ui.findAll({ type: 'Text', text: '◔' })
  expect(waiting.map((x: { props?: { color?: string } }) => x.props?.color)).toEqual(['suggestion'])
  // The main lane: model · time · tokens.
  expect(await ui.find({ type: 'Text', text: /^sonnet 5\.5 · .*tok$/ })).toBeDefined()
  await ui.unmount()
})

test('model fit: the last finished turn gets a grade; a running turn shows it as "last turn"', async ($, on) => {
  const env = await engine($, on)
  // One small reply on Opus: a light turn, two tiers over.
  env.stepUsage = usage(10, 200)
  await $.turn.start({ text: 'what time is it', turnId: 't1' })
  for await (const _ of $.turn.step({ turnId: 't1', index: 0, model: 'claude-opus-5-5', messageCount: 1 })) {
    // drain
  }
  // While the first turn runs, no grade yet.
  expect((await texts($)).join('\n')).not.toContain('model fit')
  await $.turn.complete({ turnId: 't1', reason: 'answer', answer: '', durationMs: 4000, isAborted: false })
  const t = await texts($)
  expect(t).toContain('Opus · light turn · Haiku would likely do')
  expect(t).toContain('go lighter')
  const saved = env.store.get('turn-history') as Record<string, unknown>[]
  expect(saved[0]).toMatchObject({ model: 'claude-opus-5-5', changed: 0 })
  await $.turn.start({ text: 'next one please', turnId: 't2' })
  expect(await texts($)).toContain('model fit (last turn)')
  // The grading sheet lists the stored turn with an empty answer column.
  const sheet = fitSheet(saved as never)
  expect(sheet).toContain('| 1 |')
  expect(sheet).toContain('| claude-opus-5-5 | 1 |')
  expect(sheet).toContain('| light | over |  |')
})

test('file viewer: a new file is A; a wide pane shows the diff side by side with syntax colors', async ($, on) => {
  const disk = new Map<string, string>([['/repo/src/app.ts', 'const a = 1\nconst b = 2\nconst c = 3\n']])
  on('fs.read', (_: unknown, e: { path: string }) => {
    const text = disk.get(e.path)
    if (text === undefined) throw new Error('ENOENT')
    return { value: text }
  })
  on('ui.open', () => ({ value: { isPlaced: true } }))
  await engine($, on, '/repo')
  await $.turn.start({ text: 'go', turnId: 't1' })
  await $.tool.call({ tool: 'Write', file_path: '/repo/src/new.ts', content: 'export const x = 1\n' } as never)
  await $.tool.call({ tool: 'Edit', file_path: '/repo/src/app.ts', old_string: 'const b = 2', new_string: 'const b = 20\nconst bb = 21' } as never)
  const mount = async (cols: number) => $.ui.mount({ ...PANE, props: { ...PANE.props, bodyColumns: cols }, surface: 'desktop' })
  let ui = await mount(120)
  await ui.press({ key: 'fh' })
  await ui.unmount()
  ui = await mount(120)
  expect((await ui.find({ key: 'cb-/repo/src/new.ts' }))?.text).toMatch(/^A /)
  expect((await ui.find({ key: 'cb-/repo/src/app.ts' }))?.text).toMatch(/^M /)
  await ui.press({ key: 'cb-/repo/src/app.ts' })
  await ui.unmount()
  // Wide: rows with a left and a right side; a line with no word mark is drawn by Code (syntax colors from the path).
  ui = await mount(120)
  expect(await ui.find({ key: 's0-0' })).toBeDefined()
  const codes = await ui.findAll({ type: 'Code' })
  expect(codes.length).toBeGreaterThan(0)
  expect(codes.every((c: { props?: { path?: string } }) => c.props?.path === '/repo/src/app.ts')).toBe(true)
  await ui.unmount()
  // Narrow: one unified column, still with Code lines.
  ui = await mount(50)
  expect(await ui.find({ key: 's0-0' })).toBeUndefined()
  expect((await ui.findAll({ type: 'Code' })).length).toBeGreaterThan(0)
  await ui.unmount()
})

test('snapshot: THIS TURN rows and the files tree, in order', async ($, on) => {
  on('fs.read', () => ({ value: 'a\nb\n' }))
  on('ui.open', () => ({ value: { isPlaced: true } }))
  const env = await engine($, on, '/repo')
  env.stepUsage = usage(10, 200)
  await $.turn.start({ text: 'go', turnId: 't1' })
  await step($)
  await $.tool.call({ tool: 'Edit', file_path: '/repo/src/b.ts', old_string: 'b', new_string: 'c' } as never)
  await $.tool.call({ tool: 'Edit', file_path: '/repo/README.md', old_string: 'b', new_string: 'c' } as never)
  await $.turn.complete({ turnId: 't1', reason: 'answer', answer: '', durationMs: 4000, isAborted: false })
  let ui = await $.ui.mount({ ...PANE, surface: 'desktop' })
  await ui.press({ key: 'fh' })
  await ui.unmount()
  ui = await $.ui.mount({ ...PANE, surface: 'desktop' })
  const keys = (await ui.findAll({ type: 'Box' })).map((b: { key?: string }) => b.key ?? '')
  const pick = (want: string[]) => keys.filter((k: string) => want.includes(k))
  expect(pick(['calls', 'out', 'usd', 'fit']).slice(0, 4)).toEqual(['calls', 'out', 'usd', 'fit'])
  expect(keys.filter((k: string) => k.startsWith('g-') || k.startsWith('c-'))).toEqual(['g-', 'c-/repo/README.md', 'g-src/', 'c-/repo/src/b.ts'])
  expect((await ui.find({ key: 'fit' }))?.text).toBe('model fitSonnet · medium turnfits')
  await ui.unmount()
})

test('MultiEdit: one hunk per edit, numbered against the file at that step; split rows do not repeat numbers', async ($, on) => {
  const before = ['a', 'x', 'c', 'd', 'e', 'f', 'g', 'h', 'i', 'p', 'q', 'z'].join('\n') + '\n'
  on('fs.read', () => ({ value: before }))
  on('ui.open', () => ({ value: { isPlaced: true } }))
  await engine($, on, '/repo')
  await $.turn.start({ text: 'go', turnId: 't1' })
  await $.tool.call({ tool: 'MultiEdit', file_path: '/repo/m.ts', edits: [{ old_string: 'x', new_string: 'x\ny' }, { old_string: 'p\nq', new_string: 'p\nQ' }] } as never)
  const mount = async () => $.ui.mount({ ...PANE, props: { ...PANE.props, bodyColumns: 120 }, surface: 'desktop' })
  let ui = await mount()
  await ui.press({ key: 'fh' })
  await ui.unmount()
  ui = await mount()
  await ui.press({ key: 'cb-/repo/m.ts' })
  await ui.unmount()
  ui = await mount()
  // Two hunks (one per edit): rows s0-* and s1-*.
  expect(await ui.find({ key: 's0-0' })).toBeDefined()
  expect(await ui.find({ key: 's1-0' })).toBeDefined()
  // The second edit is found at line 11 after the first added a line: p is line 11, Q line 12.
  const second = (await ui.findAll({ type: 'Box' })).filter((b: { key?: string }) => (b.key ?? '').startsWith('s1-')).map((b: { text?: string }) => b.text ?? '')
  expect(second.join('|')).toContain('  11p')
  expect(second.join('|')).toContain('  12Q')
  await ui.unmount()
})

test('MultiEdit: more than 5 edits join into one hunk, so earlier hunks of the file stay', async ($, on) => {
  const before = Array.from({ length: 20 }, (_, i) => `l${i}`).join('\n') + '\n'
  on('fs.read', () => ({ value: before }))
  on('ui.open', () => ({ value: { isPlaced: true } }))
  await engine($, on, '/repo')
  await $.turn.start({ text: 'go', turnId: 't1' })
  await $.tool.call({ tool: 'Edit', file_path: '/repo/m.ts', old_string: 'l0', new_string: 'L0' } as never)
  const edits = Array.from({ length: 8 }, (_, i) => ({ old_string: `l${i + 5}`, new_string: `L${i + 5}` }))
  await $.tool.call({ tool: 'MultiEdit', file_path: '/repo/m.ts', edits } as never)
  const mount = async () => $.ui.mount({ ...PANE, props: { ...PANE.props, bodyColumns: 120 }, surface: 'desktop' })
  let ui = await mount()
  await ui.press({ key: 'fh' })
  await ui.unmount()
  ui = await mount()
  await ui.press({ key: 'cb-/repo/m.ts' })
  await ui.unmount()
  ui = await mount()
  expect(await ui.find({ key: 's0-0' })).toBeDefined()
  expect(await ui.find({ key: 's1-0' })).toBeDefined()
  expect(await ui.find({ key: 's2-0' })).toBeUndefined()
  await ui.unmount()
})
