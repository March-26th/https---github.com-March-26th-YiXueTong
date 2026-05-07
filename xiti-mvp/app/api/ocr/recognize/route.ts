import { NextRequest } from 'next/server'
import { checkPermission } from '@/lib/auth/rbac'
import { recognizeBatchUpload } from '@/services/ocr.service'
import { uploadFile, getPublicUrl, deleteFile } from '@/services/upload.service'
import { apiResponse } from '@/lib/api/response'
import { ErrorCode } from '@/lib/api/errors'

export async function POST(req: NextRequest) {
  try {
    const result = await checkPermission(req, 'grade:create')
    if (!result.authorized) return result.response
    const { profile } = result

    const formData = await req.formData()
    const paperId = formData.get('paperId') as string | null
    const questionIdsRaw = formData.get('questionIds') as string | null
    const questionIds = questionIdsRaw ? questionIdsRaw.split(',').filter(Boolean) : undefined

    const files: File[] = []
    for (const f of formData.getAll('images')) {
      if (f instanceof File) files.push(f)
    }
    const single = formData.get('image')
    if (single instanceof File) files.push(single)

    if (files.length === 0) {
      return apiResponse.error('images 为必填项', 400, ErrorCode.VALIDATION_ERROR)
    }

    const tempPrefix = `temp/${Date.now()}`
    const uploaded: Array<{ buffer: Buffer; url: string; filename: string }> = []
    const uploadedPaths: string[] = []
    for (let i = 0; i < files.length; i++) {
      const file = files[i]
      const buffer = Buffer.from(await file.arrayBuffer())
      const ext = file.name.includes('.') ? '.' + file.name.split('.').pop() : ''
      const storageName = `${tempPrefix}-${i}${ext}`

      try {
        await uploadFile(storageName, buffer, { contentType: file.type, upsert: true })
      } catch (uploadErr) {
        await deleteFile(uploadedPaths)
        return apiResponse.error(
          `图片上传失败: ${uploadErr instanceof Error ? uploadErr.message : '未知错误'}`,
          500,
          ErrorCode.INTERNAL_ERROR,
        )
      }

      uploadedPaths.push(storageName)
      const publicUrl = getPublicUrl(storageName)
      uploaded.push({ buffer, url: publicUrl, filename: file.name })
    }

    try {
      const res = await recognizeBatchUpload(uploaded, profile.schoolId, paperId ?? undefined, questionIds)

      console.log('[OCR] 识别完成，调试日志:', JSON.stringify(res.debugLogs, null, 2))

      return apiResponse.success(res)
    } catch (e) {
      console.error('[OCR] 识别异常:', e)
      return apiResponse.error(
        e instanceof Error ? e.message : 'OCR 识别失败',
        400,
        ErrorCode.BAD_REQUEST,
      )
    } finally {
      await deleteFile(uploadedPaths)
    }
  } catch (err) {
    console.error('[OCR Recognize POST] 异常:', err)
    return apiResponse.error(
      err instanceof Error ? err.message : '服务器内部错误',
      500,
      ErrorCode.INTERNAL_ERROR,
    )
  }
}
