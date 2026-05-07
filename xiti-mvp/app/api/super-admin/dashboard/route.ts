import { NextRequest } from 'next/server'
import { checkPermission } from '@/lib/auth/rbac'
import { prisma } from '@/lib/prisma/client'
import { apiResponse } from '@/lib/api/response'
import { ErrorCode } from '@/lib/api/errors'
import fs from 'fs'
import path from 'path'

function formatBytes(bytes: number): string {
  if (bytes === 0) return '0 B'
  const k = 1024
  const sizes = ['B', 'KB', 'MB', 'GB', 'TB']
  const i = Math.floor(Math.log(bytes) / Math.log(k))
  return parseFloat((bytes / Math.pow(k, i)).toFixed(2)) + ' ' + sizes[i]
}

async function getDatabaseSize(): Promise<string> {
  try {
    const result = await prisma.$queryRaw<Array<{ pg_database_size: bigint }>>`
      SELECT pg_database_size(current_database()) as pg_database_size
    `
    const sizeBytes = Number(result[0]?.pg_database_size ?? 0)
    return formatBytes(sizeBytes)
  } catch {
    return 'N/A'
  }
}

async function getTableSizes(): Promise<Array<{ table: string; size: string; rows: number }>> {
  try {
    const result = await prisma.$queryRaw<Array<{ relname: string; size_bytes: bigint; n_live_tup: bigint }>>`
      SELECT
        c.relname AS relname,
        pg_total_relation_size(c.oid) AS size_bytes,
        COALESCE(s.n_live_tup, 0) AS n_live_tup
      FROM pg_class c
      LEFT JOIN pg_stat_user_tables s ON s.relname = c.relname
      WHERE c.relkind = 'r'
        AND c.relnamespace = (SELECT oid FROM pg_namespace WHERE nspname = 'public')
      ORDER BY pg_total_relation_size(c.oid) DESC
      LIMIT 10
    `
    return result.map((r) => ({
      table: r.relname,
      size: formatBytes(Number(r.size_bytes)),
      rows: Number(r.n_live_tup),
    }))
  } catch {
    return []
  }
}

function getUploadStorageUsage(): string {
  try {
    const uploadDir = path.join(process.cwd(), 'public', 'uploads')
    if (!fs.existsSync(uploadDir)) return '0 B'
    let totalSize = 0
    const walkDir = (dir: string) => {
      const files = fs.readdirSync(dir)
      for (const file of files) {
        const filePath = path.join(dir, file)
        const stats = fs.statSync(filePath)
        if (stats.isDirectory()) {
          walkDir(filePath)
        } else {
          totalSize += stats.size
        }
      }
    }
    walkDir(uploadDir)
    return formatBytes(totalSize)
  } catch {
    return 'N/A'
  }
}

function getRecentErrors(): Array<{ time: string; message: string }> {
  try {
    const logPath = path.join(process.cwd(), 'logs', 'error.log')
    if (!fs.existsSync(logPath)) return []

    const content = fs.readFileSync(logPath, 'utf-8')
    const lines = content.trim().split('\n').filter(Boolean)
    const recentLines = lines.slice(-10)

    return recentLines.map((line) => {
      try {
        const parsed = JSON.parse(line)
        return {
          time: parsed.timestamp || parsed.time || new Date().toISOString(),
          message: parsed.message || parsed.msg || line.substring(0, 200),
        }
      } catch {
        const match = line.match(/^(\d{4}-\d{2}-\d{2}[T ]\d{2}:\d{2}:\d{2})\s*(.*)/)
        if (match) {
          return { time: match[1], message: match[2].substring(0, 200) }
        }
        return { time: new Date().toISOString(), message: line.substring(0, 200) }
      }
    }).reverse()
  } catch {
    return []
  }
}

export async function GET(req: NextRequest) {
  try {
    const result = await checkPermission(req, 'school:read')
    if (!result.authorized) return result.response

    const schools = await prisma.school.findMany({
      orderBy: { id: 'asc' },
    })

    const schoolOverview = await Promise.all(
      schools.map(async (school) => {
        const [userCount, teacherCount, studentCount, questionCount, recordCount] = await Promise.all([
          prisma.userProfile.count({ where: { schoolId: school.id } }),
          prisma.userProfile.count({ where: { schoolId: school.id, role: 'TEACHER' } }),
          prisma.userProfile.count({ where: { schoolId: school.id, role: 'STUDENT' } }),
          prisma.question.count({ where: { schoolId: school.id } }),
          prisma.answerRecord.count({ where: { schoolId: school.id } }),
        ])

        return {
          id: school.id,
          name: school.name,
          address: school.address,
          userCount,
          teacherCount,
          studentCount,
          questionCount,
          recordCount,
        }
      }),
    )

    const [totalUsers, totalQuestions, totalRecords, publicQuestionCount, pendingReviewCount] = await Promise.all([
      prisma.userProfile.count(),
      prisma.question.count(),
      prisma.answerRecord.count(),
      prisma.questionBank.count({ where: { scopeType: 'PUBLIC' } }),
      prisma.question.count({ where: { status: 'PENDING_REVIEW' } }),
    ])

    const [databaseSize, tableSizes] = await Promise.all([
      getDatabaseSize(),
      getTableSizes(),
    ])

    const storageUsage = getUploadStorageUsage()
    const recentErrors = getRecentErrors()

    let status = 'healthy'
    try {
      await prisma.$queryRaw`SELECT 1`
    } catch {
      status = 'unhealthy'
    }

    return apiResponse.success({
      schoolOverview,
      globalStats: {
        schoolCount: schools.length,
        totalUsers,
        totalQuestions,
        totalRecords,
        publicQuestionCount,
        pendingReviewCount,
      },
      systemHealth: {
        status,
        recentErrors,
        databaseSize,
        storageUsage,
        tableSizes,
      },
    })
  } catch (err) {
    console.error('[SuperAdmin Dashboard GET] 异常:', err)
    return apiResponse.error(
      err instanceof Error ? err.message : '服务器内部错误',
      500,
      ErrorCode.INTERNAL_ERROR,
    )
  }
}
