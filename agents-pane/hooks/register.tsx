import { atom, read, update } from 'claude-code'
import type { EngineInterface, Register } from 'claude-code'

import type { Child, ChildGit, Fleet, Wait } from '../types'
import { costTurnEnd, costTurnStart, refreshCost, saveCost } from './cost'
import {
  MAX_ROWS,
  MAX_WAITS,
  TONE_COLOR,
  ago,
  allWaits,
  board,
  ciLook,
  ciOf,
  counts,
  isSafeBranch,
  isSafeLink,
  isSkipped,
  lookOf,
  parseSessions,
  prOf,
  sessionUrl,
  shortTitle,
  sourceOf,
  titleOf,
  titlePr,
  waitOf,
} from './fleet'

const PANE = 'agents-pane'
// The session server every cloud session has; a mod calls it as the session does.
const SERVER = 'claude-code-remote'
const POLL_MS = 60_000
// A child's PR and CI are read again after this long while the PR is open, else after GIT_DONE_MS.
const GIT_MS = 120_000
const GIT_DONE_MS = 30 * 60_000
// At most this many GitHub look-ups in one poll, so a large fleet never floods GitHub.
const GIT_PER_POLL = 6
const ADD = 'waits_add'
const DONE = 'waits_done'

const waits = atom({ plugin: 'agents-pane', key: 'waits' } as const, [], { shape: 'waits-1' })
const EMPTY_FLEET: Fleet = { children: [], at: 0, error: '', isShapeError: false, selfUrl: '' }
const fleet = atom({ plugin: 'agents-pane', key: 'fleet' } as const, EMPTY_FLEET, { shape: 'fleet-2' })
const git = atom({ plugin: 'agents-pane', key: 'git' } as const, {}, { shape: 'git-2' })
const now = atom({ plugin: 'agents-pane', key: 'now' } as const, 0)

function textOf(res: { content?: readonly unknown[] }): string {
  return (res.content ?? []).map(c => (c !== null && typeof c === 'object' && typeof (c as { text?: unknown }).text === 'string' ? (c as { text: string }).text : '')).join('')
}

// A call that does not answer in this long counts as failed, so a hung call never stops the poll.
const CALL_MS = 20_000

async function ask($: EngineInterface, tool: string, args: Record<string, unknown>): Promise<string> {
  const stop = new AbortController()
  const res = await Promise.race([
    $.mcp.call(SERVER, tool, args),
    $.clock.sleep(CALL_MS, { signal: stop.signal }).then(() => {
      throw new Error(`${tool} did not answer in ${CALL_MS / 1000} s`)
    }),
  ]).finally(() => stop.abort())
  const text = textOf(res)
  if (res.isError) throw new Error(text.slice(0, 160) || `${tool} failed`)
  return text
}

// GitHub's answer, or null when the call failed (rate limit, timeout, no gh): the caller keeps its last good value.
async function gh($: EngineInterface, path: string): Promise<string | null> {
  try {
    const r = await $.process.run(['gh', 'api', path], { timeoutMs: 20_000 })
    return r.exitCode === 0 ? r.stdout : null
  } catch {
    return null
  }
}

// One child's PR and CI, or null when a read failed. The skip list is checked before any GitHub call.
async function gitOf($: EngineInterface, c: Child, t: number): Promise<ChildGit | null> {
  const none: ChildGit = { repo: '', isSkipped: false, pr: null, ci: null, at: t, checkedAt: t }
  const src = sourceOf(await ask($, 'get_session', { session_id: c.id }))
  if (src === null) return none
  if (isSkipped(src.repo)) return { ...none, repo: src.repo, isSkipped: true }
  const base = `repos/${src.owner}/${src.repo}`
  let pr = null
  if (isSafeBranch(src.branch)) {
    const out = await gh($, `${base}/pulls?head=${encodeURIComponent(`${src.owner}:${src.branch}`)}&state=all&per_page=1`)
    if (out === null) return null
    pr = prOf(out, src.owner, src.repo)
  }
  // No PR found by branch: the "#212" at the end of the title, unverified, with no CI.
  const n = pr === null ? titlePr(c.title) : null
  if (n !== null) pr = { owner: src.owner, repo: src.repo, number: n, url: `https://github.com/${src.owner}/${src.repo}/pull/${n}`, state: 'open' as const, sha: '' }
  let ci = null
  if (pr !== null && pr.state === 'open' && /^[0-9a-f]{40}$/.test(pr.sha)) {
    const out = await gh($, `${base}/commits/${pr.sha}/check-runs?per_page=100`)
    if (out === null) return null
    ci = ciOf(out)
  }
  return { repo: src.repo, isSkipped: false, pr, ci, at: t, checkedAt: t }
}

// This copy of the module's poll: one at a time.
const poll: { isRunning: boolean; title: string } = { isRunning: false, title: '' }

async function pollFleet($: EngineInterface): Promise<void> {
  if (poll.isRunning) return
  poll.isRunning = true
  try {
    const t = await $.clock.now()
    await update($, now, () => t)
    let children: Child[] | null = null
    let error = ''
    let isShapeError = false
    try {
      children = parseSessions(await ask($, 'list_sessions', { children: true, limit: 50 }))
      if (children === null) {
        error = 'the session list came back in an unknown shape'
        isShapeError = true
      }
    } catch (err) {
      error = String((err as Error)?.message ?? err).slice(0, 160)
    }
    const kids = children
    await update($, fleet, f => (kids === null ? { ...f, error, isShapeError } : { ...f, children: kids, at: t, error: '', isShapeError: false }))
    // The token-log record: read the agents here too, so a subagent that ends mid-turn keeps its row.
    await refreshCost($).catch(() => {})
    if (kids !== null) {
      const known = await read($, git)
      const due = board(kids, t).filter(c => {
        const g = known[c.id]
        if (g === undefined) return true
        // A merged or closed PR, or a skipped repo, changes seldom; an open PR or none yet is read often.
        const isSettled = g.isSkipped || (g.pr !== null && g.pr.state !== 'open')
        return t - g.checkedAt > (isSettled ? GIT_DONE_MS : GIT_MS)
      })
      for (const c of due.slice(0, GIT_PER_POLL)) {
        let g: ChildGit | null = null
        try {
          g = await gitOf($, c, t)
        } catch {}
        const got = g
        // A failed read keeps the last good PR and CI, with their age, and is tried again at the next due time.
        await update($, git, m => {
          const old = m[c.id]
          return { ...m, [c.id]: got ?? (old ? { ...old, checkedAt: t } : { repo: '', isSkipped: false, pr: null, ci: null, at: 0, checkedAt: t }) }
        })
      }
    }
    await retitle($)
  } finally {
    poll.isRunning = false
  }
}

async function waitsNow($: EngineInterface): Promise<Wait[]> {
  const t = await $.clock.now()
  return allWaits(await read($, waits), (await read($, fleet)).children, t)
}

// The tab title carries the count; an open pane is retitled when it changes.
async function retitle($: EngineInterface): Promise<void> {
  const title = titleOf((await waitsNow($)).length)
  if (title === poll.title) return
  poll.title = title
  const isOpen = (await $.ui.panes()).some(p => p.id === PANE)
  if (isOpen) await $.ui.open({ id: PANE, title })
}

// The only opens: the person's press on the band, or their /agents-pane. Both are asked, so the
// pane is placed at any width. The mod never opens it unasked.
async function openPane($: EngineInterface): Promise<string> {
  const title = titleOf((await waitsNow($)).length)
  poll.title = title
  const r = await $.ui.open({ id: PANE, title })
  return r.isPlaced ? '' : r.reason
}

async function addWait($: EngineInterface, w: Wait): Promise<void> {
  await update($, waits, list => [...list.filter(x => x.id !== w.id), w].slice(-MAX_WAITS))
  await retitle($).catch(() => {})
}

async function dropWait($: EngineInterface, id: string): Promise<boolean> {
  let found = false
  await update($, waits, list => {
    found = list.some(x => x.id === id)
    return list.filter(x => x.id !== id)
  })
  await retitle($).catch(() => {})
  return found
}

// A dialog waits on the person while its tool call runs.
async function dialogWait($: EngineInterface, id: string, what: string, first: string): Promise<void> {
  const selfUrl = (await read($, fleet)).selfUrl
  await addWait($, { id: `dialog:${id}`, what, first, link: selfUrl, at: await $.clock.now(), source: 'dialog' })
}

export const register: Register = on => {
  on('session.start', async ($, e, next) => {
    const result = await next(e)
    await $.command.register({ name: 'agents-pane', description: 'Open the pane of what waits on you and your child sessions' })
    await $.tool.register({
      name: ADD,
      description:
        'Add a row to the "Waits on me" list in the agents pane: something the person must do now that no dialog shows, such as a paste into another tool or a test round to run. Give the thing in a few words, the first action, and a direct https link. Returns the id; call waits_done with it when the person has done it.',
      inputSchema: {
        type: 'object',
        properties: {
          what: { type: 'string', description: 'What waits on the person, in a few words (at most 120 characters)' },
          first_action: { type: 'string', description: 'The first thing the person does (at most 160 characters)' },
          link: { type: 'string', description: 'A direct https link to what they need (steps, file, PR)' },
        },
        required: ['what', 'first_action'],
      },
    })
    await $.tool.register({
      name: DONE,
      description: 'Remove a row from the "Waits on me" list when the person has done it. Give the id that waits_add returned.',
      inputSchema: { type: 'object', properties: { id: { type: 'string', description: 'The id from waits_add' } }, required: ['id'] },
    })
    try {
      const self = (await ask($, 'get_session', {})).match(/"id"\s*:\s*"(session_[A-Za-z0-9]{1,64})"/)?.[1]
      if (self !== undefined) await update($, fleet, f => ({ ...f, selfUrl: sessionUrl(self) }))
    } catch {}
    try {
      await $.clock.every(POLL_MS, () => pollFleet($).catch(() => {}))
      await $.clock.after(1, () => pollFleet($).catch(() => {}))
    } catch {}
    return result
  })

  on('command.run', { command: 'agents-pane' }, async $ => {
    const reason = await openPane($)
    // Opening the pane reads the fleet now; the reply waits for it at most 5 s.
    const stop = new AbortController()
    await Promise.race([pollFleet($).catch(() => {}), $.clock.sleep(5_000, { signal: stop.signal }).catch(() => {})]).finally(() => stop.abort())
    return { text: reason === '' ? 'Pane opened.' : `The pane waits to be shown: ${reason}` }
  })

  on('tool.run', { tool: 'mcp__agents-pane__waits_add' }, async ($, e) => {
    const at = await $.clock.now()
    const id = `w${at.toString(36)}${Math.floor(Math.random() * 1296).toString(36)}`
    const w = waitOf(e as unknown as Record<string, unknown>, id, at)
    if (typeof w === 'string') return { deny: w }
    await addWait($, w)
    return { result: `Added. id: ${id}. Call waits_done with this id when it is done.` }
  })

  on('tool.run', { tool: 'mcp__agents-pane__waits_done' }, async ($, e) => {
    const id = String((e as unknown as Record<string, unknown>).id ?? '')
    return (await dropWait($, id)) ? { result: `Removed ${id}.` } : { deny: `No wait with id ${id}.` }
  })

  on('tool.call', { tool: 'AskUserQuestion' }, async ($, e, next) => {
    const qs = (e as unknown as { questions?: { question?: unknown }[] }).questions
    const q = Array.isArray(qs) && typeof qs[0]?.question === 'string' ? qs[0].question : 'A question for you'
    try {
      await dialogWait($, e.tool_use_id, q.split('\n')[0]?.slice(0, 120) ?? q, 'Answer the question dialog')
    } catch {}
    try {
      return await next(e)
    } finally {
      await dropWait($, `dialog:${e.tool_use_id}`).catch(() => {})
    }
  })

  on('tool.call', { tool: 'ExitPlanMode' }, async ($, e, next) => {
    try {
      await dialogWait($, e.tool_use_id, 'A plan waits for your approval', 'Read the plan, then press Approve or say what to change')
    } catch {}
    try {
      return await next(e)
    } finally {
      await dropWait($, `dialog:${e.tool_use_id}`).catch(() => {})
    }
  })

  // The token-log /cost record: kept from 0.x with no UI.
  on('turn.start', async ($, e, next) => {
    if (e.agentId === undefined) await costTurnStart($).catch(() => {})
    return next(e)
  })

  on('turn.complete', async ($, e, next) => {
    const result = await next(e)
    // A subagent's end: read the agents now, while it is still in the list.
    if (e.agentId !== undefined) await refreshCost($).catch(() => {})
    if (e.agentId === undefined) {
      try {
        await costTurnEnd($, e.usage)
        // From a timer, so the turn end never waits for the disk.
        await $.clock.after(1, async () => void saveCost($))
      } catch {}
    }
    return result
  })

  on('session.end', async ($, e, next) => {
    try {
      await refreshCost($)
      await saveCost($)
    } catch {}
    return next(e)
  })

  // The band: one amber row, only while something waits. Pressing it opens the pane.
  on('ui.render', { component: 'AbovePrompt' }, async ($, e, next) => {
    if (e.props.hasSurvey) return next(e)
    await read($, now)
    const list = await waitsNow($)
    if (list.length === 0) return next(e)
    const { Box, Button, Text } = $.ui.resolve(e)
    const first = list[0]
    return (
      <Box key="waits" flexDirection="row" flexWrap="nowrap" alignItems="center" columnGap={2} paddingX={1}>
        <Box key="count" flexShrink={0}>
          <Text key="count" color={TONE_COLOR.amber} weight="bold">
            {`● ${list.length} ${list.length === 1 ? 'thing waits' : 'things wait'} on you`}
          </Text>
        </Box>
        <Box key="what" flexGrow={1} flexShrink={1} minWidth={0}>
          <Text key="what" wrap="end" maxLines={1} dimColor>
            {first?.what ?? ''}
          </Text>
        </Box>
        <Button
          key="open"
          label="Open"
          onPress={async () => {
            const reason = await openPane($)
            if (reason !== '') $.ui.log(`agents-pane waits to be shown: ${reason}`)
            void pollFleet($).catch(() => {})
          }}
        />
      </Box>
    )
  })

  on('ui.render', { component: 'Pane', requestId: PANE }, async ($, e) => {
    const { Box, Link, Text } = $.ui.resolve(e)
    // Read so each poll redraws the ages; the time itself comes from the clock.
    await read($, now)
    const t = await $.clock.now()
    const f = await read($, fleet)
    const list = allWaits(await read($, waits), f.children, t)
    const known = await read($, git)
    const rows = board(f.children, t)
    const link = (key: string, label: string, href: string) =>
      isSafeLink(href) ? <Link key={key} href={href} label={label} /> : <Text key={key}>{label}</Text>
    const head = (key: string, left: string, right: string) => (
      <Box key={key} flexDirection="row" justifyContent="space-between" columnGap={2}>
        <Text key={`${key}-l`} weight="bold">
          {left}
        </Text>
        <Text key={`${key}-r`} dimColor>
          {right}
        </Text>
      </Box>
    )

    const waitRows = list.map(w => (
      <Box key={`w-${w.id}`} flexDirection="column">
        <Box key={`w-${w.id}-a`} flexDirection="row" columnGap={1}>
          <Text key={`w-${w.id}-m`} color={TONE_COLOR.amber}>
            ●
          </Text>
          <Text key={`w-${w.id}-t`} wrap="end" maxLines={2} weight="semibold">
            {w.what}
          </Text>
        </Box>
        <Box key={`w-${w.id}-b`} flexDirection="row" columnGap={2} paddingLeft={2}>
          <Box key={`w-${w.id}-f`} flexGrow={1} flexShrink={1} minWidth={0}>
            <Text key={`w-${w.id}-ft`} wrap="end" maxLines={2} dimColor>
              {w.first}
            </Text>
          </Box>
          {w.link !== '' && link(`w-${w.id}-l`, 'open ↗', w.link)}
          {w.at > 0 && (
            <Text key={`w-${w.id}-age`} dimColor tabular>
              {ago(t - w.at)}
            </Text>
          )}
        </Box>
      </Box>
    ))

    const fleetRows = rows.slice(0, MAX_ROWS).map(c => {
      const look = lookOf(c, t)
      const g = known[c.id]
      const ci = ciLook(g?.pr ?? null, g?.ci ?? null, g?.isSkipped ?? false)
      // Kept from an older read after a failed one: say how old.
      const stale = g !== undefined && g.at > 0 && g.checkedAt > g.at ? ` · ${ago(t - g.at)} old` : ''
      return (
        <Box key={`c-${c.id}`} flexDirection="row" flexWrap="nowrap" columnGap={1}>
          <Text key={`c-${c.id}-m`} color={TONE_COLOR[look.tone]}>
            {look.mark}
          </Text>
          <Box key={`c-${c.id}-t`} flexGrow={1} flexShrink={1} minWidth={0}>
            {link(`c-${c.id}-tl`, shortTitle(c.title), sessionUrl(c.id))}
          </Box>
          {g?.pr && link(`c-${c.id}-pr`, `#${g.pr.number}`, g.pr.url)}
          <Text key={`c-${c.id}-w`} color={TONE_COLOR[look.tone]}>
            {look.word}
          </Text>
          {ci !== null && (
            <Text key={`c-${c.id}-ci`} color={TONE_COLOR[ci.tone]}>
              {`${ci.text}${stale}`}
            </Text>
          )}
          <Text key={`c-${c.id}-age`} dimColor tabular>
            {c.updatedAt > 0 ? ago(t - c.updatedAt) : ''}
          </Text>
        </Box>
      )
    })

    // Shown with children, after a good read that a failure followed, or when the answer's shape is unknown
    // (the server changed): never a blank. A session with no session server (a local one) shows no Fleet.
    const hasFleet = f.children.length > 0 || (f.error !== '' && (f.at > 0 || f.isShapeError))
    return (
      <Box flexDirection="column" rowGap={1}>
        <Box key="waits" flexDirection="column" rowGap={1}>
          {head('wh', 'Waits on me', list.length > 0 ? String(list.length) : '')}
          {list.length === 0 ? (
            <Text key="w-none" dimColor>
              Nothing waits on you.
            </Text>
          ) : (
            waitRows
          )}
        </Box>
        {hasFleet && (
          <Box key="fleet" flexDirection="column">
            {head('fh', 'Fleet', counts(rows, t))}
            {f.error !== '' && (
              <Text key="f-err" dimColor>
                {`Fleet unavailable: ${f.error}${f.at > 0 ? ` · last good ${ago(t - f.at)} ago` : ''}`}
              </Text>
            )}
            {fleetRows}
            {rows.length > MAX_ROWS && (
              <Text key="f-more" dimColor>
                {`+${rows.length - MAX_ROWS} more`}
              </Text>
            )}
          </Box>
        )}
      </Box>
    )
  })
}
