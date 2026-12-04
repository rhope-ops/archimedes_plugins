// Pure parts of the file list: roles, the list's caps, and how a touch, a change and a commit update it.

import type { AgentFile, DiffLine, FileEntry, FileHunk } from '../types'

// What an agent does, by its type. Fixed colors per role (the task-progress band uses the same).
export type Role = 'main' | 'worker' | 'reviewer' | 'explore'
export const ROLES: readonly Role[] = ['main', 'worker', 'reviewer', 'explore']
export function roleOf(type: string | undefined): Role {
  if (type === undefined || type === '' || type === 'main') return 'main'
  const t = type.toLowerCase()
  if (t.includes('review')) return 'reviewer'
  if (t === 'explore' || t === 'plan' || t.includes('explor') || t.includes('research')) return 'explore'
  return 'worker'
}
export const ROLE_HEX: Record<Role, string> = {
  main: '#8b6cff',
  worker: '#14a8a2',
  reviewer: '#d9479c',
  explore: '#8a98ae',
}
export const ROLE_NAMED: Record<Role, string> = {
  main: 'blueBright',
  worker: 'cyanBright',
  reviewer: 'magenta',
  explore: 'gray',
}

// The agent type shown beside the role tag: only when it says more than the role word does.
export function typeLabel(type: string): string {
  const t = type.trim()
  const role = roleOf(t)
  const bare = t.toLowerCase().replace(/[-_\s]+/g, '')
  // Hidden when it only repeats the role ("reviewer", "review", "explorer", "workers") or says nothing.
  const stem = role.slice(0, 6)
  if (bare === 'generalpurpose' || bare === 'main' || (bare.startsWith(stem) && bare.length <= role.length + 2)) return ''
  return t
}

// Diff colors: added and removed lines, and the stronger mark on the changed words.
export const DIFF = {
  addBg: '#2ea86522',
  addMark: '#2ea86566',
  addFg: '#2ea865',
  delBg: '#e0525222',
  delMark: '#e0525266',
  delFg: '#e05252',
}

export const MAX_FILES = 300
export const MAX_HUNKS = 20
// Old file text read for a diff: at most this many bytes. A longer file gets counts only.
export const READ_CAP = 256 * 1024

export const READS = new Set(['Read', 'NotebookRead'])
export const WRITES = new Set(['Edit', 'MultiEdit', 'Write', 'NotebookEdit'])

// A real `git commit` (not commit-tree, --dry-run, or the word in a path or message).
export const COMMIT = /(^|[;&|]\s*)git\s+((-[cC]\s+\S+|--?[\w-]+(=\S+)?)\s+)*commit(?![-\w])(?![^;&|]*--dry-run)/

function upsert(list: readonly FileEntry[], path: string, fn: (f: FileEntry) => FileEntry): FileEntry[] {
  const old = list.find(f => f.path === path)
  const base: FileEntry = old ?? { path, state: 'read', isActive: false, at: 0, agents: [], add: 0, del: 0, hunks: [], by: {} }
  return [...list.filter(f => f.path !== path), fn(base)].slice(-MAX_FILES)
}

const withAgent = (agents: readonly string[], agent: string) => (agents.includes(agent) ? [...agents] : [...agents, agent])
const NONE: AgentFile = { state: 'read', add: 0, del: 0, isActive: false }
const mine = (f: FileEntry, agent: string): AgentFile => f.by[agent] ?? NONE

// A tool starts (`isActive` true) or ends (false) on a file.
export function touch(list: readonly FileEntry[], path: string, agent: string, at: number, isActive: boolean): FileEntry[] {
  return upsert(list, path, f => ({
    ...f,
    isActive,
    at,
    agents: withAgent(f.agents, agent),
    by: { ...f.by, [agent]: { ...mine(f, agent), isActive } },
  }))
}

// A change that worked: the file counts as changed, with its hunk (newest last, capped).
export function change(
  list: readonly FileEntry[],
  path: string,
  agent: string,
  at: number,
  hunk: Omit<FileHunk, 'agent' | 'at'> | null,
  add: number,
  del: number,
): FileEntry[] {
  return upsert(list, path, f => ({
    ...f,
    // Decided once, at the first change: a later Edit of a file this session made keeps it new.
    isNew: f.isNew ?? (f.state === 'read' && f.hunks.length === 0 && del === 0 && hunk !== null && hunk.lines.length > 0 && hunk.lines.every(l => l.kind === '+') && (hunk.lines[0]?.n ?? 1) === 1),
    state: 'changed',
    isActive: false,
    at,
    changedAt: at,
    agents: withAgent(f.agents, agent),
    add: f.add + add,
    del: f.del + del,
    hunks: hunk === null || hunk.lines.length === 0 ? f.hunks : [...f.hunks, { ...hunk, agent, at }].slice(-MAX_HUNKS),
    by: { ...f.by, [agent]: { state: 'changed', add: mine(f, agent).add + add, del: mine(f, agent).del + del, isActive: false } },
  }))
}

// After a git commit that worked, the changed files count as committed.
export function commit(list: readonly FileEntry[]): FileEntry[] {
  return list.map(f =>
    f.state === 'changed'
      ? {
          ...f,
          state: 'committed',
          by: Object.fromEntries(Object.entries(f.by).map(([k, v]) => [k, v.state === 'changed' ? { ...v, state: 'committed' } : v])),
        }
      : f,
  )
}

// UTF-8 bytes of a text, without TextEncoder: the size the read cap counts.
export function utf8Bytes(text: string): number {
  let n = 0
  for (let i = 0; i < text.length; i++) {
    const c = text.charCodeAt(i)
    if (c < 0x80) n += 1
    else if (c < 0x800) n += 2
    else if (c >= 0xd800 && c <= 0xdbff) {
      n += 4
      i++
    } else n += 3
  }
  return n
}

// A path to show: relative to the session folder when inside it, else the last 3 parts.
export function shortPath(path: string, cwd: string): string {
  const root = cwd.endsWith('/') ? cwd : `${cwd}/`
  if (cwd !== '' && cwd !== '/' && path.startsWith(root)) return path.slice(root.length)
  const parts = path.split('/').filter(p => p !== '')
  return parts.length > 3 ? `…/${parts.slice(-3).join('/')}` : path
}

// The small file-type label of a path, from its extension: "TS", "TSX", "MD", "{ }" for JSON, else the
// extension in capitals (at most 4 letters), else "FILE".
export function fileKind(path: string): string {
  const name = path.slice(path.lastIndexOf('/') + 1)
  const dot = name.lastIndexOf('.')
  if (dot <= 0 || dot === name.length - 1) return 'FILE'
  const ext = name.slice(dot + 1).toLowerCase()
  if (ext === 'json') return '{ }'
  return ext.slice(0, 4).toUpperCase()
}

// The folder of a path and its file name; the folder is "." for a file in the session folder.
export function splitPath(path: string): { dir: string; name: string } {
  const at = path.lastIndexOf('/')
  return at < 0 ? { dir: '.', name: path } : { dir: path.slice(0, at) || '/', name: path.slice(at + 1) }
}

// A folder in at most `n` characters, cut from the LEFT so its end stays: "…/hooks/deep". It breaks at a
// folder boundary when one is left.
export function elideLeft(dir: string, n: number): string {
  if (dir.length <= n) return dir
  if (n < 2) return '…'
  const tail = dir.slice(dir.length - (n - 1))
  const slash = tail.indexOf('/')
  return `…${slash > 0 ? tail.slice(slash) : tail}`
}

// ---- The file tree and the side-by-side diff (0.12.0) ----

// A: the file was created in this session (every change only adds lines, from line 1). M: changed.
export function changeMark(f: { hunks: readonly { lines: readonly DiffLine[] }[]; del: number; isNew?: boolean }): 'A' | 'M' {
  // Set at the first change; older entries without it fall back to the hunks.
  if (f.isNew !== undefined) return f.isNew ? 'A' : 'M'
  if (f.del > 0 || f.hunks.length === 0) return 'M'
  const first = f.hunks[0]?.lines.find(l => l.n !== null)?.n
  const onlyAdds = f.hunks.every(h => h.lines.every(l => l.kind === '+'))
  return onlyAdds && (first === undefined || first === null || first === 1) ? 'A' : 'M'
}

// Changed files grouped by folder, folders A→Z, files A→Z inside each. `rel` is the shown path.
export function fileTree<T extends { rel: string }>(items: readonly T[]): { dir: string; files: T[] }[] {
  const groups = new Map<string, T[]>()
  for (const it of items) {
    const at = it.rel.lastIndexOf('/')
    const dir = at < 0 ? '' : it.rel.slice(0, at + 1)
    groups.set(dir, [...(groups.get(dir) ?? []), it])
  }
  return [...groups.entries()]
    .sort(([a], [b]) => (a === '' ? -1 : b === '' ? 1 : a.localeCompare(b)))
    .map(([dir, files]) => ({ dir, files: [...files].sort((x, y) => x.rel.localeCompare(y.rel)) }))
}

// One side of a side-by-side row: the line number (null when unknown), its kind and text, its word mark.
export type Side = { n: number | null; kind: ' ' | '+' | '-'; text: string; mark?: [number, number] }
export type SplitRow = { left: Side | null; right: Side | null }

// A unified hunk as side-by-side rows: a kept line on both sides, a run of removed lines beside the
// run of added lines that follows it, paired top to bottom. Kept lines on the right are numbered by the
// running offset of added less removed lines.
export function splitRows(lines: readonly DiffLine[]): SplitRow[] {
  const rows: SplitRow[] = []
  let offset = 0
  let k = 0
  while (k < lines.length) {
    const l = lines[k] as DiffLine
    if (l.kind === ' ') {
      rows.push({ left: { ...l }, right: { ...l, n: l.n === null ? null : l.n + offset } })
      k++
      continue
    }
    let r = k
    while (r < lines.length && lines[r]?.kind === '-') r++
    let s = r
    while (s < lines.length && lines[s]?.kind === '+') s++
    const del = lines.slice(k, r)
    const add = lines.slice(r, s)
    for (let i = 0; i < Math.max(del.length, add.length); i++) rows.push({ left: del[i] ? { ...(del[i] as DiffLine) } : null, right: add[i] ? { ...(add[i] as DiffLine) } : null })
    offset += add.length - del.length
    k = Math.max(s, k + 1)
  }
  return rows
}

// The pane is wide enough for two columns of code from this many cells.
export const SPLIT_MIN_COLUMNS = 96
