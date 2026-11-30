import { expect, test } from 'claude-code/testing'

import { cleanGoal, isNotification, promptWords } from '../hooks/goal'

test('cleanGoal: the first line; none and unclear answers give no goal', async () => {
  expect(cleanGoal('"Polish the subagents pane."\nseconds: 60')).toBe('Polish the subagents pane')
  expect(cleanGoal('none')).toBe('')
  expect(cleanGoal('None.\nseconds: 10')).toBe('')
  expect(cleanGoal('Goal phrase unclear')).toBe('')
  for (const t of ['I cannot tell what this is for', 'Not clear', 'No clear goal here', 'Unknown', 'N/A', 'I cannot determine it']) expect(cleanGoal(t)).toBe('')
})

test('notifications are not typed by the person', async () => {
  for (const t of ['<task-notification>x', '  <system-reminder>y', '<scheduled-wakeup>', '<background-task id=1>', '[SYSTEM NOTIFICATION] z', 'Another Claude session sent a message: hi'])
    expect(isNotification(t)).toBe(true)
  expect(isNotification('please fix the pane')).toBe(false)
})

test('promptWords: first 7 words, one line, at most 60 characters', async () => {
  expect(promptWords('one two\nthree four five six seven eight nine')).toBe('one two three four five six seven')
  expect(promptWords('x'.repeat(100)).length).toBe(60)
})
