import { expect, test } from 'claude-code/testing'

// Importing the look runs makeColors. A color it can't use throws there, and then this file
// does not load and the test fails: the same error that stops the mod loading in a session.
import { LOOK, problems } from '../hooks/look'

test('the look builds, and Desktop paints it', async () => {
  expect(LOOK.colors).toBeDefined()
  expect(problems.filter(line => line.startsWith("Desktop won't paint"))).toEqual([])
})

test('the look sets the type and message styles', async () => {
  expect(LOOK.style?.Text).toMatchObject({ fontFamily: ['sans'] })
  expect(LOOK.style?.AssistantMessage).toBeDefined()
})
