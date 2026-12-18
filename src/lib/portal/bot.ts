import { checkBotId } from 'botid/server'

/**
 * True when Vercel BotID judges the current request to be an automated bot. Called first in the
 * actions bots like to hammer (sign-up, login, request and enquiry forms) and in the upload endpoint.
 * The browser side is `instrumentation-client.ts`. Verified bots (search engines) are not blocked,
 * and in development every request counts as human. If the check itself cannot run (off Vercel, or
 * BotID not switched on for the project) it lets the request through: real visitors come first.
 */
export async function isBot(): Promise<boolean> {
  try {
    const { isBot: bot, isVerifiedBot } = await checkBotId()
    return bot && !isVerifiedBot
  } catch {
    return false
  }
}
