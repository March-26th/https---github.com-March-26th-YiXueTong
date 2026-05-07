import { NextRequest } from 'next/server'
import { checkPermission } from '@/lib/auth/rbac'
import { apiResponse } from '@/lib/api/response'
import { ErrorCode } from '@/lib/api/errors'
import * as recordService from '@/services/answer-record.service'

export async function GET(req: NextRequest) {
  try {
    const result = await checkPermission(req, 'record:read')
    if (!result.authorized) return result.response
    const { profile } = result

    const { searchParams } = req.nextUrl
    const filters = {
      studentName: searchParams.get('studentName') ?? undefined,
      paperTitle: searchParams.get('paperTitle') ?? undefined,
      scoreStatus: searchParams.get('scoreStatus') ?? undefined,
      dateFrom: searchParams.get('dateFrom') ?? undefined,
      dateTo: searchParams.get('dateTo') ?? undefined,
      className: searchParams.get('className') ?? undefined,
      subject: searchParams.get('subject') ?? undefined,
    }

    const { records } = await recordService.listRecords(profile, 1, 10000, filters)

    const header = '学生姓名,学号,试卷,得分,满分,成绩状态,批改时间'
    const rows = records.map((r) => {
      const status = r.scoreStatus === 'PENDING_REVIEW' ? '待复核' : '已定稿'
      const time = r.gradedAt ? new Date(r.gradedAt).toLocaleString('zh-CN') : ''
      return `"${r.studentName}","${r.studentNumber ?? ''}","${r.paper.title}",${r.totalScore},${r.fullScore},${status},"${time}"`
    })

    const csv = '\uFEFF' + [header, ...rows].join('\n')

    return new Response(csv, {
      status: 200,
      headers: {
        'Content-Type': 'text/csv; charset=utf-8',
        'Content-Disposition': `attachment; filename*=UTF-8''${encodeURIComponent('成绩导出.csv')}`,
      },
    })
  } catch (err) {
    console.error('[Records Export GET] 异常:', err)
    return apiResponse.error(
      err instanceof Error ? err.message : '服务器内部错误',
      500,
      ErrorCode.INTERNAL_ERROR,
    )
  }
}
