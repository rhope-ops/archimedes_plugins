export type TaskStatus = 'pending' | 'in_progress' | 'completed'

// The session's task list, as the TaskCreate, TaskUpdate and TodoWrite calls that worked built it.
// `title` is what the task is for: its activeForm, else its subject (or a todo's content).
export type TaskEntry = { id: string; status: TaskStatus; title: string }
export type TaskList = TaskEntry[]

// The band's turn: its clock, what runs now, and the tasks done in it.
export type Progress = {
  isRunning: boolean
  startedAt: number
  endedAt: number
  // The main conversation's tool that runs now, '' between tools.
  current: string
  // The last thing that ran, shown between tools so the row never goes blank.
  last: string
  outcome: '' | 'done' | 'stopped'
  turnId: string
  completedInTurn: string[]
  // True once the task list changed in this turn: a list left from an earlier turn does not take the row.
  hasTaskChange: boolean
}

declare module 'claude-code' {
  interface PluginState {
    'task-progress': {
      progress: Shaped<Progress | null>
      tasks: Shaped<TaskList>
      now: number
      isHidden: boolean
    }
  }
}
