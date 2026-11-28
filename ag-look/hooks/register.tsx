import type { Register } from 'claude-code'

import { LOOK, problems, theme } from './look'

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
