import { NextRequest } from 'next/server'
import { checkPermission } from '@/lib/auth/rbac'
import { z } from 'zod'
import { apiResponse } from '@/lib/api/response'
import { ErrorCode } from '@/lib/api/errors'
import * as questionBankService from '@/services/question-bank.service'

const AddToSchoolSchema = z.object({
  questionId: z.string(),
  schoolId: z.number(),
})

const AddToPublicSchema = z.object({
  questionId: z.string(),
})

const RemoveFromSchoolSchema = z.object({
  questionId: z.string(),
  schoolId: z.number(),
})

const RemoveFromPublicSchema = z.object({
  questionId: z.string(),
})

export async function POST(req: NextRequest) {
  try {
    const result = await checkPermission(req, 'question:update')
    if (!result.authorized) return result.response
    const { profile } = result

    const body = await req.json()
    const action = body.action as string

    if (action === 'add-to-school') {
      const parsed = AddToSchoolSchema.safeParse(body)
      if (!parsed.success) {
        return apiResponse.error('参数校验失败', 400, ErrorCode.VALIDATION_ERROR, parsed.error.flatten())
      }
      const bank = await questionBankService.addToSchoolBank(profile, parsed.data.questionId, parsed.data.schoolId)
      return apiResponse.created(bank)
    }

    if (action === 'add-to-public') {
      const parsed = AddToPublicSchema.safeParse(body)
      if (!parsed.success) {
        return apiResponse.error('参数校验失败', 400, ErrorCode.VALIDATION_ERROR, parsed.error.flatten())
      }
      const bank = await questionBankService.addToPublicBank(profile, parsed.data.questionId)
      return apiResponse.created(bank)
    }

    return apiResponse.error('未知的 action 参数', 400, ErrorCode.VALIDATION_ERROR)
  } catch (err) {
    console.error('[QuestionBank POST] 异常:', err)
    if (err instanceof Error && (err.message.includes('无权限') || err.message.includes('已在校本') || err.message.includes('已在公共'))) {
      return apiResponse.error(err.message, 403, ErrorCode.FORBIDDEN)
    }
    return apiResponse.error(
      err instanceof Error ? err.message : '服务器内部错误',
      500,
      ErrorCode.INTERNAL_ERROR,
    )
  }
}

export async function DELETE(req: NextRequest) {
  try {
    const result = await checkPermission(req, 'question:update')
    if (!result.authorized) return result.response
    const { profile } = result

    const body = await req.json()
    const action = body.action as string

    if (action === 'remove-from-school') {
      const parsed = RemoveFromSchoolSchema.safeParse(body)
      if (!parsed.success) {
        return apiResponse.error('参数校验失败', 400, ErrorCode.VALIDATION_ERROR, parsed.error.flatten())
      }
      await questionBankService.removeFromSchoolBank(profile, parsed.data.questionId, parsed.data.schoolId)
      return apiResponse.deleted()
    }

    if (action === 'remove-from-public') {
      const parsed = RemoveFromPublicSchema.safeParse(body)
      if (!parsed.success) {
        return apiResponse.error('参数校验失败', 400, ErrorCode.VALIDATION_ERROR, parsed.error.flatten())
      }
      await questionBankService.removeFromPublicBank(profile, parsed.data.questionId)
      return apiResponse.deleted()
    }

    return apiResponse.error('未知的 action 参数', 400, ErrorCode.VALIDATION_ERROR)
  } catch (err) {
    console.error('[QuestionBank DELETE] 异常:', err)
    if (err instanceof Error && err.message.includes('无权限')) {
      return apiResponse.error(err.message, 403, ErrorCode.FORBIDDEN)
    }
    return apiResponse.error(
      err instanceof Error ? err.message : '服务器内部错误',
      500,
      ErrorCode.INTERNAL_ERROR,
    )
  }
}
