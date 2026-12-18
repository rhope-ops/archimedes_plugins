import { expect, test } from 'claude-code/testing'

declare const setTimeout: (f: () => void, ms: number) => unknown
const settle = () => new Promise<void>(r => setTimeout(() => r(), 30))

import { allWaits, board, ciOf, counts, lookOf, parseSessions, prOf, shortTitle, sourceOf, waitOf } from '../hooks/fleet'

// All data here is invented.
const NOW = Date.parse('2026-12-18T18:00:00Z')
const min = (n: number) => new Date(NOW - n * 60_000).toISOString()
const SHA = 'a'.repeat(40)

const PANE = {
  plugin: 'agents-pane',
  component: 'Pane',
  requestId: 'agents-pane',
  props: { title: 'Fleet', isFocused: false, bodyColumns: 60, placement: 'dock', scroll: { offset: 0, bodyRows: 40 }, view: {} },
} as const
const BAND = {
  plugin: 'agents-pane',
  component: 'AbovePrompt',
  props: { hasSurvey: false, isCollapsed: false, isWorking: false, maxRows: 3, bodyColumns: 100, scroll: { offset: 0, bodyRows: 3 }, view: {} },
} as const

const child = (id: string, title: string, bucket: string, ago: number, extra: Record<string, unknown> = {}) => ({
  id: `session_${id}`,
  title,
  session_status: 'SESSION_STATUS_RUNNING',
  status_bucket: `SESSION_STATUS_BUCKET_${bucket}`,
  updated_at: min(ago),
  ...extra,
})

const FLEET = [
  child('A1', 'Billing · ledger fix · 2026-12-18', 'WORKING', 2),
  child('B2', 'Docs · glossary sweep · 2026-12-18', 'BLOCKED', 9, { post_turn_summary: { needs_action: 'Pick the glossary format' } }),
  child('C3', 'Web · cache headers · 2026-12-18', 'WORKING', 24),
  child('D4', 'Infra · log rotation · 2026-12-18 · #41', 'REVIEW_READY', 60),
  child('E5', 'Search · index rebuild · 2026-12-18', 'FAILED', 180),
  child('F6', 'Nomos · relock · 2026-12-18', 'WORKING', 5),
]
const SOURCES: Record<string, { repo: string; branch: string }> = {
  session_A1: { repo: 'billing', branch: 'claude/ledger-fix' },
  session_B2: { repo: 'docs', branch: 'main' },
  session_C3: { repo: 'web', branch: 'claude/cache' },
  session_D4: { repo: 'infra', branch: 'claude/logs' },
  session_E5: { repo: 'search', branch: 'claude/index' },
  session_F6: { repo: 'nomos', branch: 'claude/relock' },
}
const PULLS: Record<string, unknown[]> = {
  billing: [{ number: 212, state: 'open', merged_at: null, head: { sha: SHA } }],
  web: [{ number: 88, state: 'open', merged_at: null, head: { sha: SHA } }],
  infra: [{ number: 41, state: 'closed', merged_at: '2026-12-18T17:00:00Z', head: { sha: SHA } }],
  search: [],
}
const CHECKS: Record<string, unknown> = {
  billing: { check_runs: [{ status: 'completed', conclusion: 'success' }] },
  web: { check_runs: [...Array(7)].map(() => ({ status: 'completed', conclusion: 'success' })).concat([{ status: 'completed', conclusion: 'failure' }, { status: 'completed', conclusion: 'failure' }]) },
}

type Env = { now: number; placeReason?: string; sid: string; ghFail: boolean; sleepMs: number; shape: boolean; list: unknown[] | 'error'; ghCalls: string[]; opens: { title?: string }[]; open: boolean; tools: Map<string, unknown>; files: Map<string, string> }

async function engine($: any, on: any, list: unknown[] | 'error' = FLEET): Promise<Env> {
  const env: Env = { now: NOW, sid: 'sess-1', ghFail: false, sleepMs: 3000, shape: false, list, ghCalls: [], opens: [], open: false, tools: new Map(), files: new Map() }
  on('command.register', (_: unknown, e: { name: string }) => ({ value: { command: e.name } }))
  on('tool.register', (_: unknown, e: { name: string }) => (env.tools.set(e.name, e), { value: { tool: `mcp__agents-pane__${e.name}` } as never }))
  on('session.start', (_: unknown, e: { cwd: string }) => ({ cwd: e.cwd }))
  on('clock.every', () => ({ value: undefined }))
  on('clock.after', () => ({ value: undefined }))
  // A call's time limit: long enough that every stubbed call answers first.
  on('clock.sleep', () => new Promise(r => setTimeout(() => r({ value: undefined }), env.sleepMs)))
  on('session.end', (_: unknown, e: { sessionId?: string }) => ({ sessionId: e.sessionId ?? 'sess-1' }))
  on('clock.now', () => ({ value: env.now }))
  on('session.id', () => ({ value: env.sid }))
  on('agent.list', () => ({ value: [] as never }))
  on('session.usage', () => ({ value: { startedAt: 0, context: {}, rateLimits: [], cost: { usd: 1.5 } } as never }))
  on('env.get', (_: unknown, e: { name: string }) => ({ value: e.name === 'HOME' ? '/h' : undefined }))
  on('fs.write', (_: unknown, e: { path: string; data?: string; text?: string }) => (env.files.set(e.path, String(e.data ?? e.text ?? '')), { value: undefined }))
  on('turn.start', (_: unknown, e: { turnId: string }) => ({ turnId: e.turnId }))
  on('turn.complete', () => ({ text: '' }))
  on('tool.call', (_: unknown, e: { tool: string }) =>
    ({ result: {} }),
  )
  on('ui.panes', () => ({ value: env.open ? [{ id: 'agents-pane', title: 'x', isShown: true, isFocused: false, isPlaced: true }] : [] }))
  on('ui.open', (_: unknown, e: { title?: string }) => (env.opens.push(e), (env.open = true), { value: env.placeReason ? { isPlaced: false, reason: env.placeReason } : { isPlaced: true } }))
  on('mcp.call', (_: unknown, e: { server: string; tool: string; args: Record<string, unknown> }) => {
    if (e.server !== 'claude-code-remote') throw new Error('unknown server')
    if (e.tool === 'list_sessions') {
      if (env.shape) return { value: { content: [{ type: 'text', text: '{"sessions":[]}' }] } }
      if (env.list === 'error') return { value: { content: [{ type: 'text', text: 'server not connected' }], isError: true } }
      return { value: { content: [{ type: 'text', text: JSON.stringify({ ccr: { data: env.list } }) }] } }
    }
    if (e.tool === 'get_session') {
      const id = String(e.args.session_id ?? 'session_SELF')
      const s = SOURCES[id]
      const body = s
        ? { id, session_context: { sources: [{ git_repository: { url: `https://github.com/example-org/${s.repo}` } }] }, external_metadata: { current_branches: { '': s.branch } } }
        : { id }
      return { value: { content: [{ type: 'text', text: JSON.stringify({ ccr: body }) }] } }
    }
    throw new Error('unknown tool')
  })
  on('process.run', (_: unknown, e: { argv: string[] }) => {
    const path = e.argv[2] ?? ''
    env.ghCalls.push(path)
    if (env.ghFail) return { value: { exitCode: 1, stdout: '', stderr: 'API rate limit exceeded' } }
    const repo = /^repos\/example-org\/([a-z]+)\//.exec(path)?.[1] ?? ''
    const out = path.includes('/pulls?') ? PULLS[repo] : CHECKS[repo]
    return { value: out === undefined ? { exitCode: 1, stdout: '', stderr: 'not found' } : { exitCode: 0, stdout: JSON.stringify(out), stderr: '' } }
  })
  await $.session.start({ cwd: '/', surface: 'desktop', isInteractive: true })
  return env
}

// A text render of a tree: a row Box is one line (its texts joined by spaces), a column Box stacks its children.
function lines(n: any): string[] {
  if (n === null || n === undefined || typeof n !== 'object') return typeof n === 'string' && n.trim() !== '' ? [n] : []
  const label = n.props?.label ?? n.label
  if (n.type === 'Text') return [String(n.text ?? (n.children ?? []).filter((c: any) => typeof c === 'string').join(''))].filter(x => x !== '')
  if (n.type === 'Link') return [String(label ?? '')]
  if (n.type === 'Button') return [`[${label ?? ''}]`]
  const kids: string[][] = (n.children ?? []).map((c: any) => lines(c))
  if ((n.props?.flexDirection ?? 'row') === 'row') {
    const line = kids.flat().join(' ').replace(/\s+/g, ' ').trim()
    return line === '' ? [] : [line]
  }
  return kids.flat()
}

async function render($: any, surface = 'desktop', site: any = PANE): Promise<string> {
  const ui = await $.ui.mount({ ...site, surface })
  const root = (await ui.findAll({ type: 'Box' }))[0]
  await ui.unmount()
  return lines(root).join('\n')
}

async function texts($: any, site: any = PANE, surface = 'desktop'): Promise<string[]> {
  const ui = await $.ui.mount({ ...site, surface })
  const t = (await ui.findAll({ type: 'Text' })).map((x: { text?: string }) => x.text ?? '')
  const l = (await ui.findAll({ type: 'Link' })).map((x: any) => `${x.props?.label ?? x.label}→${x.props?.href ?? x.href}`)
  await ui.unmount()
  return [...t, ...l]
}

async function poll($: any) {
  // The poll runs from a timer; a test runs it through the command that opens the pane, then reads.
  await $.command.run({ command: 'agents-pane', args: '' } as never)
}

test('root-cause guard: the mod never opens the pane by itself; only the band press or /agents-pane does', async ($, on) => {
  const env = await engine($, on)
  await $.turn.start({ text: 'start the fleet', turnId: 't1' })
  await $.tool.call({ tool: 'Bash', command: 'git status' } as never)
  await $.tool.call({ tool: 'Read', file_path: '/a.md' } as never)
  await $.agent.spawn({ prompt: 'x', description: 'x', subagentType: 'worker' } as never).catch(() => {})
  expect(env.opens.length).toBe(0)
  await $.command.run({ command: 'agents-pane', args: '' } as never)
  expect(env.opens.length).toBe(1)
})

test('a question dialog waits while its call runs: the tab title counts it, then drops it', async ($, on) => {
  // The test harness draws nothing while a tool call hook is in flight, so the wait is seen through the
  // retitle of the open pane ("Waits 1"), which the mod makes when the count changes.
  const env = await engine($, on, [])
  await $.command.run({ command: 'agents-pane', args: '' } as never)
  await $.tool.call({ tool: 'AskUserQuestion', tool_use_id: 'q1', questions: [{ question: 'Which format?' }] } as never)
  expect(env.opens.map(o => o.title)).toEqual(['Fleet', 'Waits 1', 'Fleet'])
  await $.tool.call({ tool: 'ExitPlanMode', tool_use_id: 'p1', plan: 'x' } as never)
  expect(env.opens.map(o => o.title).slice(-2)).toEqual(['Waits 1', 'Fleet'])
})

test('the band shows only while something waits; pressing Open opens the pane', async ($, on) => {
  const env = await engine($, on, [])
  expect(await render($, 'desktop', BAND)).toBe('')
  await $.tool.run({ tool: 'mcp__agents-pane__waits_add', what: 'Paste the key into the form', first_action: 'Open the form' } as never)
  expect(await render($, 'desktop', BAND)).toBe('● 1 thing waits on you Paste the key into the form [Open]')
  expect(await render($, 'terminal', BAND)).toBe('● 1 thing waits on you Paste the key into the form [Open]')
  const ui = await $.ui.mount({ ...BAND, surface: 'desktop' })
  await ui.press({ key: 'open' })
  await ui.unmount()
  expect(env.opens.length).toBe(1)
})

test('text render: the full pane with waits and a fleet (invented data)', async ($, on) => {
  const env = await engine($, on)
  await poll($)
  // Wait for the first poll's GitHub look-ups (the harness runs the after(1) timer at once).
  const r = await $.tool.run({ tool: 'mcp__agents-pane__waits_add', what: 'Run test round 3 on the test laptop', first_action: 'Open steps.md, run step 1', link: 'https://github.com/example-org/docs/blob/main/steps.md' } as never)
  expect(String(r.result)).toContain('id: w')
  const out = await render($)
  expect(out).toBe(
    [
      'Waits on me 2',
      '● Run test round 3 on the test laptop',
      'Open steps.md, run step 1 open ↗ now',
      '● Docs · glossary sweep is blocked',
      'Pick the glossary format open ↗ 9m',
      'Fleet 1 blocked · 1 quiet · 1 failed · 2 working · 1 ready',
      '● Docs · glossary sweep blocked 9m',
      '▲ Web · cache headers #88 quiet 24m ✕ CI 2/9 24m',
      '✕ Search · index rebuild failed 3h',
      '◐ Billing · ledger fix #212 working ✓ CI 2m',
      '◐ Nomos · relock working not checked 5m',
      '✓ Infra · log rotation #41 ready merged 1h',
    ].join('\n'),
  )
  // No GitHub call names a skip-listed repo.
  expect(env.ghCalls.some(p => /nomos|poros|chrysos/i.test(p))).toBe(false)
  expect(env.ghCalls.length).toBeGreaterThan(0)
})

test('the skip list: a nomos child shows "not checked" and gets no GitHub call', async ($, on) => {
  const env = await engine($, on, [child('F6', 'Nomos · relock · 2026-12-18', 'WORKING', 5)])
  await poll($)
  await settle()
  expect((await texts($)).join(' ')).toContain('not checked')
  expect(env.ghCalls).toEqual([])
})

test('waits_add and waits_done: add, refuse bad input, remove', async ($, on) => {
  await engine($, on, [])
  const bad = await $.tool.run({ tool: 'mcp__agents-pane__waits_add', what: '', first_action: 'x' } as never)
  expect(bad.deny).toContain('what is required')
  const badLink = await $.tool.run({ tool: 'mcp__agents-pane__waits_add', what: 'Paste the key', first_action: 'Open the form', link: 'javascript:alert(1)' } as never)
  expect(badLink.deny).toContain('https')
  const ok = await $.tool.run({ tool: 'mcp__agents-pane__waits_add', what: 'Paste the key', first_action: 'Open the form' } as never)
  const id = /id: (w[a-z0-9]+)/.exec(String(ok.result))?.[1] ?? ''
  expect((await texts($)).join(' ')).toContain('Paste the key')
  const done = await $.tool.run({ tool: 'mcp__agents-pane__waits_done', id } as never)
  expect(String(done.result)).toContain('Removed')
  expect((await texts($)).join(' ')).toContain('Nothing waits on you.')
  const again = await $.tool.run({ tool: 'mcp__agents-pane__waits_done', id } as never)
  expect(again.deny).toContain('No wait')
})

test('fleet unavailable: a dim line, never a blank, after a good read', async ($, on) => {
  const env = await engine($, on)
  await poll($)
  await settle()
  env.list = 'error'
  await poll($)
  await settle()
  const t = (await texts($)).join(' | ')
  expect(t).toContain('Fleet unavailable: server not connected')
  // The last good rows stay.
  expect(t).toContain('Billing · ledger fix')
})

test('no children and no waits: the pane says so in one line and shows no Fleet section', async ($, on) => {
  await engine($, on, [])
  await poll($)
  expect(await render($)).toBe('Waits on me\nNothing waits on you.')
})

test('token-log record: version-1 keys and the turns list are written at a turn end', async ($, on) => {
  const env = await engine($, on, [])
  await $.turn.start({ text: 'go', turnId: 't1' })
  await $.turn.complete({ turnId: 't1', reason: 'answer', answer: '', durationMs: 1, isAborted: false, usage: { input_tokens: 10, output_tokens: 5 } } as never)
  await $.session.end({ reason: 'exit' } as never)
  const text = env.files.get('/h/.claude/token-log/cost/sess-1.json') ?? ''
  const rec = JSON.parse(text)
  expect(rec.version).toBe(1)
  for (const k of ['session_id', 'written_at', 'session_usd', 'main_usd', 'subagents_usd', 'limits', 'limits_read_at', 'main', 'subagents', 'turns']) expect(k in rec).toBe(true)
  expect(rec.main.turns).toBe(1)
  expect(rec.main.output).toBe(5)
  expect(rec.turns.length).toBe(1)
  expect(rec.turns[0].usd).toBe(0)
})

test('pure: buckets, quiet, sort, counts, PR and CI parsing, waits', async () => {
  const kids = parseSessions(JSON.stringify({ ccr: { data: FLEET } })) ?? []
  expect(kids.length).toBe(6)
  const words = kids.map(c => lookOf(c, NOW).word)
  expect(words).toEqual(['working', 'blocked', 'quiet 24m', 'ready', 'failed', 'working'])
  const tones = kids.map(c => lookOf(c, NOW).tone)
  expect(tones).toEqual(['blue', 'amber', 'amber', 'green', 'red', 'blue'])
  expect(board(kids, NOW).map(c => c.id)).toEqual(['session_B2', 'session_C3', 'session_E5', 'session_A1', 'session_F6', 'session_D4'])
  expect(counts(kids, NOW)).toBe('1 blocked · 1 quiet · 1 failed · 2 working · 1 ready')
  // A done child older than 12 h leaves the board.
  const old = parseSessions(JSON.stringify({ data: [child('Z9', 'Old', 'COMPLETED', 13 * 60)] })) ?? []
  expect(board(old, NOW)).toEqual([])
  expect(parseSessions('not json')).toBe(null)
  // The empty page as the session server sends it (seen live 2026-12-18): no data key.
  expect(parseSessions('{"ccr":{"first_id":"session_X1","last_id":"session_X2"}}')).toEqual([])
  expect(parseSessions('{"ccr":{"other":1}}')).toBe(null)
  expect(shortTitle('Infra · log rotation · 2026-12-18 · #41')).toBe('Infra · log rotation')
  expect(sourceOf(JSON.stringify({ ccr: { session_context: { sources: [{ git_repository: { url: 'https://github.com/o/r.git' } }] }, external_metadata: { current_branches: { '': 'claude/x' } } } }))).toEqual({ owner: 'o', repo: 'r', branch: 'claude/x' })
  expect(prOf(JSON.stringify([{ number: 7, state: 'closed', merged_at: '2026-01-01T00:00:00Z', head: { sha: SHA } }]), 'o', 'r')?.state).toBe('merged')
  expect(prOf('[]', 'o', 'r')).toBe(null)
  expect(ciOf(JSON.stringify({ check_runs: [{ status: 'in_progress', conclusion: null }] }))).toEqual({ state: 'running', failed: 0, total: 1 })
  expect(ciOf(JSON.stringify({ check_runs: [] }))?.state).toBe('none')
  const w = allWaits([], kids, NOW)
  expect(w.map(x => x.first)).toEqual(['Pick the glossary format'])
  expect(typeof waitOf({ what: 'x', first_action: 'y', link: 'http://plain' }, 'w1', NOW)).toBe('string')
})

test('an open that the surface does not place says why', async ($, on) => {
  const env = await engine($, on, [])
  env.placeReason = 'no-surface: no surface is attached'
  const r = await $.command.run({ command: 'agents-pane', args: '' } as never)
  expect(String((r as { text?: string }).text)).toBe('The pane waits to be shown: no-surface: no surface is attached')
})


test('a failed GitHub read keeps the last good PR and CI', async ($, on) => {
  const env = await engine($, on, [child('A1', 'Billing · ledger fix · 2026-12-18', 'WORKING', 2)])
  await poll($)
  expect((await texts($)).join(' ')).toContain('✓ CI')
  env.ghFail = true
  env.now = NOW + 5 * 60_000
  await poll($)
  const t = (await texts($)).join(' ')
  expect(t).toContain('#212')
  expect(t).toContain('✓ CI · 5m old')
})

test('an unknown answer shape shows the line even before any good read; a missing server shows no Fleet', async ($, on) => {
  const env = await engine($, on, [])
  env.shape = true
  await poll($)
  expect((await texts($)).join(' ')).toContain('Fleet unavailable: the session list came back in an unknown shape')
})

test('a session with no session server (a local one) shows no Fleet section and no error', async ($, on) => {
  await engine($, on, 'error')
  await poll($)
  expect(await render($)).toBe('Waits on me\nNothing waits on you.')
})

test('/clear: the new session record never carries the old session turns', async ($, on) => {
  const env = await engine($, on, [])
  await $.turn.start({ text: 'go', turnId: 't1' })
  await $.turn.complete({ turnId: 't1', reason: 'answer', answer: '', durationMs: 1, isAborted: false, usage: { input_tokens: 1, output_tokens: 1 } } as never)
  await $.session.end({ reason: 'exit' } as never)
  expect(JSON.parse(env.files.get('/h/.claude/token-log/cost/sess-1.json') ?? '{}').turns.length).toBe(1)
  env.sid = 'sess-2'
  await $.turn.start({ text: 'go', turnId: 't2' })
  await $.turn.complete({ turnId: 't2', reason: 'answer', answer: '', durationMs: 1, isAborted: false, usage: { input_tokens: 1, output_tokens: 1 } } as never)
  await $.session.end({ reason: 'exit' } as never)
  const rec = JSON.parse(env.files.get('/h/.claude/token-log/cost/sess-2.json') ?? '{}')
  expect(rec.session_id).toBe('sess-2')
  expect(rec.turns.length).toBe(1)
  expect(rec.main.turns).toBe(1)
})

test('pure: the done bucket, control characters, and dot paths', async () => {
  const kids = parseSessions(JSON.stringify({ data: [child('D1', 'Done · thing', 'COMPLETED', 30), child('X1', 'Bad\u001b[31m title', 'WORKING', 1)] })) ?? []
  expect(lookOf(kids[0]!, NOW)).toEqual({ mark: '✓', word: 'done', tone: 'green', rank: 4 })
  expect(kids[1]!.title).toBe('Bad [31m title')
  expect(sourceOf(JSON.stringify({ ccr: { session_context: { sources: [{ git_repository: { url: 'https://github.com/x/..' } }] } } }))).toBe(null)
  const w = waitOf({ what: 'Paste\u001b]0;x\u0007 it', first_action: 'Go' }, 'w1', NOW)
  expect(typeof w === 'string' ? w : w.what).toBe('Paste ]0;x  it')
})
