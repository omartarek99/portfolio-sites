import { AuthPage, authMetadata } from '@/components/portal/AuthPage'

export const generateMetadata = authMetadata('login')

export default function Page() {
  return <AuthPage mode="login" />
}
