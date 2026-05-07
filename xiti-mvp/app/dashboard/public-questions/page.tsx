import { getActiveProfile } from '@/lib/auth/profile'
import PublicQuestionsClient from './PublicQuestionsClient'

export default async function PublicQuestionsPage() {
  const profile = await getActiveProfile()

  return (
    <PublicQuestionsClient
      role={profile?.role}
      schoolId={profile?.schoolId}
    />
  )
}
