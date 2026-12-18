// Which turn texts the person did not type: a notification continues the turn before it.

const NOTICE = ['<task-notification', '<system-reminder', '<scheduled-wakeup', '<background-task', '[SYSTEM NOTIFICATION', 'Another Claude session sent a message']
export function isNotification(text: string): boolean {
  const t = text.trimStart()
  return NOTICE.some(p => t.startsWith(p))
}

// A notification less than this long after the turn ended continues that turn's clock.
export const CONTINUE_MS = 120_000
