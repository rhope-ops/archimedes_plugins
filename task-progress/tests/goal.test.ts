import { expect, test } from 'claude-code/testing'

import { isNotification } from '../hooks/goal'

test('notifications are not typed by the person', async () => {
  for (const t of ['<task-notification>x', '  <system-reminder>y', '<scheduled-wakeup>', '<background-task id=1>', '[SYSTEM NOTIFICATION] z', 'Another Claude session sent a message: hi'])
    expect(isNotification(t)).toBe(true)
  expect(isNotification('please fix the pane')).toBe(false)
})
