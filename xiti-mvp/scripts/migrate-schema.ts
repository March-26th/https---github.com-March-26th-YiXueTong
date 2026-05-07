import { config } from 'dotenv'
config({ path: '.env.local' })
import { PrismaClient } from '@prisma/client'
import { PrismaPg } from '@prisma/adapter-pg'

const prisma = new PrismaClient({
  adapter: new PrismaPg({ connectionString: process.env.DATABASE_URL }),
})

async function main() {
  await prisma.$executeRawUnsafe(`DROP TABLE IF EXISTS subject_question_type`)
  console.log('✅ Old table dropped')
  await prisma.$executeRawUnsafe(`
    CREATE TABLE subject_question_type (
      id SERIAL PRIMARY KEY,
      subject "Subject" NOT NULL,
      question_type "QuestionType" NOT NULL,
      UNIQUE(subject, question_type)
    )
  `)
  console.log('✅ New table created with proper enum types')
  await prisma.$disconnect()
}
main().catch(e => { console.error(e); process.exit(1) })
