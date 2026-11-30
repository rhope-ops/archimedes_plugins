import { expect, test } from 'claude-code/testing'

import { stepGoal } from '../hooks/tasks'

const t = (id: string, status: 'pending' | 'in_progress' | 'completed', title: string) => ({ id, status, title })

test('step n of total with the task in progress; n = done + 1, at most the total', async () => {
  const list = [t('1', 'completed', 'a'), t('2', 'in_progress', 'Fixing b'), t('3', 'pending', 'c')]
  expect(stepGoal(list, 'Goal')).toBe('step 2 of 3 · Fixing b')
  // No task in progress: the fallback follows the count.
  expect(stepGoal([t('1', 'pending', 'a')], 'Goal')).toBe('step 1 of 1 · Goal')
  // All done: capped at the total.
  expect(stepGoal([t('1', 'completed', 'a'), t('2', 'completed', 'b')], '')).toBe('step 2 of 2')
  // No tasks: today's goal text.
  expect(stepGoal([], 'Goal')).toBe('Goal')
})
