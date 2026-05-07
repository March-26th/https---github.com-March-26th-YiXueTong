import { PrismaClient } from '@prisma/client'
import { PrismaPg } from '@prisma/adapter-pg'

const prisma = new PrismaClient({
  adapter: new PrismaPg({ connectionString: process.env.DATABASE_URL }),
})

async function main() {
  const [schools, users, kps, qs, papers, layouts, records, details] = await Promise.all([
    prisma.school.findMany(),
    prisma.userProfile.findMany({ orderBy: [{ role: 'asc' }, { studentNumber: 'asc' }] }),
    prisma.knowledgePoint.count(),
    prisma.question.count(),
    prisma.paper.findMany({ include: { paperQuestions: true } }),
    prisma.answerSheetLayout.findMany(),
    prisma.answerRecord.findMany({ orderBy: { studentNumber: 'asc' } }),
    prisma.answerDetail.count(),
  ])

  console.log('=== 学校 ===')
  schools.forEach((s) => console.log(`  ${s.id} ${s.name}`))
  console.log('=== 用户 ===')
  users.forEach((u) => console.log(`  ${u.role.padEnd(12)} ${u.name.padEnd(8)} authUser=${u.authUserId.slice(0, 8)}... ${u.studentNumber ?? ''} ${u.className ?? ''}`))
  console.log(`=== 知识点: ${kps} 个`)
  console.log(`=== 题目: ${qs} 道`)
  console.log(`=== 试卷: ${papers.length} 份`)
  papers.forEach((p) => console.log(`  ${p.title}  totalScore=${p.totalScore}  题数=${p.paperQuestions.length}`))
  console.log(`=== AnswerSheetLayout: ${layouts.length} 条`)
  layouts.forEach((l) => console.log(`  hash=${l.layoutHash.slice(0, 12)}...  paperId=${l.paperId}`))
  console.log(`=== AnswerRecord: ${records.length} 条 / AnswerDetail: ${details} 条`)
  records.forEach((r) =>
    console.log(
      `  ${r.studentName} ${r.studentNumber}  totalScore=${r.totalScore}/${r.fullScore}  status=${r.status}  scoreStatus=${r.scoreStatus}`,
    ),
  )
}

main().finally(() => prisma.$disconnect())
