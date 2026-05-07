import { NextRequest } from 'next/server'
import { checkPermission } from '@/lib/auth/rbac'
import { prisma } from '@/lib/prisma/client'
import { apiResponse } from '@/lib/api/response'
import { ErrorCode } from '@/lib/api/errors'

export async function GET(req: NextRequest) {
  try {
    const result = await checkPermission(req, 'knowledge_point:read')
    if (!result.authorized) return result.response

    const { searchParams } = new URL(req.url)
    const subject = searchParams.get('subject') || 'MATHEMATICS'

    const points = await prisma.knowledgePoint.findMany({
      where: { subject: subject as never },
      orderBy: [{ level: 'asc' }, { id: 'asc' }],
    })

    type KpNode = typeof points[0] & { children: KpNode[] }
    const map = new Map<number, KpNode>()
    const roots: KpNode[] = []

    points.forEach((p) => map.set(p.id, { ...p, children: [] }))
    points.forEach((p) => {
      const node = map.get(p.id)!
      if (p.parentId == null) {
        roots.push(node)
      } else {
        map.get(p.parentId)?.children.push(node)
      }
    })

    return apiResponse.success(roots)
  } catch (err) {
    console.error('[KnowledgePoints GET] 异常:', err)
    return apiResponse.error(
      err instanceof Error ? err.message : '服务器内部错误',
      500,
      ErrorCode.INTERNAL_ERROR,
    )
  }
}
