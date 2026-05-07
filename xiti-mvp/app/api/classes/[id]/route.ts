import { NextRequest } from 'next/server'
import { checkPermission } from '@/lib/auth/rbac'
import { z } from 'zod'
import { apiResponse } from '@/lib/api/response'
import { ErrorCode } from '@/lib/api/errors'
import * as classService from '@/services/class.service'

export async function GET(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> },
) {
  try {
    const result = await checkPermission(req, 'user:read')
    if (!result.authorized) return result.response
    const { profile } = result

    const { id } = await params
    const detail = await classService.getClassDetail(profile, Number(id))
    if (!detail) return apiResponse.error('班级不存在', 404, ErrorCode.NOT_FOUND)

    return apiResponse.success(detail)
  } catch (err) {
    console.error('[Class GET] 异常:', err)
    return apiResponse.error(
      err instanceof Error ? err.message : '服务器内部错误',
      500,
      ErrorCode.INTERNAL_ERROR,
    )
  }
}

const UpdateClassSchema = z.object({
  name: z.string().min(1).optional(),
  headTeacherId: z.string().nullable().optional(),
})

export async function PUT(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> },
) {
  try {
    const result = await checkPermission(req, 'user:update')
    if (!result.authorized) return result.response
    const { profile } = result

    const { id } = await params
    const body = await req.json()
    const parsed = UpdateClassSchema.safeParse(body)
    if (!parsed.success) {
      return apiResponse.error('参数校验失败', 400, ErrorCode.VALIDATION_ERROR, parsed.error.flatten())
    }

    const cls = await classService.updateClass(profile, Number(id), parsed.data)
    return apiResponse.success(cls)
  } catch (err) {
    console.error('[Class PUT] 异常:', err)
    if (err instanceof Error && (err.message.includes('不存在') || err.message.includes('无权限'))) {
      return apiResponse.error(err.message, err.message.includes('无权限') ? 403 : 404, ErrorCode.FORBIDDEN)
    }
    return apiResponse.error(
      err instanceof Error ? err.message : '服务器内部错误',
      500,
      ErrorCode.INTERNAL_ERROR,
    )
  }
}

export async function DELETE(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> },
) {
  try {
    const result = await checkPermission(req, 'user:delete')
    if (!result.authorized) return result.response
    const { profile } = result

    const { id } = await params
    await classService.deleteClass(profile, Number(id))
    return apiResponse.deleted()
  } catch (err) {
    console.error('[Class DELETE] 异常:', err)
    if (err instanceof Error && (err.message.includes('不存在') || err.message.includes('无权限'))) {
      return apiResponse.error(err.message, err.message.includes('无权限') ? 403 : 404, ErrorCode.FORBIDDEN)
    }
    return apiResponse.error(
      err instanceof Error ? err.message : '服务器内部错误',
      500,
      ErrorCode.INTERNAL_ERROR,
    )
  }
}

const TransferStudentSchema = z.object({
  action: z.literal('transfer'),
  studentId: z.string().min(1),
  targetClassName: z.string().min(1),
})

const EnrollmentStatusSchema = z.object({
  action: z.literal('updateStatus'),
  studentId: z.string().min(1),
  enrollmentStatus: z.enum(['STUDYING', 'SUSPENDED', 'WITHDRAWN']),
})

const RemoveStudentSchema = z.object({
  action: z.literal('removeFromClass'),
  studentId: z.string().min(1),
  deleteStudent: z.boolean().optional(),
})

const StudentActionSchema = z.discriminatedUnion('action', [
  TransferStudentSchema,
  EnrollmentStatusSchema,
  RemoveStudentSchema,
])

export async function PATCH(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> },
) {
  try {
    const result = await checkPermission(req, 'user:update')
    if (!result.authorized) return result.response
    const { profile } = result

    const { id } = await params
    const body = await req.json()

    const parsed = StudentActionSchema.safeParse(body)
    if (!parsed.success) {
      return apiResponse.error('参数校验失败', 400, ErrorCode.VALIDATION_ERROR, parsed.error.flatten())
    }

    const { action } = parsed.data

    if (action === 'transfer') {
      const updated = await classService.transferStudent(profile, parsed.data.studentId, parsed.data.targetClassName)
      return apiResponse.success(updated)
    }

    if (action === 'updateStatus') {
      const updated = await classService.updateStudentEnrollmentStatus(profile, parsed.data.studentId, parsed.data.enrollmentStatus)
      return apiResponse.success(updated)
    }

    if (action === 'removeFromClass') {
      if (parsed.data.deleteStudent) {
        const { deleteUser } = await import('@/services/user.service')
        await deleteUser(profile, parsed.data.studentId)
        return apiResponse.deleted()
      }
      const updated = await classService.removeStudentFromClass(profile, parsed.data.studentId)
      return apiResponse.success(updated)
    }

    return apiResponse.error('未知的 action', 400, ErrorCode.VALIDATION_ERROR)
  } catch (err) {
    console.error('[Class PATCH] 异常:', err)
    if (err instanceof Error && (err.message.includes('不存在') || err.message.includes('无权限'))) {
      return apiResponse.error(err.message, err.message.includes('无权限') ? 403 : 404, ErrorCode.FORBIDDEN)
    }
    return apiResponse.error(
      err instanceof Error ? err.message : '服务器内部错误',
      500,
      ErrorCode.INTERNAL_ERROR,
    )
  }
}

const AddTeacherSchema = z.object({
  action: z.literal('addTeacher'),
  teacherId: z.string().min(1),
  subject: z.string().min(1),
})

const RemoveTeacherSchema = z.object({
  action: z.literal('removeTeacher'),
  teacherClassId: z.number(),
})

export async function POST(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> },
) {
  try {
    const result = await checkPermission(req, 'user:update')
    if (!result.authorized) return result.response
    const { profile } = result

    const { id } = await params
    const body = await req.json()

    const parsed = z.discriminatedUnion('action', [
      AddTeacherSchema,
      RemoveTeacherSchema,
    ]).safeParse(body)

    if (!parsed.success) {
      return apiResponse.error('参数校验失败', 400, ErrorCode.VALIDATION_ERROR, parsed.error.flatten())
    }

    const { action } = parsed.data

    if (action === 'addTeacher') {
      const detail = await classService.getClassDetail(profile, Number(id))
      if (!detail) return apiResponse.error('班级不存在', 404, ErrorCode.NOT_FOUND)
      const created = await classService.addTeacherToClass(profile, detail.name, parsed.data.teacherId, parsed.data.subject)
      return apiResponse.created(created)
    }

    if (action === 'removeTeacher') {
      await classService.removeTeacherFromClass(parsed.data.teacherClassId)
      return apiResponse.deleted()
    }

    return apiResponse.error('未知的 action', 400, ErrorCode.VALIDATION_ERROR)
  } catch (err) {
    console.error('[Class POST] 异常:', err)
    if (err instanceof Error && err.message.includes('已在此班级任教')) {
      return apiResponse.error(err.message, 409, ErrorCode.CONFLICT)
    }
    return apiResponse.error(
      err instanceof Error ? err.message : '服务器内部错误',
      500,
      ErrorCode.INTERNAL_ERROR,
    )
  }
}
