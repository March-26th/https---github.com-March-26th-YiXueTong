import { prisma } from '@/lib/prisma/client'
import { Prisma } from '@prisma/client'

export async function listConfigs(filters: {
  key?: string
  page: number
  pageSize: number
}) {
  const where: Record<string, unknown> = {}
  if (filters.key) {
    where.key = { contains: filters.key, mode: 'insensitive' }
  }

  const [total, configs] = await Promise.all([
    prisma.appConfig.count({ where }),
    prisma.appConfig.findMany({
      where,
      orderBy: { key: 'asc' },
      skip: (filters.page - 1) * filters.pageSize,
      take: filters.pageSize,
    }),
  ])

  return { configs, total }
}

export async function createConfig(data: { key: string; value: unknown; schoolId: number }) {
  const existing = await prisma.appConfig.findUnique({
    where: { schoolId_key: { schoolId: data.schoolId, key: data.key } },
  })
  if (existing) throw new Error('该配置键已存在')

  return prisma.appConfig.create({
    data: {
      key: data.key,
      value: data.value as Prisma.InputJsonValue,
      schoolId: data.schoolId,
    },
  })
}

export async function updateConfig(id: number, data: { key?: string; value?: unknown; schoolId?: number }) {
  const existing = await prisma.appConfig.findUnique({ where: { id } })
  if (!existing) throw new Error('配置项不存在')

  const updateData: Record<string, unknown> = {}
  if (data.key !== undefined) updateData.key = data.key
  if (data.value !== undefined) updateData.value = data.value as Prisma.InputJsonValue
  if (data.schoolId !== undefined) updateData.schoolId = data.schoolId

  return prisma.appConfig.update({
    where: { id },
    data: updateData,
  })
}

export async function deleteConfig(id: number) {
  const existing = await prisma.appConfig.findUnique({ where: { id } })
  if (!existing) throw new Error('配置项不存在')

  await prisma.appConfig.delete({ where: { id } })
}
