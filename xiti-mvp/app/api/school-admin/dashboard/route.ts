import { NextRequest } from 'next/server'
import { checkPermission } from '@/lib/auth/rbac'
import { apiResponse } from '@/lib/api/response'
import { ErrorCode } from '@/lib/api/errors'
import { prisma } from '@/lib/prisma/client'

export async function GET(req: NextRequest) {
  try {
    const result = await checkPermission(req, 'user:read')
    if (!result.authorized) return result.response
    const { profile } = result

    if (profile.role !== 'SCHOOL_ADMIN') {
      return apiResponse.error('无权限执行此操作', 403, ErrorCode.FORBIDDEN)
    }

    const schoolId = profile.schoolId

    const [
      teacherCount,
      studentCount,
      questionCount,
      pendingReviewCount,
      recentPendingQuestions,
      classGradeOverview,
    ] = await Promise.all([
      prisma.userProfile.count({ where: { schoolId, role: 'TEACHER' } }),
      prisma.userProfile.count({ where: { schoolId, role: 'STUDENT' } }),
      prisma.question.count({ where: { schoolId } }),
      prisma.question.count({ where: { schoolId, status: 'PENDING_REVIEW' } }),
      prisma.question.findMany({
        where: { schoolId, status: 'PENDING_REVIEW' },
        select: {
          id: true,
          content: true,
          questionType: true,
          createdAt: true,
          creator: { select: { name: true } },
        },
        orderBy: { createdAt: 'desc' },
        take: 5,
      }),
      getClassGradeOverview(schoolId),
    ])

    return apiResponse.success({
      teacherCount,
      studentCount,
      questionCount,
      pendingReviewCount,
      recentPendingQuestions,
      classGradeOverview,
    })
  } catch (err) {
    console.error('[SchoolAdmin Dashboard GET] 异常:', err)
    return apiResponse.error(
      err instanceof Error ? err.message : '服务器内部错误',
      500,
      ErrorCode.INTERNAL_ERROR,
    )
  }
}

async function getClassGradeOverview(schoolId: number) {
  const students = await prisma.userProfile.findMany({
    where: { schoolId, role: 'STUDENT', className: { not: null } },
    select: { id: true, className: true },
  })

  const classMap = new Map<string, string[]>()
  for (const s of students) {
    if (!s.className) continue
    const ids = classMap.get(s.className) ?? []
    ids.push(s.id)
    classMap.set(s.className, ids)
  }

  const overview = []
  for (const [className, studentIds] of classMap) {
    const records = await prisma.answerRecord.findMany({
      where: { studentId: { in: studentIds }, scoreStatus: 'FINAL' },
      select: { totalScore: true, fullScore: true },
    })

    if (records.length === 0) continue

    const avgScore = records.reduce((sum, r) => sum + r.totalScore, 0) / records.length
    const avgFullScore = records.reduce((sum, r) => sum + r.fullScore, 0) / records.length
    const avgRate = avgFullScore > 0 ? Math.round((avgScore / avgFullScore) * 100) : 0

    overview.push({
      className,
      studentCount: studentIds.length,
      recordCount: records.length,
      avgScore: Math.round(avgScore * 10) / 10,
      avgRate,
    })
  }

  return overview.sort((a, b) => b.avgRate - a.avgRate)
}
