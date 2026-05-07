import QuestionForm from '@/components/questions/QuestionForm'
import { getActiveProfile } from '@/lib/auth/profile'

export default async function NewQuestionPage() {
  const profile = await getActiveProfile()

  return (
    <div className="p-6">
      <h1 className="text-xl font-bold mb-6 text-gray-800">新建题目</h1>
      <QuestionForm role={profile?.role} />
    </div>
  )
}
