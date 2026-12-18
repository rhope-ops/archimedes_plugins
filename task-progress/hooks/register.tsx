import { atom, read, update } from 'claude-code'
import type { EngineInterface, Register } from 'claude-code'

import type { Progress } from '../types'
import { CONTINUE_MS, isNotification } from './goal'
import { apply, applyChange, completedChange, stepGoal } from './tasks'
import { SPIN, STATE_HEX, STATE_NAMED, clock, describe, estimate, fit, rough } from './view'
import type { BandState } from './view'

// Change a tag when its value's fields change: it declines what an older version stored.
const progress = atom({ plugin: 'task-progress', key: 'progress' } as const, null, { shape: 'progress-11' })
const tasks = atom({ plugin: 'task-progress', key: 'tasks' } as const, [], { shape: 'tasks-3' })
const now = atom({ plugin: 'task-progress', key: 'now' } as const, 0)
const isHidden = atom({ plugin: 'task-progress', key: 'isHidden' } as const, false)

// The clock moves once a second while a turn runs.
const TICK_MS = 1000
const FILL_ALPHA = '2e'
const TASK_TOOLS = new Set(['TaskCreate', 'TaskUpdate', 'TodoWrite'])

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
  let change: ReturnType<typeof completedChange> | undefined
  await update($, tasks, current => {
    const after = apply(current, tool, args, result, () => `new-${crypto.randomUUID()}`)
    change = after === undefined ? undefined : completedChange(current, after)
    return after ?? current
  })
  const c = change
  if (c === undefined) return
  // A task a background subagent closes after the turn ended counts for nothing.
  await patch($, p => ({ ...p, hasTaskChange: true, completedInTurn: p.isRunning ? applyChange(p.completedInTurn, c) : p.completedInTurn }))
}

// The running clock's timer, in this copy of the module (a reload starts it again at session.start).
const ticker: { now?: { cancel: () => void } } = {}

async function startTicker($: EngineInterface): Promise<void> {
  ticker.now?.cancel()
  ticker.now = await $.clock.every(TICK_MS, async () => {
    try {
      const t = await $.clock.now()
      await update($, now, () => t)
    } catch {}
  })
}

export const register: Register = on => {

  on('session.start', async ($, e, next) => {
    await $.command.register({ name: 'progress', description: 'Show or hide the progress row' })
    try {
      // After a reload in the middle of a turn, start the clock again.
      if ((await read($, progress))?.isRunning) await startTicker($)
    } catch {}
    return next(e)
  })

  on('command.run', { command: 'progress' }, async $ => {
    const hidden = await update($, isHidden, v => !v)
    return { text: hidden ? 'Progress row hidden.' : 'Progress row shown.' }
  })

  on('turn.start', async ($, e, next) => {
    if (e.agentId !== undefined) return next(e)
    try {
      const t = await $.clock.now()
      const old = await read($, progress)
      // A message mid-turn, or a notification soon after the end, continues the clock.
      const isContinued = old !== null && (old.isRunning || (isNotification(e.text) && old.endedAt > 0 && t - old.endedAt < CONTINUE_MS))
      await update($, now, () => t)
      if (isContinued) {
        await patch($, p => ({ ...p, turnId: e.turnId, isRunning: true, endedAt: 0, outcome: '' }))
      } else {
        const fresh: Progress = { isRunning: true, startedAt: t, endedAt: 0, current: '', last: '', outcome: '', turnId: e.turnId, completedInTurn: [], hasTaskChange: false }
        await update($, progress, () => fresh)
      }
      await startTicker($)
    } catch {}
    return next(e)
  })

  on('tool.call', async ($, e, next) => {
    // Observe only: a failure here never stops the tool.
    const args = e as unknown as Record<string, unknown>
    if (e.agentId === undefined) {
      try {
        const what = describe(e.tool, args)
        await patch($, p => ({ ...p, current: what, last: what }))
      } catch {}
    }
    const ran = await next(e)
    try {
      if (e.agentId === undefined) await patch($, p => ({ ...p, current: '' }))
      if (TASK_TOOLS.has(e.tool)) await track($, e.tool, args, ran)
    } catch {}
    return ran
  })

  on('turn.complete', async ($, e, next) => {
    if (e.agentId !== undefined) return next(e)
    ticker.now?.cancel()
    ticker.now = undefined
    try {
      const t = await $.clock.now()
      await patch($, p => ({ ...p, isRunning: false, endedAt: t, current: '', outcome: e.reason === 'answer' ? 'done' : 'stopped' }))
    } catch {}
    return next(e)
  })

  on('ui.render', { component: 'AbovePrompt' }, async ($, e, next) => {
    const p = await read($, progress)
    if (p === null || e.props.hasSurvey || (await read($, isHidden))) return next(e)

    const { Box, Text } = $.ui.resolve(e)
    const isTerminal = e.surface === 'terminal'
    const t = p.isRunning ? Math.max(await read($, now), p.startedAt) : p.endedAt
    const elapsedMs = Math.max(0, t - p.startedAt)
    const list = p.hasTaskChange ? await read($, tasks) : []
    const est = estimate(list, p.completedInTurn.length, elapsedMs)
    const state: BandState = p.isRunning ? 'running' : p.outcome === 'done' ? 'done' : 'stopped'
    const mark = p.isRunning ? (SPIN[Math.floor(elapsedMs / TICK_MS) % SPIN.length] ?? '◐') : state === 'done' ? '✓' : '✕'
    const head = `${mark} ${clock(elapsedMs)}`
    const doing = p.isRunning ? p.current || p.last || 'Thinking' : state === 'done' ? 'Done' : 'Stopped'
    const doneCount = list.filter(x => x.status === 'completed').length
    // Running: "step 2/4 · <task now>". Ended: the word and the tasks done, never a stale task title.
    const text = list.length === 0 ? doing : p.isRunning ? stepGoal(list, p.current) : `${doing} · ${doneCount}/${list.length} tasks`
    // An estimate, labeled as one: from the time per task done in this turn only.
    const right = p.isRunning && est.leftMs !== null ? `${rough(est.leftMs)} left (est.)` : ''
    // The fill is the share of tasks done: a fact, in every state.
    const frac = list.length === 0 ? null : est.frac

    if (!isTerminal) {
      const hex = STATE_HEX[state]
      const pct = frac === null || frac <= 0 ? null : `${Math.max(1, Math.round(Math.min(1, frac) * 100))}%`
      return (
        <Box key="row" position="relative" overflow="hidden" flexDirection="row" flexWrap="nowrap" alignItems="center" columnGap={2} paddingX={1}>
          {pct !== null && <Box key="fill" position="absolute" top={0} bottom={0} left={0} width={pct} backgroundColor={`${hex}${FILL_ALPHA}`} />}
          <Box key="head" flexShrink={0}>
            <Text key="head" tabular color={hex} weight="bold">
              {head}
            </Text>
          </Box>
          <Box key="text" flexGrow={1} flexShrink={1} minWidth={0}>
            <Text key="text" wrap="end" maxLines={1} weight="semibold" {...(p.isRunning ? {} : { dimColor: true })}>
              {text}
            </Text>
          </Box>
          {right !== '' && (
            <Box key="right" flexShrink={0}>
              <Text key="right" tabular dimColor>
                {right}
              </Text>
            </Box>
          )}
        </Box>
      )
    }

    // Terminal: monospace cells, laid out to the width; the estimate gives way first.
    const width = Math.max(0, e.props.bodyColumns)
    const color = STATE_NAMED[state]
    const headT = `${head}  `
    let tail = right === '' ? '' : `  ${right}`
    // The text keeps at least 24 cells before the estimate may show.
    if ([...headT].length + 24 + tail.length > width) tail = ''
    const room = Math.max(0, width - [...headT].length - tail.length)
    const body = fit(text, room)
    const pad = ' '.repeat(Math.max(0, room - [...body].length))
    return (
      <Box>
        <Text color={color} weight="bold" wrap="clip">
          {fit(headT, width)}
        </Text>
        {body !== '' && <Text {...(p.isRunning ? {} : { dimColor: true })}>{body}</Text>}
        {tail !== '' && <Text dimColor>{`${pad}${tail}`}</Text>}
      </Box>
    )
  })
}
