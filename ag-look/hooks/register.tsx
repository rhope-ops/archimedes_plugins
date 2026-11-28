import type { Register, ThemeSetArgs } from 'claude-code'

import { makeColors } from './make-colors.js'

// Antigravity's default dark look, read from a screenshot: near-black tinted grays, a soft blue
// accent, plain sans text with no bubble round a reply, a quiet bubble for the person's words.
const { theme, problems } = makeColors({
  label: 'Antigravity style',
  roles: { accent: '#8ab4f8', danger: '#f28b82', success: '#81c995', warning: '#fdd663', pro: '#c58af9' },
  light: {
    gray: {
      anchors: {
        'surface-0': '#ffffff',
        'surface-1': '#f6f7f9',
        'surface-2': '#eef0f3',
        'text-primary': '#1b1c1f',
        'text-secondary': '#474a50',
        'text-muted': '#5f6369',
      },
    },
  },
  dark: {
    gray: {
      anchors: {
        'surface-0': '#0e0e10',
        'surface-1': '#151517',
        'surface-2': '#1b1b1e',
        'surface-3': '#212125',
        'text-primary': '#e8e8ea',
        'text-secondary': '#c0c0c5',
        'text-muted': '#92929a',
      },
    },
    git: { added: '#81c995', removed: '#f28b82' },
  },
})

const LOOK: ThemeSetArgs = {
  colors: theme,
  style: {
    Text: { fontFamily: ['sans'], fontSize: 16, lineHeight: 26 },
    Heading: { fontFamily: ['sans'], fontWeight: 'semibold' },
    // The reply is plain text on the page: no bubble, no padding.
    AssistantMessage: { padding: 0 },
    UserMessage: { backgroundColor: 'surface-2', radius: 14, paddingX: 16, paddingY: 10 },
    // Tool rows read as quiet notes, like Antigravity's "Worked for 14s".
    ToolUse: { color: 'text-muted', fontFamily: ['sans'] },
  },
}

export const register: Register = on => {
  on('session.start', async ($, e, next) => {
    const unpainted = problems.find(line => line.startsWith("Desktop won't paint"))
    if (unpainted !== undefined) $.ui.toast(unpainted)
    let set
    try {
      set = await $.theme.set(LOOK)
    } catch (error) {
      // A build with no `style`: the colors alone.
      $.ui.log(String(error))
      set = await $.theme.set({ colors: theme })
    }
    // Say whether a client draws it, so a person who sees nothing knows why.
    $.ui.status(set.isDrawn ? 'ag-look: on' : `ag-look: not drawn (${set.reason})`)
    return next(e)
  })
}
