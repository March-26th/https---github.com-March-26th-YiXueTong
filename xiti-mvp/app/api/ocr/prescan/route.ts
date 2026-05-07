import { NextRequest } from 'next/server'
import { checkPermission } from '@/lib/auth/rbac'
import { prescanImages } from '@/services/ocr.service'
import { apiResponse } from '@/lib/api/response'
import { ErrorCode } from '@/lib/api/errors'

export async function POST(req: NextRequest) {
  try {
    const result = await checkPermission(req, 'grade:create')
    if (!result.authorized) return result.response

    const formData = await req.formData()
    const files: File[] = []
    for (const f of formData.getAll('images')) {
      if (f instanceof File) files.push(f)
    }
    if (files.length === 0) {
      return apiResponse.error('images 为必填项', 400, ErrorCode.VALIDATION_ERROR)
    }

    const images = await Promise.all(
      files.map(async (file) => ({
        buffer: Buffer.from(await file.arrayBuffer()),
        filename: file.name,
      })),
    )

    const fallbackPaperId = (formData.get('paperId') as string) || undefined

    const encoder = new TextEncoder()

    const stream = new ReadableStream({
      async start(controller) {
        let lastDebugLogs: string[] = []

        try {
          const res = await prescanImages(images, (info) => {
            controller.enqueue(encoder.encode(JSON.stringify({ info }) + '\n'))
          }, fallbackPaperId)
          lastDebugLogs = res.debugLogs
        } catch (err) {
          console.error('[PRESCAN] 异常:', err)
          lastDebugLogs.push(`异常: ${err instanceof Error ? err.message : '未知错误'}`)
        }

        controller.enqueue(encoder.encode(JSON.stringify({ done: true, debugLogs: lastDebugLogs }) + '\n'))
        controller.close()
      },
    })

    return new Response(stream, {
      headers: {
        'Content-Type': 'application/x-ndjson',
        'Cache-Control': 'no-cache',
        'Connection': 'keep-alive',
      },
    })
  } catch (err) {
    console.error('[PRESCAN] 异常:', err)
    return apiResponse.error(
      err instanceof Error ? err.message : '预扫描失败',
      500,
      ErrorCode.INTERNAL_ERROR,
    )
  }
}
