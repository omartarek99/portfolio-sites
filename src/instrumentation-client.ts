import { initBotId } from 'botid/client/core'

// Server actions post to the page that holds the form, so these are the form pages (and their
// Arabic twins), plus the upload endpoint. The matching server checks are in src/lib/portal/bot.ts.
const pages = ['/login', '/register', '/request', '/services', '/portal']

initBotId({
  protect: [
    ...pages.flatMap((path) => [path, `/ar${path}`]).map((path) => ({ path, method: 'POST' })),
    { path: '/api/upload', method: 'POST' },
  ],
})
