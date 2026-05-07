import Link from 'next/link'
import { logout, switchRole } from '@/app/actions/auth'
import { getActiveProfileWithCheck } from '@/lib/auth/profile'
import { ROLE_LABELS, ROLE_PRIORITY } from '@/lib/auth/roles'
import { Role } from '@prisma/client'
import { RoleSwitcher } from '@/components/RoleSwitcher'
import { SidebarClient } from '@/components/SidebarClient'

const MENUS_BY_ROLE: Record<Role, Array<{ href: string; label: string }>> = {
  TEACHER: [
    { href: '/dashboard', label: '控制台' },
    { href: '/dashboard/questions', label: '题库管理' },
    { href: '/dashboard/compose', label: '组卷' },
    { href: '/dashboard/papers', label: '试卷列表' },
    { href: '/dashboard/grade', label: '答题卡批改' },
    { href: '/dashboard/records', label: '成绩列表' },
    { href: '/dashboard/settings/omr-calibration', label: 'OMR 校准' },
  ],
  STUDENT: [
    { href: '/dashboard', label: '控制台' },
    { href: '/dashboard/my-grades', label: '我的成绩' },
    { href: '/dashboard/wrong-book', label: '错题本' },
  ],
  SCHOOL_ADMIN: [
    { href: '/dashboard', label: '控制台' },
    { href: '/dashboard/teachers', label: '教师管理' },
    { href: '/dashboard/students', label: '学生管理' },
    { href: '/dashboard/classes', label: '班级管理' },
    { href: '/dashboard/school-questions', label: '校本题库' },
    { href: '/dashboard/public-questions', label: '公共题库' },
    { href: '/dashboard/records', label: '成绩总览' },
  ],
  SUPER_ADMIN: [
    { href: '/dashboard', label: '控制台' },
    { href: '/dashboard/schools', label: '学校管理' },
    { href: '/dashboard/users', label: '用户管理' },
    { href: '/dashboard/public-questions', label: '题库管理' },
    { href: '/dashboard/system', label: '系统设置' },
  ],
}

export default async function DashboardLayout({
  children,
}: {
  children: React.ReactNode
}) {
  const result = await getActiveProfileWithCheck()

  if (!result) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-gray-50">
        <div className="text-center space-y-4">
          <p className="text-gray-600">未找到用户资料</p>
          <form action={logout}>
            <button type="submit" className="text-blue-600 hover:underline text-sm">
              返回登录
            </button>
          </form>
        </div>
      </div>
    )
  }

  const { profile, allProfiles } = result
  const menus = MENUS_BY_ROLE[profile.role] ?? MENUS_BY_ROLE.TEACHER
  const sortedProfiles = ROLE_PRIORITY
    .map((r) => allProfiles.find((p) => p.role === r))
    .filter(Boolean)

  return (
    <SidebarClient
      profileName={profile.name}
      profiles={sortedProfiles.filter((p): p is NonNullable<typeof p> => p !== undefined)}
      activeRole={profile.role}
      menus={menus}
      logoutAction={logout}
    >
      {children}
    </SidebarClient>
  )
}
