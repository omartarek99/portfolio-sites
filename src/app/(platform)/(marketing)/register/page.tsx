import { AuthPage, authMetadata } from '@/components/portal/AuthPage'

export const generateMetadata = authMetadata('register')

export default function Page() {
  return <AuthPage mode="register" />
}
