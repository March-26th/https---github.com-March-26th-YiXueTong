import QuestionList from '@/components/questions/QuestionList'
import { getActiveProfile } from '@/lib/auth/profile'

export default async function QuestionsPage() {
  const profile = await getActiveProfile()

  return (
    <div className="p-6">
      <h1 className="text-xl font-bold mb-4 text-gray-800">题库管理</h1>
      <QuestionList role={profile?.role} />
    </div>
  )
}
