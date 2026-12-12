import { readFileSync } from 'node:fs'

// mespeak's ESpeak.js contains a few Latin-1 bytes that Vite 8/Rolldown rejects
// as invalid UTF-8. Reading it as Latin-1 preserves every character code.
export const mespeakLatin1 = {
  name: 'mespeak-latin1',
  enforce: 'pre',
  load(id) {
    const clean = id.split('?')[0]
    if (/node_modules[\\/]mespeak[\\/]src[\\/](ESpeak|index)\.js$/.test(clean)) {
      return readFileSync(clean, 'latin1')
    }
    return null
  },
}
