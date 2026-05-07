import { Role } from '@prisma/client'

export type Resource =
  | 'question'
  | 'paper'
  | 'grade'
  | 'record'
  | 'user'
  | 'school'
  | 'app_config'
  | 'knowledge_point'
  | 'omr_config'
  | 'task'

export type Action = 'create' | 'read' | 'update' | 'delete' | 'approve'

export type Permission = `${Resource}:${Action}`

const ROLE_PERMISSIONS: Record<Role, Permission[]> = {
  TEACHER: [
    'question:create',
    'question:read',
    'question:update',
    'question:delete',
    'paper:create',
    'paper:read',
    'paper:update',
    'paper:delete',
    'grade:create',
    'record:read',
    'record:update',
    'record:delete',
    'app_config:read',
    'knowledge_point:read',
    'omr_config:read',
    'omr_config:update',
    'task:read',
  ],
  STUDENT: [
    'record:read',
    'question:read',
  ],
  SCHOOL_ADMIN: [
    'question:read',
    'question:update',
    'question:approve',
    'question:delete',
    'paper:read',
    'record:read',
    'record:update',
    'user:create',
    'user:read',
    'user:update',
    'user:delete',
    'app_config:read',
    'knowledge_point:read',
    'omr_config:read',
    'omr_config:update',
    'task:read',
  ],
  SUPER_ADMIN: [
    'question:create',
    'question:read',
    'question:update',
    'question:delete',
    'question:approve',
    'paper:create',
    'paper:read',
    'paper:update',
    'paper:delete',
    'grade:create',
    'record:read',
    'record:update',
    'record:delete',
    'user:create',
    'user:read',
    'user:update',
    'user:delete',
    'school:create',
    'school:read',
    'school:update',
    'school:delete',
    'app_config:read',
    'app_config:update',
    'app_config:delete',
    'knowledge_point:read',
    'omr_config:read',
    'omr_config:update',
    'task:read',
  ],
}

export function hasPermission(role: Role, permission: Permission): boolean {
  return ROLE_PERMISSIONS[role]?.includes(permission) ?? false
}

export function hasAnyPermission(role: Role, permissions: Permission[]): boolean {
  return permissions.some((p) => hasPermission(role, p))
}

export function hasAllPermissions(role: Role, permissions: Permission[]): boolean {
  return permissions.every((p) => hasPermission(role, p))
}

export function getRolePermissions(role: Role): Permission[] {
  return ROLE_PERMISSIONS[role] ?? []
}

export const RESOURCE_LABELS: Record<Resource, string> = {
  question: '题目',
  paper: '试卷',
  grade: '批改',
  record: '成绩记录',
  user: '用户',
  school: '学校',
  app_config: '系统配置',
  knowledge_point: '知识点',
  omr_config: 'OMR配置',
  task: '异步任务',
}

export const ACTION_LABELS: Record<Action, string> = {
  create: '创建',
  read: '查看',
  update: '编辑',
  delete: '删除',
  approve: '审核',
}
