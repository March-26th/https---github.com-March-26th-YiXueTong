import { getActiveProfileWithCheck } from '@/lib/auth/profile'
import { ROLE_LABELS } from '@/lib/auth/roles'
import { prisma } from '@/lib/prisma/client'
import Link from 'next/link'
import StudentDashboardClient from '@/components/StudentDashboardClient'
import SchoolAdminDashboardClient from '@/components/SchoolAdminDashboardClient'
import SuperAdminDashboardClient from '@/components/SuperAdminDashboardClient'

export default async function DashboardPage() {
  const result = await getActiveProfileWithCheck()
  if (!result) return null

  const { profile } = result

  return (
    <div className="p-8">
      <div className="mb-6">
        <h1 className="text-xl font-bold text-gray-800">
          {ROLE_LABELS[profile.role]}控制台
        </h1>
        <p className="text-sm text-gray-500 mt-1">欢迎，{profile.name}</p>
      </div>

      <DashboardContent profile={profile} />
    </div>
  )
}

async function DashboardContent({ profile }: { profile: NonNullable<Awaited<ReturnType<typeof getActiveProfileWithCheck>>>['profile'] }) {
  switch (profile.role) {
    case 'TEACHER':
      return <TeacherDashboard profileId={profile.id} schoolId={profile.schoolId} />
    case 'STUDENT':
      return <StudentDashboard profileId={profile.id} />
    case 'SCHOOL_ADMIN':
      return <SchoolAdminDashboard schoolId={profile.schoolId} />
    case 'SUPER_ADMIN':
      return <SuperAdminDashboard />
    default:
      return null
  }
}

async function TeacherDashboard({ profileId, schoolId }: { profileId: string; schoolId: number }) {
  const [questionCount, paperCount, pendingReviewCount] = await Promise.all([
    prisma.question.count({ where: { creatorId: profileId } }),
    prisma.paper.count({ where: { creatorId: profileId } }),
    prisma.answerRecord.count({
      where: { schoolId, paper: { creatorId: profileId }, scoreStatus: 'PENDING_REVIEW' },
    }),
  ])

  return (
    <div className="space-y-6">
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
        <StatCard label="我的题目" value={questionCount} />
        <StatCard label="我的试卷" value={paperCount} />
        <StatCard label="待复核" value={pendingReviewCount} highlight={pendingReviewCount > 0} />
      </div>
      <div className="flex flex-wrap gap-3">
        <Link href="/dashboard/questions/new" className="bg-blue-600 text-white px-4 py-2 rounded-lg text-sm hover:bg-blue-700">
          新建题目
        </Link>
        <Link href="/dashboard/compose" className="bg-white border border-gray-300 text-gray-700 px-4 py-2 rounded-lg text-sm hover:bg-gray-50">
          快速组卷
        </Link>
        <Link href="/dashboard/grade" className="bg-white border border-gray-300 text-gray-700 px-4 py-2 rounded-lg text-sm hover:bg-gray-50">
          开始批改
        </Link>
      </div>
    </div>
  )
}

async function StudentDashboard({ profileId }: { profileId: string }) {
  return <StudentDashboardClient profileId={profileId} />
}

async function SchoolAdminDashboard({ schoolId }: { schoolId: number }) {
  const [teacherCount, studentCount, questionCount, pendingReviewCount] = await Promise.all([
    prisma.userProfile.count({ where: { schoolId, role: 'TEACHER' } }),
    prisma.userProfile.count({ where: { schoolId, role: 'STUDENT' } }),
    prisma.question.count({ where: { schoolId } }),
    prisma.question.count({ where: { schoolId, status: 'PENDING_REVIEW' } }),
  ])

  return (
    <SchoolAdminDashboardClient
      teacherCount={teacherCount}
      studentCount={studentCount}
      questionCount={questionCount}
      pendingReviewCount={pendingReviewCount}
    />
  )
}

async function SuperAdminDashboard() {
  const [schoolCount, userCount, questionCount] = await Promise.all([
    prisma.school.count(),
    prisma.userProfile.count(),
    prisma.question.count(),
  ])

  return (
    <SuperAdminDashboardClient
      schoolCount={schoolCount}
      userCount={userCount}
      questionCount={questionCount}
    />
  )
}

function StatCard({ label, value, highlight }: { label: string; value: string | number; highlight?: boolean }) {
  return (
    <div className="bg-white rounded-xl shadow p-5">
      <p className="text-sm text-gray-500 mb-1">{label}</p>
      <p className={`text-2xl font-bold ${highlight ? 'text-yellow-600' : 'text-gray-800'}`}>{value}</p>
    </div>
  )
}
