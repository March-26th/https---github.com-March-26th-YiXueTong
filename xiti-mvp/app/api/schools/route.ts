import { NextRequest } from 'next/server'
import { checkPermission } from '@/lib/auth/rbac'
import { apiResponse } from '@/lib/api/response'
import { ErrorCode } from '@/lib/api/errors'
import * as schoolService from '@/services/school.service'

export async function GET(req: NextRequest) {
  try {
    const result = await checkPermission(req, 'school:read')
    if (!result.authorized) return result.response

    const { searchParams } = req.nextUrl
    const page = Number(searchParams.get('page') ?? '1')
    const pageSize = Number(searchParams.get('pageSize') ?? '20')
    const name = searchParams.get('name') ?? undefined

    const { schools, total } = await schoolService.listSchools({ name, page, pageSize })

    return apiResponse.success(schools, { page, pageSize, total })
  } catch (err) {
    console.error('[Schools GET] 异常:', err)
    return apiResponse.error(
      err instanceof Error ? err.message : '服务器内部错误',
      500,
      ErrorCode.INTERNAL_ERROR,
    )
  }
}

export async function POST(req: NextRequest) {
  try {
    const result = await checkPermission(req, 'school:create')
    if (!result.authorized) return result.response

    const body = await req.json()
    const { name, address } = body

    if (!name) {
      return apiResponse.error('学校名称不能为空', 400, ErrorCode.VALIDATION_ERROR)
    }

    const school = await schoolService.createSchool({ name, address })
    return apiResponse.created(school)
  } catch (err) {
    console.error('[Schools POST] 异常:', err)
    return apiResponse.error(
      err instanceof Error ? err.message : '服务器内部错误',
      500,
      ErrorCode.INTERNAL_ERROR,
    )
  }
}
