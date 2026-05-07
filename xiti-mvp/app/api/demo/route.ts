import { NextRequest } from 'next/server'
import { getActiveProfile } from '@/lib/auth/profile'
import { prisma } from '@/lib/prisma/client'
import { apiResponse } from '@/lib/api/response'
import { ErrorCode } from '@/lib/api/errors'

export async function GET(req: NextRequest) {
  try {
    const demoMode = process.env.NEXT_PUBLIC_DEMO_REPLAY_MODE === 'true'
    if (!demoMode) {
      return apiResponse.error('演示回放模式未启用', 403, ErrorCode.FORBIDDEN)
    }

    const profile = await getActiveProfile()
    if (!profile) return apiResponse.error('未授权，请先登录', 401, ErrorCode.UNAUTHORIZED)

    const { searchParams } = req.nextUrl
    const type = searchParams.get('type') ?? 'records'

    if (type === 'records') {
      const studentId = searchParams.get('studentId') ?? undefined
      const schoolId = Number(searchParams.get('schoolId') ?? '1')
      const where = studentId ? { studentId } : { schoolId }

      const records = await prisma.answerRecord.findMany({
        where,
        include: {
          paper: { select: { title: true, subject: true, totalScore: true } },
          answerDetails: {
            orderBy: { id: 'asc' },
          },
        },
        orderBy: { createdAt: 'desc' },
      })

      return apiResponse.success(records)
    }

    if (type === 'students') {
      const schoolId = Number(searchParams.get('schoolId') ?? '1')
      const students = await prisma.userProfile.findMany({
        where: { role: 'STUDENT', schoolId },
        select: { id: true, name: true, studentNumber: true, className: true },
        orderBy: { studentNumber: 'asc' },
      })

      return apiResponse.success(students)
    }

    if (type === 'wrong-book') {
      const studentId = searchParams.get('studentId')
      if (!studentId) {
        return apiResponse.error('studentId 为必填项', 400, ErrorCode.VALIDATION_ERROR)
      }

      const records = await prisma.answerRecord.findMany({
        where: { studentId },
        include: {
          paper: { select: { title: true, subject: true } },
          answerDetails: {
            where: { OR: [{ isCorrect: false }, { isCorrect: null }] },
          },
        },
        orderBy: { createdAt: 'desc' },
      })

      const wrongItems = []
      for (const record of records) {
        for (const detail of record.answerDetails) {
          const question = await prisma.question.findUnique({
            where: { id: detail.questionId },
            include: {
              knowledgePoints: { include: { knowledgePoint: true } },
            },
          })
          wrongItems.push({
            ...detail,
            answerRecord: { paper: record.paper },
            question,
          })
        }
      }

      return apiResponse.success(wrongItems)
    }

    return apiResponse.error('不支持的 type 参数', 400, ErrorCode.VALIDATION_ERROR)
  } catch (err) {
    console.error('[Demo GET] 异常:', err)
    return apiResponse.error(
      err instanceof Error ? err.message : '服务器内部错误',
      500,
      ErrorCode.INTERNAL_ERROR,
    )
  }
}
