import { useMemo } from 'react';
import { useTranslation } from '@/i18n';
import { openCall, openExternal, openMail, openWhatsApp } from '@/lib/links';
import { toast } from '@/ui';

/** Hands off to another app (browser, WhatsApp, mail, phone). A refused link is a toast, never a silent no-op. */
export function useOpen() {
  const { t } = useTranslation('common');
  return useMemo(() => {
    const run = (p: Promise<boolean>, message = t('errors.generic')) => void p.then((ok) => ok || toast.show(message, { tone: 'error' }));
    return {
      url: (u: string) => run(openExternal(u)),
      whatsapp: () => run(openWhatsApp()), // already falls back to email
      mail: () => run(openMail()),
      call: (message: string) => run(openCall(), message),
    };
  }, [t]);
}
