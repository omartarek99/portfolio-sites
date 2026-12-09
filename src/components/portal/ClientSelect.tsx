import { getTranslations } from 'next-intl/server'
import { listClients } from '@/lib/portal/db'

/** Dropdown of registered clients (admin forms), with an empty "no client" choice. */
export async function ClientSelect({ current, className }: { current?: string | null; className: string }) {
  const [t, clients] = await Promise.all([getTranslations('portal'), listClients()])
  return (
    <select
      name="clientId"
      defaultValue={current ?? ''}
      aria-label={t('project.client')}
      className={className}
    >
      <option value="">{t('home.new.noClient')}</option>
      {clients.map((c) => (
        <option key={c.id} value={c.id}>
          {c.name} ({c.email})
        </option>
      ))}
    </select>
  )
}
