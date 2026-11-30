// Pure goal-line helpers: which turn texts the person typed, cleaning the model's answer, and the fallback goal.

// A turn whose text starts with one of these is not typed by the person: the goal model is not asked.
const NOTICE = ['<task-notification', '<system-reminder', '<scheduled-wakeup', '<background-task', '[SYSTEM NOTIFICATION', 'Another Claude session sent a message']
export function isNotification(text: string): boolean {
  const t = text.trimStart()
  return NOTICE.some(p => t.startsWith(p))
}

// A notification or a later message that continues the turn before it, within this long after that turn ended.
export const CONTINUE_MS = 120_000

// The model's answer as a goal: its first line, cut to 60 characters. '' when the model said "none" or
// said it could not tell (its own refusal text is never a goal).
const UNCLEAR = /\b(unclear|not clear|cannot (tell|determine)|no clear|unknown|n\/a)\b/i
// A label the model puts before the goal ("Goal phrase: ", "**Goal:** ", "Goal — "): a ':' after it, or a dash
// with a space on one side, so a hyphenated goal word ("Goal-setting page") stays.
const LABEL = /^(\*\*)?(goal phrase|goal|phrase|intent|label)(\*\*)?(\s*:|\s+[-–—]|[-–—]\s+)\s*(\*\*)?\s*/i
export function cleanGoal(text: string): string {
  const line = (text.split('\n').find(l => l.trim() !== '') ?? '').trim()
  const bare = line.replace(LABEL, '').replace(/^["'`*]+|["'`*.]+$/g, '').trim()
  if (bare.toLowerCase() === 'none' || UNCLEAR.test(bare)) return ''
  return bare.length > 60 ? `${bare.slice(0, 59)}…` : bare
}

// The first 7 words of the person's prompt, on one line, at most 60 characters.
export function promptWords(prompt: string): string {
  const words = prompt.split(/\s+/).filter(w => w !== '').slice(0, 7).join(' ')
  return words.length > 60 ? `${words.slice(0, 59)}…` : words
}
