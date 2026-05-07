import { NextRequest, NextResponse } from 'next/server'
import { getActiveProfile, requireRole } from '@/lib/auth/profile'
import { hasPermission, type Permission } from '@/lib/auth/permissions'
import { apiResponse } from '@/lib/api/response'
import { ErrorCode } from '@/lib/api/errors'

type ActiveProfile = NonNullable<Awaited<ReturnType<typeof getActiveProfile>>>

export type PermissionCheckResult =
  | { authorized: true; profile: ActiveProfile }
  | { authorized: false; response: NextResponse }

export type RoleCheckResult =
  | { authorized: true; profile: ActiveProfile }
  | { authorized: false; response: NextResponse }

export async function checkPermission(
  req: NextRequest,
  permission: Permission,
): Promise<PermissionCheckResult> {
  const profile = await getActiveProfile()
  if (!profile) {
    return { authorized: false, response: apiResponse.error('未授权，请先登录', 401, ErrorCode.UNAUTHORIZED) }
  }

  if (!hasPermission(profile.role, permission)) {
    return { authorized: false, response: apiResponse.error('无权限执行此操作', 403, ErrorCode.FORBIDDEN) }
  }

  return { authorized: true, profile }
}

export async function checkRole(
  req: NextRequest,
  ...roles: Parameters<typeof requireRole>[1][]
): Promise<RoleCheckResult> {
  const profile = await getActiveProfile()
  if (!profile) {
    return { authorized: false, response: apiResponse.error('未授权，请先登录', 401, ErrorCode.UNAUTHORIZED) }
  }

  if (!requireRole(profile, ...roles)) {
    return { authorized: false, response: apiResponse.error('无权限执行此操作', 403, ErrorCode.FORBIDDEN) }
  }

  return { authorized: true, profile }
}
