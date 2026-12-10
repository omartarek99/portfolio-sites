import type { BaseEnv } from './config';
import type { Log } from './ctx';

/** Operator alerts for Omar (new brief, client request, milestone feedback…). Never throws; failures are only logged. */
export type Alert = (subject: string, text: string) => Promise<void>;

const oneLine = (s: string) => s.replace(/[\r\n]+/g, ' ').slice(0, 200); // header-injection safe

export function createAlert(env: BaseEnv, log: Log, fetchImpl: typeof fetch = fetch): Alert {
  const post = async (url: string, headers: Record<string, string>, body: unknown) =>
    fetchImpl(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', ...headers },
      body: JSON.stringify(body),
      signal: AbortSignal.timeout(8000),
    });

  return async (subject, text) => {
    const jobs: Array<[string, Promise<Response>]> = [];
    if (env.RESEND_API_KEY && env.ADMIN_EMAIL) {
      // plain-text body only: user-supplied content is never rendered as HTML
      jobs.push([
        'email',
        post('https://api.resend.com/emails', { Authorization: `Bearer ${env.RESEND_API_KEY}` }, { from: env.MAIL_FROM, to: [env.ADMIN_EMAIL], subject: oneLine(subject), text }),
      ]);
    }
    if (env.TELEGRAM_BOT_TOKEN && env.TELEGRAM_CHAT_ID) {
      jobs.push([
        'telegram',
        post(`https://api.telegram.org/bot${env.TELEGRAM_BOT_TOKEN}/sendMessage`, {}, {
          chat_id: env.TELEGRAM_CHAT_ID,
          text: `${oneLine(subject)}\n\n${text}`.slice(0, 4000),
          disable_web_page_preview: true,
        }),
      ]);
    }
    const res = await Promise.allSettled(jobs.map(([, p]) => p));
    res.forEach((r, i) => {
      const channel = jobs[i]![0];
      // channel + status only: the Telegram URL contains the bot token, so never log URLs or error objects
      if (r.status === 'rejected') log.warn({ channel }, 'alert failed');
      else if (!r.value.ok) log.warn({ channel, status: r.value.status }, 'alert rejected');
    });
  };
}

export const noAlert: Alert = async () => {};
