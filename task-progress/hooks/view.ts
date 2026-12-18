// Pure band helpers: the clock, the estimate from the task list, and one color per state.
import type { TaskList } from '../types'

// One color each, on every surface: running (blue), done (green), stopped or failed (red).
export type BandState = 'running' | 'done' | 'stopped'
export const STATE_HEX: Record<BandState, string> = { running: '#3b7ddd', done: '#2ea865', stopped: '#e05252' }
export const STATE_NAMED: Record<BandState, string> = { running: 'cyan', done: 'green', stopped: 'red' }
export const SPIN = ['◐', '◓', '◑', '◒']

export function clock(ms: number): string {
  const s = Math.max(0, Math.round(ms / 1000))
  const mmss = `${String(Math.floor(s / 60) % 60).padStart(s >= 3600 ? 2 : 1, '0')}:${String(s % 60).padStart(2, '0')}`
  return s >= 3600 ? `${Math.floor(s / 3600)}:${mmss}` : mmss
}

// "~5m" or "~40s": a rough time, never more precise than it can be.
export function rough(ms: number): string {
  const s = Math.max(1, Math.round(ms / 1000))
  if (s < 60) return `~${Math.max(10, Math.round(s / 10) * 10)}s`
  return `~${Math.round(s / 60)}m`
}

// The share of the list that is done (a fact), and the time left (an estimate): the time per task done in
// this turn × the tasks left. No estimate until a task is done in this turn, or when none is left.
export function estimate(list: TaskList, doneThisTurn: number, elapsedMs: number): { frac: number | null; leftMs: number | null } {
  if (list.length === 0) return { frac: null, leftMs: null }
  const done = list.filter(t => t.status === 'completed').length
  const left = list.length - done
  const frac = done / list.length
  if (doneThisTurn < 1 || left < 1) return { frac, leftMs: null }
  return { frac, leftMs: (elapsedMs / doneThisTurn) * left }
}

// Cut a text to `width` cells, with an ellipsis when cut.
export function fit(text: string, width: number): string {
  if (width <= 0) return ''
  const chars = [...text]
  return chars.length <= width ? text : `${chars.slice(0, Math.max(0, width - 1)).join('')}…`
}

// Short label for the tool that runs now ("Bash: git status").
export function describe(tool: string, input: Record<string, unknown>): string {
  const pick = (k: string) => (typeof input[k] === 'string' ? (input[k] as string) : '')
  const detail = (pick('description') || pick('subject') || pick('file_path') || pick('pattern') || pick('command') || pick('url')).split('\n')[0] ?? ''
  const short = detail.length > 50 ? `${detail.slice(0, 49)}…` : detail
  const name = tool.startsWith('mcp__') ? (tool.split('__').pop() ?? tool) : tool
  return short ? `${name}: ${short}` : name
}
