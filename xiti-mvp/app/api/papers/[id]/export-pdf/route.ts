import { NextRequest } from 'next/server'
import { checkPermission } from '@/lib/auth/rbac'
import { prisma } from '@/lib/prisma/client'
import { generateAnswerSheetPdf, generatePaperPdf } from '@/services/pdf.service'
import { apiResponse } from '@/lib/api/response'
import { ErrorCode } from '@/lib/api/errors'

export async function GET(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> },
) {
  try {
    const result = await checkPermission(req, 'paper:read')
    if (!result.authorized) return result.response
    const { profile } = result

    const { id: paperId } = await params
    const type = req.nextUrl.searchParams.get('type') ?? 'answer-sheet'

    const paper = await prisma.paper.findUnique({ where: { id: paperId } })
    if (!paper) return apiResponse.error('试卷不存在', 404, ErrorCode.NOT_FOUND)

    if (profile.role === 'TEACHER' && paper.creatorId !== profile.id) {
      return apiResponse.error('无权限执行此操作', 403, ErrorCode.FORBIDDEN)
    }

    if (profile.role === 'SCHOOL_ADMIN' && paper.schoolId !== profile.schoolId) {
      return apiResponse.error('无权限执行此操作', 403, ErrorCode.FORBIDDEN)
    }

    let pdfBuffer: Buffer

    if (type === 'answer-sheet') {
      const baseUrl = process.env.NEXT_PUBLIC_BASE_URL || `http://localhost:${process.env.PORT || 3000}`
      pdfBuffer = await generateAnswerSheetPdf(paperId, baseUrl)
    } else if (type === 'paper') {
      pdfBuffer = await generatePaperPdf(paperId, prisma as any)
    } else {
      return apiResponse.error('不支持的 type 参数，可选值: answer-sheet, paper', 400, ErrorCode.VALIDATION_ERROR)
    }

    const filename = type === 'answer-sheet'
      ? `答题卡_${paper.title}.pdf`
      : `试卷_${paper.title}.pdf`

    return new Response(new Uint8Array(pdfBuffer), {
      status: 200,
      headers: {
        'Content-Type': 'application/pdf',
        'Content-Disposition': `attachment; filename*=UTF-8''${encodeURIComponent(filename)}`,
        'Content-Length': pdfBuffer.length.toString(),
      },
    })
  } catch (err) {
    console.error('[Export PDF GET] 异常:', err)
    return apiResponse.error(
      err instanceof Error ? err.message : 'PDF 生成失败',
      500,
      ErrorCode.INTERNAL_ERROR,
    )
  }
}
