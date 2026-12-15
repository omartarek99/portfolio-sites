import { AuthPage, authMetadata } from '@/components/portal/AuthPage'

export const generateMetadata = authMetadata('login')

/** `?next=services` comes from the request window on Services: go back there afterwards. */
export default async function Page({ searchParams }: { searchParams: Promise<{ next?: string }> }) {
  const { next } = await searchParams
  return <AuthPage mode="login" next={next === 'services' ? 'services' : undefined} />
}
