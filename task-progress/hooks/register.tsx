import { atom, read, update } from 'claude-code'
import type { EngineInterface, Register } from 'claude-code'

import type { Plan, Progress, TaskList } from '../types'
import { CONTINUE_MS, cleanGoal, isNotification, promptWords } from './goal'
import { calibrate, cleanRecords, duration, estimate, guessOf, upsertRecord } from './eta'
import type { Estimate, EtaRecord } from './eta'
import { apply, applyChange, completedChange, stepGoal } from './tasks'
import {
  SPIN,
  STATE_HEX,
  STATE_NAMED,
  ADVISOR_MARK,
  advisorChip,
  advisorName,
  bar,
  ease,
  fit,
  cells as cellWidth,
  roleOf,
  MIN_BAR,
  stateOf,
  sweep,
  verdict,
} from './view'
import type { BandState, Role } from './view'
import type { Change } from './tasks'

// Change a tag when its value's fields change: it declines what an older version stored.
const progress = atom({ plugin: 'task-progress', key: 'progress' } as const, null, {
  shape: 'progress-10',
})
const tasks = atom({ plugin: 'task-progress', key: 'tasks' } as const, [], { shape: 'tasks-3' })
const now = atom({ plugin: 'task-progress', key: 'now' } as const, 0)
const isHidden = atom({ plugin: 'task-progress', key: 'isHidden' } as const, false)
const advisorSession = atom({ plugin: 'task-progress', key: 'advisorSession' } as const, 0)
const agentTypes = atom({ plugin: 'task-progress', key: 'agentTypes' } as const, {})
// The finished turns kept between sessions (newest 50): a mirror of the store key below.
const etaRecords = atom({ plugin: 'task-progress', key: 'etaRecords' } as const, [])
const STORE_KEY = 'eta-history'

// The band redraws this often while a turn runs, so the bar moves smoothly.
const TICK_MS = 150
// The desktop row's fill: hex alpha of the tint, of its leading edge, and of the learning glow.
const FILL_ALPHA = '2e'
const EDGE_ALPHA = '99'
const SWEEP_ALPHA = '24'
// The leading edge is this many cells wide; the glow is this wide and moves this far each tick.
const EDGE_CELLS = 0.5
const SWEEP_CELLS = 12
const SWEEP_STEP = 1

const READS = new Set(['Read', 'NotebookRead'])
const WRITES = new Set(['Edit', 'MultiEdit', 'Write', 'NotebookEdit'])

// Short label for the tool that runs now.
function describe(tool: string, input: Record<string, unknown>): string {
  const pick = (k: string) => (typeof input[k] === 'string' ? (input[k] as string) : '')
  const detail =
    pick('description') ||
    pick('subject') ||
    pick('file_path') ||
    pick('pattern') ||
    pick('command') ||
    pick('url')
  const short = detail.length > 50 ? `${detail.slice(0, 49)}…` : detail
  return short ? `${tool}: ${short}` : tool
}

// Asks a small model what the turn's prompt is for, in a few words. The prompt text goes only into this
// call; the answer stays in session state only.
const GOAL_SYSTEM =
  "You label what a person's request to a coding assistant is for. Reply with only the goal as a short phrase " +
  'of 3 to 7 words in sentence case: the intent, not the steps (for example "Polish the subagents pane" or ' +
  '"Find why the login test fails"). No label before it (not "Goal:"), no quotes, no period. Then, on a second line, "seconds: N": how long the ' +
  'assistant will probably take to do the whole request, a whole number of seconds (a quick answer 10, a small edit ' +
  '60, a feature 600, a large build 1800). If the request is too short or unclear to label, reply with only the word: none. ' +
  'Nothing else.'
const MIN_GOAL_PROMPT = 12

// Change the band's state while a turn is known; no-op before the first turn.
async function patch($: EngineInterface, fn: (p: Progress) => Progress): Promise<void> {
  await update($, progress, p => (p === null ? p : fn(p)))
}

function failed(result: unknown): boolean {
  const r = result as { deny?: string; isError?: boolean }
  return r.deny !== undefined || r.isError === true
}

// Update the task list from a task tool call that worked, using its result.
async function track($: EngineInterface, tool: string, args: Record<string, unknown>, ran: unknown): Promise<void> {
  if (failed(ran)) return
  const result = (ran as { result?: unknown }).result as Record<string, unknown> | undefined
  let change: Change | undefined
  // Computed from the current value inside `update`, so parallel calls do not lose updates.
  await update($, tasks, current => {
    const after = apply(current, tool, args, result, () => `new-${crypto.randomUUID()}`)
    change = after === undefined ? undefined : completedChange(current, after)
    return after ?? current
  })
  const c = change
  if (c !== undefined) await patch($, p => (p.hasTaskChange ? p : { ...p, hasTaskChange: true }))
  if (c !== undefined && (c.added.length > 0 || c.removed.length > 0)) {
    // A task a background subagent closes after the turn ended counts for nothing.
    await patch($, p => (p.isRunning ? { ...p, completedInTurn: applyChange(p.completedInTurn, c) } : p))
    // The first estimate of the turn's length, for the verdict at its end.
    const t = await $.clock.now()
    const list = await read($, tasks)
    const recs = await read($, etaRecords)
    await patch($, p => (!p.isRunning || p.predictedMs !== null ? p : { ...p, predictedMs: firstGuess(t - p.startedAt, planOf(list, p.completedInTurn), p.guessMs, recs) }))
  }
}

function planOf(list: TaskList, completedInTurn: readonly string[]): Plan {
  const done = list.filter(t => t.status === 'completed')
  const ids = new Set(done.map(t => t.id))
  return {
    total: list.length,
    done: done.length,
    doneThisTurn: completedInTurn.filter(id => ids.has(id)).length,
  }
}

// Where the bar should be now: elapsed ÷ (elapsed + time left); null with no estimate.
function targetOf(est: Estimate, elapsedMs: number): number | null {
  return est.kind === 'eta' ? elapsedMs / Math.max(1, elapsedMs + est.leftMs) : null
}

// The whole turn's length by the first estimate, or null with none yet.
function firstGuess(elapsedMs: number, plan: Plan, guessMs: number | null, records: readonly EtaRecord[]): number | null {
  const est = estimate(elapsedMs, plan, guessMs, records)
  return est.kind === 'eta' ? elapsedMs + est.leftMs : null
}

// `hasTicked` is true once the ticker has moved the shown fill in this module's life; before that
// (and in tests, where no timer runs) the band draws the estimate itself.
const live: { hasTicked: boolean } = { hasTicked: false }

// Every TICK_MS while a turn runs: move the clock, then ease the shown fill toward the estimate.
async function startTicker($: EngineInterface): Promise<{ cancel: () => void }> {
  return $.clock.every(TICK_MS, async () => {
    try {
      const ms = await $.clock.now()
      await update($, now, () => ms)
      const list = await read($, tasks)
      const recs = await read($, etaRecords)
      await patch($, p => {
        if (!p.isRunning) return p
        const elapsedMs = Math.max(0, ms - p.startedAt)
        const est = estimate(elapsedMs, planOf(list, p.completedInTurn), p.guessMs, recs)
        const shownFrac = ease(p.shownFrac, targetOf(est, elapsedMs))
        return shownFrac === p.shownFrac ? p : { ...p, shownFrac }
      })
      live.hasTicked = true
    } catch {}
  })
}

function clock(ms: number): string {
  const s = Math.max(0, Math.round(ms / 1000))
  const mmss = `${String(Math.floor(s / 60) % 60).padStart(s >= 3600 ? 2 : 1, '0')}:${String(s % 60).padStart(2, '0')}`
  return s >= 3600 ? `${Math.floor(s / 3600)}:${mmss}` : mmss
}

// The goal call of the latest turn, so a new turn cuts an older one.
const goalCall: { now?: { cancel: () => void; stop: AbortController } } = {}

// From a timer, so the turn never waits for it. A late answer for an older turn is dropped.
async function askGoal($: EngineInterface, turnId: string, text: string): Promise<void> {
  goalCall.now?.cancel()
  goalCall.now?.stop.abort()
  const stop = new AbortController()
  const timer = await $.clock.after(10, async () => {
    try {
      const r = await $.model.complete(
        { model: 'haiku', system: GOAL_SYSTEM, prompt: text.slice(0, 4000), maxTokens: 300, effort: 'low', timeoutMs: 15000 },
        { signal: stop.signal },
      )
      const goal = r.isAnswered ? cleanGoal(r.text) : ''
      // The model answered but gave no goal ("none", or its own "unclear"): fall back, never show that text.
      const isEmpty = r.isAnswered && goal === ''
      const guessMs = r.isAnswered ? guessOf(r.text) : null
      const recs = await read($, etaRecords)
      if (goal !== '' || guessMs !== null || isEmpty) {
        await patch($, p =>
          p.turnId !== turnId
            ? p
            : { ...p, goal: goal !== '' ? goal : isEmpty ? p.prevGoal || p.promptWords : p.goal, guessMs, predictedMs: p.predictedMs ?? (guessMs === null ? null : calibrate(guessMs, recs).ms) },
        )
      }
    } catch {}
  })
  goalCall.now = { cancel: timer.cancel, stop }
}

export const register: Register = on => {
  let ticker: { cancel: () => void } | undefined
  let cwd = ''
  // The advisor's display name, from the `advisorModel` setting at session start.
  let advisor = 'Advisor'

  on('session.start', async ($, e, next) => {
    cwd = e.cwd
    try {
      advisor = advisorName(await $.settings.read({ key: 'advisorModel' }))
    } catch {}
    await $.command.register({ name: 'progress', description: 'Show or hide the task progress band' })
    try {
      const saved = cleanRecords(await $.store.get(STORE_KEY))
      await update($, etaRecords, () => saved)
    } catch {}
    try {
      // After a reload in the middle of a turn, start the clock again.
      const p = await read($, progress)
      if (p?.isRunning) {
        ticker?.cancel()
        ticker = await startTicker($)
      }
    } catch {}
    return next(e)
  })

  on('command.run', { command: 'progress' }, async $ => {
    const hidden = await update($, isHidden, v => !v)
    return { text: hidden ? 'Task progress band hidden.' : 'Task progress band shown.' }
  })

  // Learn each subagent's type, so the band colors its file by role.
  on('agent.spawn', async ($, e, next) => {
    const result = await next(e)
    try {
      const id = result.agentId
      if (typeof id === 'string' && id !== '') {
        await update($, agentTypes, m => (m[id] === e.subagentType ? m : { ...m, [id]: e.subagentType }))
      }
    } catch {}
    return result
  })

  on('turn.start', async ($, e, next) => {
    if (e.agentId !== undefined) return next(e)
    try {
      const t = await $.clock.now()
      const isShort = e.text.trim().length < MIN_GOAL_PROMPT
      const isNotice = isNotification(e.text)
      const old = await read($, progress)
      // The clock runs for the whole turn: a message that arrives mid-turn, or a notification soon after the
      // turn ended, continues it. Only a new typed prompt after the turn ended starts a new clock.
      const isContinued = old !== null && (old.isRunning || (isNotice && old.endedAt > 0 && t - old.endedAt < CONTINUE_MS))
      await update($, now, () => t)
      if (isContinued) {
        // The idle time between the end and this continuation is left out of the stored record.
        const gap = old.isRunning ? 0 : Math.max(0, t - old.endedAt)
        await patch($, p => ({ ...p, turnId: e.turnId, isRunning: true, endedAt: 0, outcome: '', idleMs: p.idleMs + gap }))
        ticker?.cancel()
        ticker = await startTicker($)
        return next(e)
      }
      await update($, progress, before => ({
        isRunning: true,
        startedAt: t,
        endedAt: 0,
        steps: 0,
        tools: 0,
        current: '',
        // A short reply ("yes", "go on") or a notification keeps the goal it continues.
        goal: isShort || isNotice ? (before?.goal ?? '') : '',
        idleMs: 0,
        prevGoal: before?.goal ?? '',
        promptWords: promptWords(e.text),
        turnId: e.turnId,
        hasTaskChange: false,
        outcome: '',
        promptChars: e.text.length,
        predictedMs: null,
        guessMs: null,
        completedInTurn: [],
        shownFrac: 0,
        file: '',
        fileVerb: '',
        fileRole: '',
        changed: [],
        advisor: 0,
        advisorAt: 0,
      }))
      ticker?.cancel()
      ticker = await startTicker($)
      if (!isShort && !isNotice) await askGoal($, e.turnId, e.text)
    } catch {}
    return next(e)
  })

  on('turn.step', async function* ($, e, next) {
    if (e.agentId === undefined) {
      // Between tools nothing runs: the band shows the goal alone, not the word "Thinking".
      // The main agent's file ends with its tool: clear it too.
      await patch($, p => ({ ...p, steps: p.steps + 1, current: '', ...(p.fileRole === 'main' ? { file: '', fileVerb: '', fileRole: '' } : {}) }))
    }
    const response = yield* next(e)
    // The advisor is a server tool: it shows in the step's result, never as a tool call.
    try {
      const calls = (response.serverToolUses ?? []).filter(u => u.name === 'advisor').length
      if (calls > 0) {
        await update($, advisorSession, n => n + calls)
        const at = await $.clock.now()
        await patch($, p => (p.isRunning ? { ...p, advisor: p.advisor + calls, advisorAt: at } : p))
      }
    } catch {}
    return response
  })

  on('tool.call', async ($, e, next) => {
    // Observe only: a failure here must never stop the tool.
    const args = e as unknown as Record<string, unknown>
    const raw = args.file_path ?? args.notebook_path
    const path = typeof raw === 'string' ? raw : ''
    const isFile = path !== '' && (READS.has(e.tool) || WRITES.has(e.tool))
    try {
      const role: Role = e.agentId === undefined ? 'main' : roleOf((await read($, agentTypes))[e.agentId] ?? 'worker')
      await patch($, p => ({
        ...p,
        ...(e.agentId === undefined ? { tools: p.tools + 1, current: describe(e.tool, args) } : {}),
        // The newest file tool of any agent names the file; another tool of that agent clears it.
        ...(isFile
          ? { file: path, fileVerb: READS.has(e.tool) ? 'reads' : 'edits', fileRole: role }
          : p.fileRole === role
            ? { file: '', fileVerb: '', fileRole: '' }
            : {}),
      }))
    } catch {}
    const ran = await next(e)
    try {
      if (isFile && WRITES.has(e.tool) && !failed(ran)) {
        await patch($, p => (p.changed.includes(path) ? p : { ...p, changed: [...p.changed, path].slice(-200) }))
      }
      // Subagents write the session's task list too.
      if (e.tool === 'TaskCreate' || e.tool === 'TaskUpdate' || e.tool === 'TodoWrite') {
        await track($, e.tool, args, ran)
      }
    } catch {}
    return ran
  })

  on('turn.complete', async ($, e, next) => {
    if (e.agentId !== undefined) return next(e)
    ticker?.cancel()
    ticker = undefined
    // The goal call is left to finish: a short turn still shows what it was for.
    try {
      const t = await $.clock.now()
      const outcome = { answer: 'Done', aborted: 'Stopped', refusal: 'Refused', error: 'Error' }[e.reason]
      const before = await read($, progress)
      await patch($, p => ({ ...p, isRunning: false, endedAt: t, current: '', file: '', fileVerb: '', fileRole: '', outcome }))
      // One record per finished turn, kept between sessions: the guess, the real length, the task total.
      if (e.reason === 'answer' && before !== null && before.isRunning) {
        const rec: EtaRecord = {
          guess: before.guessMs === null ? null : Math.round(before.guessMs / 1000),
          actual: Math.round(Math.max(0, t - before.startedAt - before.idleMs) / 1000),
          tasks: (await read($, tasks)).length,
          startedAt: before.startedAt,
        }
        const list = upsertRecord(await read($, etaRecords), rec)
        await update($, etaRecords, () => list)
        await $.store.set(STORE_KEY, list)
      }
    } catch {}
    return next(e)
  })

  on('ui.render', { component: 'AbovePrompt' }, async ($, e, next) => {
    const p = await read($, progress)
    if (p === null || e.props.hasSurvey || (await read($, isHidden))) return next(e)

    const { Box, Text } = $.ui.resolve(e)
    const isTerminal = e.surface === 'terminal'
    const width = Math.max(0, e.props.bodyColumns)
    const rows = e.props.maxRows
    const t = p.isRunning ? await read($, now) : p.endedAt
    const elapsedMs = Math.max(0, t - p.startedAt)
    const taskList = await read($, tasks)
    const plan = planOf(taskList, p.completedInTurn)
    // What the turn is for: "step n of total · task in progress" when the list has tasks, else the model's summary.
    // A task left in progress by an earlier turn does not hide this turn's goal.
    const goal = p.hasTaskChange ? stepGoal(taskList, p.goal) : p.goal

    // The state, its color, and the fill.
    const est = p.isRunning ? estimate(elapsedMs, plan, p.guessMs, await read($, etaRecords)) : null
    const v = !p.isRunning && p.outcome === 'Done' && p.predictedMs !== null ? verdict(p.predictedMs, elapsedMs) : null
    // An estimate can vanish mid-turn (the last task done): then the bar
    // keeps its fill and its running color instead of going back to the learning sweep.
    const isLost = p.isRunning && est?.kind === 'learning' && p.shownFrac > 0
    const state: BandState = isLost
      ? 'running'
      : stateOf(p.isRunning, est?.kind === 'eta' ? 'eta' : 'learning', p.outcome, v?.color ?? null)
    const target = est === null ? null : targetOf(est, elapsedMs)
    // Running: the eased fill (the estimate itself before the first tick); null while learning.
    // Done: full. Stopped or failed: where it stood.
    const frac: number | null = p.isRunning
      ? target === null
        ? isLost
          ? p.shownFrac
          : null
        : live.hasTicked
          ? p.shownFrac
          : Math.max(p.shownFrac, target)
      : p.outcome === 'Done'
        ? 1
        : p.shownFrac
    const color = isTerminal ? STATE_NAMED[state] : STATE_HEX[state]

    // Row 1: the spinner (or the end mark) and the clock; the goal; the estimate at the right.
    const mark = p.isRunning ? (SPIN[Math.floor(elapsedMs / 250) % SPIN.length] ?? '◐') : state === 'ok' ? '✓' : state === 'over' ? '●' : '✕'
    const head = `${mark} ${clock(elapsedMs)}`
    let eta = ''
    // No label while the estimate learns: the moving glow says it, and "n/5" told nobody anything.
    if (est?.kind === 'eta') {
      // The basis, with its sample count: tasks done (plan), or the stored turns that calibrated the guess.
      const basis = est.basis === 'plan' ? `plan ${est.samples}` : est.samples > 0 ? `guess cal ${est.samples}` : 'guess'
      eta = `~${duration(est.leftMs)} left · ${basis}`
    }
    else if (est !== null) eta = ''
    else if (v !== null) eta = `est ${duration(p.predictedMs ?? 0)} ${v.text}`
    else eta = p.outcome
    const percent = p.isRunning && frac !== null && frac < 1 && est?.kind === 'eta' ? `${Math.round(frac * 100)}%` : ''

    // One row, on every surface: the mark and clock, the goal, then "54% · ~2m left"; the bar is the
    // row's own background on desktop and phones, and a block bar on the terminal.
    const metrics = [percent, eta].filter(x => x !== '')
    // The advisor chip: "✦ Fable 3 · 4m" (calls in this turn, time since the latest), only after a call.
    const chip = advisorChip(advisor, p.advisor, Math.max(0, t - p.advisorAt))

    if (!isTerminal) {
      // Desktop and phones: the row is the bar. A soft tint of the state's color fills the row's
      // background from the left as the turn moves, with a brighter edge where the fill ends; the
      // words sit on top. Widths are in character cells, so the fill is a share of the row, never
      // a fixed size that can push past its edge.
      const tx = (key: string, text: string, props: Record<string, string | boolean> = {}) => (
        <Text key={key} tabular wrap="end" maxLines={1} {...props}>
          {text}
        </Text>
      )
      const hex = STATE_HEX[state]
      const tick = Math.floor(elapsedMs / TICK_MS)
      let fill: ReturnType<typeof Box> | null = null
      if (frac !== null && frac > 0) {
        const pct = `${Math.max(1, Math.round(Math.min(1, frac) * 100))}%`
        fill = (
          <Box key="fill" position="absolute" top={0} bottom={0} left={0} width={pct} flexDirection="row" justifyContent="flex-end" backgroundColor={`${hex}${FILL_ALPHA}`}>
            {frac < 1 && <Box key="edge" width={EDGE_CELLS} backgroundColor={`${hex}${EDGE_ALPHA}`} />}
          </Box>
        )
      } else if (frac === null) {
        // No estimate yet: a short glow drifts across the row, so the band shows it is alive.
        const span = Math.max(1, width + SWEEP_CELLS)
        const left = ((tick * SWEEP_STEP) % span) - SWEEP_CELLS
        fill = <Box key="sweep" position="absolute" top={0} bottom={0} left={left} width={SWEEP_CELLS} backgroundColor={`${hex}${SWEEP_ALPHA}`} />
      }
      return (
        <Box key="row" position="relative" overflow="hidden" flexDirection="row" flexWrap="nowrap" alignItems="center" columnGap={2} paddingX={1}>
          {fill}
          <Box key="head" flexShrink={0}>
            {tx('head', head, { color: hex, weight: 'bold' })}
          </Box>
          <Box key="goal" flexGrow={1} flexShrink={1} minWidth={0}>
            {tx('goal', goal, { weight: 'semibold', ...(p.isRunning ? {} : { dimColor: true }) })}
          </Box>
          {chip !== null && (
            <Box key="advisor" flexShrink={0} flexDirection="row" flexWrap="nowrap" columnGap={1}>
              {tx('advisor-mark', ADVISOR_MARK, { dimColor: true })}
              {tx('advisor-name', chip.name, { weight: 'semibold' })}
              {tx('advisor-count', chip.count, { weight: 'semibold' })}
              {tx('advisor-dot', '·', { dimColor: true })}
              {tx('advisor-age', chip.age, { dimColor: true })}
            </Box>
          )}
          {metrics.length > 0 && (
            <Box key="metrics" flexShrink={0} flexDirection="row" flexWrap="nowrap" columnGap={1}>
              {percent !== '' && tx('pct', percent, { weight: 'semibold' })}
              {percent !== '' && eta !== '' && tx('dot', '·', { dimColor: true })}
              {eta !== '' && tx('eta', eta, { color: hex, weight: 'semibold' })}
            </Box>
          )}
        </Box>
      )
    }

    // Terminal: monospace cells, so the row is laid out to exactly the width.
    const headT = `${head} `
    if (cellWidth(headT) >= width) {
      return (
        <Box>
          <Text color={color} weight="bold" wrap="clip">
            {fit(headT, width)}
          </Text>
        </Box>
      )
    }
    const inner = width - cellWidth(headT)
    let tailT = metrics.length > 0 ? ` ${metrics.join(' · ')}` : ''
    // The chip comes first and gives way first when the row is narrow.
    let chipT = chip === null ? '' : ` ${ADVISOR_MARK} ${chip.name} ${chip.count} · ${chip.age} `
    let barW = Math.min(20, Math.max(MIN_BAR, Math.floor(width * 0.2)))
    let goalRoom = inner - barW - cellWidth(tailT) - cellWidth(chipT) - 1
    if (goalRoom < 6 && chipT !== '') {
      chipT = ''
      goalRoom = inner - barW - cellWidth(tailT) - 1
    }
    if (goalRoom < 6) {
      // No room for the goal: the meter takes it, then the text gives way.
      goalRoom = 0
      barW = inner - cellWidth(tailT)
      if (barW < MIN_BAR) {
        tailT = ''
        barW = inner
      }
    }
    const goalT = goalRoom > 0 ? fit(goal, goalRoom) : ''
    const space = goalRoom > 0 ? ' '.repeat(goalRoom + 1 - cellWidth(goalT)) : ''
    const filled = frac === null ? null : bar(barW, frac)
    const moving = frac === null ? sweep(barW, Math.floor(elapsedMs / TICK_MS)) : null
    return (
      <Box>
        <Text color={color} weight="bold" wrap="clip">
          {headT}
        </Text>
        {goalT !== '' && <Text weight="bold">{goalT}</Text>}
        {space !== '' && <Text>{space}</Text>}
        {chipT !== '' && <Text dimColor>{chipT}</Text>}
        {filled !== null ? <Text color={color}>{filled.fill}</Text> : <Text dimColor>{moving?.before ?? ''}</Text>}
        {filled !== null ? <Text dimColor>{filled.empty}</Text> : <Text color={color}>{(moving?.glow ?? '').replace(/[▒▓]/g, '█')}</Text>}
        {moving !== null && <Text dimColor>{moving.after}</Text>}
        {tailT !== '' && <Text color={color}>{tailT}</Text>}
      </Box>
    )
  })
}
