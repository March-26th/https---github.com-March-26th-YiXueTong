import { NextRequest } from 'next/server'
import { checkPermission } from '@/lib/auth/rbac'
import { apiResponse } from '@/lib/api/response'
import { prisma } from '@/lib/prisma/client'

export async function GET(req: NextRequest) {
  try {
    const result = await checkPermission(req, 'question:read')
    if (!result.authorized) return result.response

    const { searchParams } = req.nextUrl
    const subject = searchParams.get('subject')

    const where = subject ? { subject: subject as 'MATHEMATICS' | 'BIOLOGY' | 'CHINESE' } : {}
    const mappings = await prisma.subjectQuestionType.findMany({
      where,
      orderBy: [{ subject: 'asc' }, { questionType: 'asc' }],
    })

    const grouped: Record<string, string[]> = {}
    for (const m of mappings) {
      const key = m.subject as string
      if (!grouped[key]) grouped[key] = []
      grouped[key].push(m.questionType as string)
    }

    return apiResponse.success(grouped)
  } catch (err) {
    console.error('[SubjectQuestionTypes GET] 异常:', err)
    return apiResponse.error('服务器内部错误', 500)
  }
}
