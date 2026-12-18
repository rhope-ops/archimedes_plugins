// Pure fleet and waits logic: parse the session server's answers and GitHub's, and decide each row's
// mark, word and color. No engine calls, so every rule here has a plain test.
import type { Child, Ci, Pr, Wait } from '../types'

// Repositories the mod never calls GitHub for (a hard rule of the Administrator's).
export const SKIP = ['nomos', 'poros', 'chrysos']
// A working child with no activity for this long is "quiet": it may be stuck.
export const QUIET_MS = 20 * 60_000
// A finished child older than this leaves the board.
export const DONE_KEEP_MS = 12 * 60 * 60_000
// Waits added through the tool expire after this long, so a forgotten one does not stay forever.
export const WAIT_KEEP_MS = 24 * 60 * 60_000
export const MAX_WAITS = 20
export const MAX_ROWS = 12

export type Tone = 'amber' | 'blue' | 'green' | 'red' | 'dim'
// One meaning per color: amber needs you, blue works, green is done or passed, red failed.
export const TONE_COLOR: Record<Tone, string> = { amber: 'warning', blue: 'suggestion', green: 'success', red: 'error', dim: 'inactive' }

const BUCKETS: Record<string, Child['bucket']> = {
  SESSION_STATUS_BUCKET_WORKING: 'working',
  SESSION_STATUS_BUCKET_BLOCKED: 'blocked',
  SESSION_STATUS_BUCKET_REVIEW_READY: 'ready',
  SESSION_STATUS_BUCKET_COMPLETED: 'done',
  SESSION_STATUS_BUCKET_FAILED: 'failed',
}

const str = (x: unknown) => (typeof x === 'string' ? x : '')
const obj = (x: unknown) => (x !== null && typeof x === 'object' ? (x as Record<string, unknown>) : {})

// The JSON object in a tool's text: the whole text, or from its first "{" (a server may add a line before it).
export function jsonOf(text: string): Record<string, unknown> | null {
  for (const t of [text, text.slice(Math.max(0, text.indexOf('{')))]) {
    try {
      const v = JSON.parse(t)
      if (v !== null && typeof v === 'object') return v as Record<string, unknown>
    } catch {}
  }
  return null
}

export const sessionUrl = (id: string) => `https://claude.ai/code/${id}`
export const isSafeLink = (url: string) => /^https:\/\/[^\s\u0000-\u001f\u007f]{1,2040}$/.test(url)
// Text from outside (a tool's input, a session title) with control characters taken out.
export const clean = (t: string) => t.replace(/[\u0000-\u001f\u007f]/g, ' ')

// list_sessions → the children, or null when the answer is not the expected shape.
export function parseSessions(text: string): Child[] | null {
  const root = jsonOf(text)
  if (root === null) return null
  const page = root.ccr !== undefined ? obj(root.ccr) : root
  // An empty page has no data key at all: {"ccr":{"first_id":…,"last_id":…}}.
  const data = page.data ?? ('first_id' in page || 'last_id' in page || 'has_more' in page ? [] : undefined)
  if (!Array.isArray(data)) return null
  return data
    .map(obj)
    .filter(s => /^session_[A-Za-z0-9]{1,64}$/.test(str(s.id)))
    .map(s => {
      const summary = obj(s.post_turn_summary)
      const updated = Date.parse(str(s.updated_at))
      return {
        id: str(s.id),
        title: clean(str(s.title)).slice(0, 200) || 'Untitled session',
        bucket: BUCKETS[str(s.status_bucket)] ?? 'working',
        updatedAt: Number.isFinite(updated) ? updated : 0,
        needsAction: clean(str(summary.needs_action)).slice(0, 200),
        isArchived: str(s.session_status) === 'SESSION_STATUS_ARCHIVED',
      }
    })
}

// get_session → the child's GitHub repository and its current branch.
export function sourceOf(text: string): { owner: string; repo: string; branch: string } | null {
  const root = jsonOf(text)
  if (root === null) return null
  const s = obj(root.ccr ?? root)
  const sources = obj(s.session_context).sources
  const url = Array.isArray(sources) ? sources.map(x => str(obj(obj(x).git_repository).url)).find(u => u !== '') ?? '' : ''
  const m = /^https:\/\/github\.com\/([A-Za-z0-9_.-]{1,100})\/([A-Za-z0-9_.-]{1,100}?)(?:\.git)?\/?$/.exec(url)
  if (!m || [m[1], m[2]].some(x => x === undefined || /^\.+$/.test(x))) return null
  const branches = Object.values(obj(obj(s.external_metadata).current_branches)).map(str)
  const branch = branches.find(b => b !== '') ?? ''
  return { owner: m[1] ?? '', repo: m[2] ?? '', branch }
}

export const isSkipped = (repo: string) => SKIP.includes(repo.toLowerCase())
// A branch name safe to put in a GitHub API query.
export const isSafeBranch = (b: string) => /^[A-Za-z0-9._\/-]{1,200}$/.test(b) && !['main', 'master'].includes(b)

// GitHub pulls?head=… → the newest PR of the branch.
export function prOf(text: string, owner: string, repo: string): Pr | null {
  let list: unknown
  try {
    list = JSON.parse(text)
  } catch {
    return null
  }
  if (!Array.isArray(list) || list.length === 0) return null
  const p = obj(list[0])
  const number = typeof p.number === 'number' ? p.number : NaN
  if (!Number.isInteger(number)) return null
  const state: Pr['state'] = str(p.merged_at) !== '' ? 'merged' : str(p.state) === 'open' ? 'open' : 'closed'
  return { owner, repo, number, url: `https://github.com/${owner}/${repo}/pull/${number}`, state, sha: str(obj(p.head).sha) }
}

// GitHub check-runs → one CI state.
export function ciOf(text: string): Ci | null {
  const root = jsonOf(text)
  if (root === null || !Array.isArray(root.check_runs)) return null
  const runs = root.check_runs.map(obj)
  const total = runs.length
  const failed = runs.filter(r => ['failure', 'timed_out', 'cancelled', 'action_required', 'startup_failure'].includes(str(r.conclusion))).length
  const running = runs.some(r => str(r.status) !== 'completed')
  const state: Ci['state'] = total === 0 ? 'none' : failed > 0 ? 'fail' : running ? 'running' : 'pass'
  return { state, failed, total }
}

// "#212" in a title such as "Billing · ledger fix · 2026-12-18 · #212", when GitHub gave no PR.
export function titlePr(title: string): number | null {
  const m = /#(\d{1,7})\s*$/.exec(title.trim())
  return m ? Number(m[1]) : null
}

// The title without its date and PR parts, which the row shows on its own.
export function shortTitle(title: string): string {
  return title
    .split(' · ')
    .filter(part => !/^\d{4}-\d{2}-\d{2}$/.test(part.trim()) && !/^#\d+$/.test(part.trim()))
    .join(' · ')
}

export function ago(ms: number): string {
  const s = Math.max(0, Math.round(ms / 1000))
  if (s < 60) return 'now'
  if (s < 3600) return `${Math.floor(s / 60)}m`
  if (s < 86_400) return `${Math.floor(s / 3600)}h`
  return `${Math.floor(s / 86_400)}d`
}

export type Look = { mark: string; word: string; tone: Tone; rank: number }

// One child's mark, word and color; rank sorts the board: needs you, failed, working, done.
export function lookOf(c: Child, now: number): Look {
  if (c.bucket === 'blocked') return { mark: '●', word: 'blocked', tone: 'amber', rank: 0 }
  if (c.bucket === 'working' && c.updatedAt > 0 && now - c.updatedAt > QUIET_MS) return { mark: '▲', word: `quiet ${ago(now - c.updatedAt)}`, tone: 'amber', rank: 0 }
  if (c.bucket === 'failed') return { mark: '✕', word: 'failed', tone: 'red', rank: 1 }
  if (c.bucket === 'working') return { mark: '◐', word: 'working', tone: 'blue', rank: 2 }
  if (c.bucket === 'ready') return { mark: '✓', word: 'ready', tone: 'green', rank: 3 }
  return { mark: '✓', word: 'done', tone: 'green', rank: 4 }
}

export function ciLook(pr: Pr | null, ci: Ci | null, isSkip: boolean): { text: string; tone: Tone } | null {
  if (isSkip) return { text: 'not checked', tone: 'dim' }
  if (pr === null) return null
  if (pr.state === 'merged') return { text: 'merged', tone: 'green' }
  if (pr.state === 'closed') return { text: 'closed', tone: 'dim' }
  if (ci === null || ci.state === 'none') return { text: 'no CI', tone: 'dim' }
  if (ci.state === 'fail') return { text: `✕ CI ${ci.failed}/${ci.total}`, tone: 'red' }
  if (ci.state === 'running') return { text: '… CI', tone: 'blue' }
  return { text: '✓ CI', tone: 'green' }
}

// The board: the children to show, sorted, with done ones older than DONE_KEEP_MS left out.
export function board(children: readonly Child[], now: number): Child[] {
  return children
    .filter(c => !((c.bucket === 'done' || c.isArchived) && now - c.updatedAt > DONE_KEEP_MS))
    .map(c => ({ c, look: lookOf(c, now) }))
    .sort((a, b) => a.look.rank - b.look.rank || b.c.updatedAt - a.c.updatedAt)
    .map(x => x.c)
}

// The header's counts: "2 working · 1 blocked · 2 done".
export function counts(children: readonly Child[], now: number): string {
  const n: Record<string, number> = {}
  for (const c of children) {
    const w = lookOf(c, now).word.startsWith('quiet') ? 'quiet' : lookOf(c, now).word
    n[w] = (n[w] ?? 0) + 1
  }
  return ['blocked', 'quiet', 'failed', 'working', 'ready', 'done']
    .filter(w => (n[w] ?? 0) > 0)
    .map(w => `${n[w]} ${w}`)
    .join(' · ')
}

// Everything that waits on the person: this session's own (dialogs, the tool), then each blocked child.
export function allWaits(own: readonly Wait[], children: readonly Child[], now: number): Wait[] {
  const fresh = own.filter(w => w.source === 'dialog' || now - w.at < WAIT_KEEP_MS)
  const blocked: Wait[] = children
    .filter(c => c.bucket === 'blocked' && !c.isArchived)
    .map(c => ({
      id: `child:${c.id}`,
      what: `${shortTitle(c.title)} is blocked`,
      first: c.needsAction !== '' ? c.needsAction : 'Open it and answer its question',
      link: sessionUrl(c.id),
      at: c.updatedAt,
      source: 'child' as const,
    }))
  return [...fresh, ...blocked]
}

// The pane's tab title: the count when something waits.
export const titleOf = (waits: number) => (waits > 0 ? `Waits ${waits}` : 'Fleet')

// Clean the tool's input into a wait, or the reason it is refused.
export function waitOf(input: Record<string, unknown>, id: string, at: number): Wait | string {
  const what = clean(str(input.what)).trim().split('\n')[0]?.slice(0, 120) ?? ''
  const first = clean(str(input.first_action)).trim().split('\n')[0]?.slice(0, 160) ?? ''
  const link = str(input.link).trim()
  if (what === '') return 'what is required: the thing that waits on the person, in a few words'
  if (first === '') return 'first_action is required: the first thing the person does'
  if (link !== '' && !isSafeLink(link)) return 'link must be one https:// address'
  return { id, what, first, link, at, source: 'tool' }
}
