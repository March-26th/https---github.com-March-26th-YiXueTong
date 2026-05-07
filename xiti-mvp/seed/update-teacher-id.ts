import { PrismaClient } from '@prisma/client'
import { PrismaPg } from '@prisma/adapter-pg'

const prisma = new PrismaClient({
  adapter: new PrismaPg({ connectionString: process.env.DATABASE_URL }),
})

const OLD_ID = '00000000-0000-0000-0000-000000000001'
const NEW_ID = '71953ebb-34e1-4aba-9525-764a49e9b11c'

async function main() {
  // session_replication_role = replica 可临时绕过外键检查（需要 supabase_admin 权限）
  // 若权限不足则用 seed 重跑方案（见下方注释）
  await prisma.$executeRawUnsafe(`SET session_replication_role = replica`)
  await prisma.$executeRaw`UPDATE question SET creator_id = ${NEW_ID} WHERE creator_id = ${OLD_ID}`
  await prisma.$executeRaw`UPDATE paper SET creator_id = ${NEW_ID} WHERE creator_id = ${OLD_ID}`
  await prisma.$executeRaw`UPDATE user_profile SET id = ${NEW_ID} WHERE id = ${OLD_ID}`
  await prisma.$executeRawUnsafe(`SET session_replication_role = DEFAULT`)

  const teacher = await prisma.userProfile.findUnique({ where: { id: NEW_ID } })
  console.log('✅ Updated:', teacher?.name, teacher?.id)
}

main()
  .catch((e) => { console.error(e); process.exit(1) })
  .finally(() => prisma.$disconnect())
