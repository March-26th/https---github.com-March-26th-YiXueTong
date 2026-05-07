import { prisma } from '@/lib/prisma/client'
import { notFound } from 'next/navigation'
import QuestionForm from '@/components/questions/QuestionForm'
import { getActiveProfile } from '@/lib/auth/profile'

export default async function EditQuestionPage({
  params,
}: {
  params: Promise<{ id: string }>
}) {
  const { id } = await params
  const question = await prisma.question.findUnique({
    where: { id },
    include: { knowledgePoints: true },
  })
  if (!question) notFound()

  const profile = await getActiveProfile()

  const answer = question.answer as {
    parts: Array<{ order: number; answer: string; rubric?: string[]; acceptAnswers?: string[]; subContent?: string; subType?: string; score?: number }>
  }

  const isFillBlank = question.questionType === 'FILL_IN_BLANK'

  const initialValues = {
    content: question.content,
    questionType: question.questionType,
    subject: question.subject,
    difficulty: question.difficulty,
    source: question.source ?? undefined,
    knowledgePointIds: question.knowledgePoints.map((kp) => kp.knowledgePointId),
    answerChoice: question.questionType === 'SINGLE_CHOICE' ? answer.parts[0]?.answer : undefined,
    answerText: !isFillBlank && question.questionType !== 'SINGLE_CHOICE' && question.questionType !== 'COMPREHENSION' ? answer.parts[0]?.answer : undefined,
    rubric: !isFillBlank && question.questionType !== 'SINGLE_CHOICE' && question.questionType !== 'COMPREHENSION' ? answer.parts[0]?.rubric?.join('\n') : undefined,
    answer: isFillBlank || question.questionType === 'COMPREHENSION' ? answer : undefined,
  }

  return (
    <div className="p-6">
      <h1 className="text-xl font-bold mb-6 text-gray-800">编辑题目</h1>
      <QuestionForm questionId={id} initialValues={initialValues} role={profile?.role} />
    </div>
  )
}
