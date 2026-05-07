import { prisma } from '@/lib/prisma/client'
import { Prisma } from '@prisma/client'
import { uploadFile } from '@/services/upload.service'

export interface BatchInput {
  paperId: string
  imageUrls: string[]
  studentNumber: string
  studentName: string
  studentId?: string
  answers: Array<{
    questionId: string
    studentAnswer: string
    needsReview: boolean
    regionImageBase64?: string
    blankIndex?: number
  }>
}

interface BatchResult {
  recordId: string
  studentName: string
  studentNumber: string
  totalScore: number
  fullScore: number
  hasReview: boolean
}

async function uploadRegionImages(
  paperId: string,
  answers: Array<{ questionId: string; regionImageBase64?: string }>,
): Promise<Map<string, string>> {
  const regionUrlMap = new Map<string, string>()
  const answersWithImages = answers.filter((a) => a.regionImageBase64)
  if (answersWithImages.length === 0) return regionUrlMap

  await Promise.all(
    answersWithImages.map(async (a) => {
      try {
        const match = a.regionImageBase64!.match(/^data:image\/(png|jpeg|jpg|webp);base64,(.+)$/)
        if (!match) return

        const ext = match[1] === 'jpeg' ? 'jpg' : match[1]
        const buffer = Buffer.from(match[2], 'base64')
        const { nanoid } = await import('nanoid')
        const storagePath = `regions/${paperId}/${nanoid()}.${ext}`

        await uploadFile(storagePath, buffer, { contentType: `image/${match[1]}`, upsert: true })

        regionUrlMap.set(a.questionId, storagePath)
      } catch (e) {
        console.error('[Grade] 裁切图处理异常:', e)
      }
    }),
  )

  return regionUrlMap
}

async function callDeepSeek(prompt: string): Promise<string> {
  const apiKey = process.env.DEEPSEEK_API_KEY
  if (!apiKey) throw new Error('DeepSeek API 未配置')

  const apiBase = process.env.DEEPSEEK_API_BASE || 'https://api.deepseek.com'

  const res = await fetch(`${apiBase}/chat/completions`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'Authorization': `Bearer ${apiKey}`,
    },
    body: JSON.stringify({
      model: 'deepseek-chat',
      messages: [{ role: 'user', content: prompt }],
      temperature: 0.1,
      max_tokens: 200,
    }),
    signal: AbortSignal.timeout(30_000),
  })

  const data = await res.json()
  return data.choices?.[0]?.message?.content ?? ''
}

function parseAIResult(text: string, fullScore: number): { score: number; comment: string; needsReview: boolean } {
  const jsonMatch = text.match(/\{[\s\S]*\}/)
  if (!jsonMatch) throw new Error('AI 返回格式异常')

  const parsed = JSON.parse(jsonMatch[0]) as {
    score: number
    comment: string
    needsReview: boolean
  }
  return {
    score: Math.min(fullScore, Math.max(0, Math.round(parsed.score))),
    comment: parsed.comment ?? '',
    needsReview: parsed.needsReview ?? false,
  }
}

export async function gradeWithAI(
  questionContent: string,
  standardAnswer: { answer: string; rubric?: string[] },
  studentAnswer: string,
  fullScore: number,
): Promise<{ score: number; comment: string; needsReview: boolean }> {
  const apiKey = process.env.DEEPSEEK_API_KEY
  if (!apiKey) {
    return { score: 0, comment: '[DeepSeek API 未配置，无法自动批改]', needsReview: true }
  }

  const rubricText = standardAnswer.rubric?.length
    ? `\n评分要点：\n${standardAnswer.rubric.map((r, i) => `${i + 1}. ${r}`).join('\n')}`
    : ''

  const prompt = `你是一位高中数学教师，请批改以下解答题。

题目：${questionContent.replace(/<[^>]+>/g, '')}

标准答案：${standardAnswer.answer}${rubricText}

学生答案：${studentAnswer}

满分：${fullScore} 分

请根据学生答案的正确性和完整性评分，并给出简短评语。
以 JSON 格式返回，格式如下（不要有任何其他内容）：
{"score": <0到${fullScore}的整数>, "comment": "<评语，不超过100字>", "needsReview": <true或false>}

needsReview 为 true 的情况：答案模糊无法判断、过程缺失但结论正确、或你对分数不确定。`

  try {
    const text = await callDeepSeek(prompt)
    try {
      return parseAIResult(text, fullScore)
    } catch (parseError) {
      console.warn('[AI Grade] 首次解析失败，重试 1 次:', parseError)
      const retryText = await callDeepSeek(prompt)
      try {
        return parseAIResult(retryText, fullScore)
      } catch {
        console.error('[AI Grade] 重试仍失败，标记待审核')
        return { score: 0, comment: '[AI 批改返回格式异常，请人工复核]', needsReview: true }
      }
    }
  } catch {
    return { score: 0, comment: '[AI 批改失败，请人工复核]', needsReview: true }
  }
}

export async function gradeFillBlankWithAI(
  questionContent: string,
  answerParts: Array<{ order: number; answer: string; acceptAnswers?: string[] }>,
  blankMap: Map<number, string>,
  fullScore: number,
): Promise<{ score: number; comment: string; needsReview: boolean }> {
  const apiKey = process.env.DEEPSEEK_API_KEY
  if (!apiKey) {
    return { score: 0, comment: '[DeepSeek API 未配置，无法自动批改]', needsReview: true }
  }

  const blanksInfo = answerParts.map((p) => {
    const studentAns = blankMap.get(p.order) ?? ''
    return `第${p.order + 1}空：标准答案="${p.answer}"${p.acceptAnswers?.length ? `，等价答案=[${p.acceptAnswers.join(',')}]` : ''}，学生答案="${studentAns}"`
  }).join('\n')

  const prompt = `你是一位高中数学教师，请批改以下填空题。

题目：${questionContent.replace(/<[^>]+>/g, '')}

各空答案对照：
${blanksInfo}

满分：${fullScore} 分（共 ${answerParts.length} 空）

请判断每个空的答案是否等价（数学上等价即可，如 1/2 和 0.5 视为相同）。
以 JSON 格式返回，格式如下（不要有任何其他内容）：
{"score": <0到${fullScore}的整数>, "comment": "<评语，不超过100字>", "needsReview": <true或false>}

needsReview 为 true 的情况：某个空的答案你无法确定是否等价。`

  try {
    const text = await callDeepSeek(prompt)
    try {
      return parseAIResult(text, fullScore)
    } catch (parseError) {
      console.warn('[AI FillBlank] 首次解析失败，重试 1 次:', parseError)
      const retryText = await callDeepSeek(prompt)
      try {
        return parseAIResult(retryText, fullScore)
      } catch {
        console.error('[AI FillBlank] 重试仍失败，标记待审核')
        return { score: 0, comment: '[AI 批改返回格式异常，请人工复核]', needsReview: true }
      }
    }
  } catch {
    return { score: 0, comment: '[AI 批改失败，请人工复核]', needsReview: true }
  }
}

export async function gradeBatch(
  batch: BatchInput,
  schoolId: number,
): Promise<BatchResult> {
  const regionUrlMap = await uploadRegionImages(batch.paperId, batch.answers)

  const paper = await prisma.paper.findUnique({
    where: { id: batch.paperId },
    include: {
      paperQuestions: {
        orderBy: { sortOrder: 'asc' },
        include: { question: true },
      },
    },
  })
  if (!paper) throw new Error('Paper not found')

  let studentId = batch.studentId
  if (!studentId && batch.studentNumber) {
    const existing = await prisma.userProfile.findFirst({
      where: { schoolId, studentNumber: batch.studentNumber },
    })
    if (existing) studentId = existing.id
  }
  if (!studentId) {
    const { nanoid } = await import('nanoid')
    const newStudent = await prisma.userProfile.create({
      data: {
        id: nanoid(),
        authUserId: nanoid(),
        schoolId,
        role: 'STUDENT',
        name: batch.studentName,
        studentNumber: batch.studentNumber || null,
      },
    })
    studentId = newStudent.id
  }

  const questionMap = new Map(paper.paperQuestions.map((pq) => [pq.questionId, pq]))

  const existingRecord = await prisma.answerRecord.findFirst({
    where: { paperId: batch.paperId, studentId },
    include: { answerDetails: true },
  })

  const incomingQIds = new Set(batch.answers.map(a => a.questionId))

  let newTotalScore = 0
  let hasReview = false
  const newDetails: Prisma.AnswerDetailCreateManyInput[] = []

  const aiGradingNeeded: Array<{
    pq: typeof paper.paperQuestions[0]
    answer: string
    needsReview: boolean
    blankIndex?: number
  }> = []

  const fillBlankAnswers: Map<string, Map<number, string>> = new Map()
  const fillBlankMissingIndex = new Map<string, number>()

  for (const ans of batch.answers) {
    const pq = questionMap.get(ans.questionId)
    if (!pq) continue

    const isFillBlank = pq.question.questionType === 'FILL_IN_BLANK'

    if (pq.isObjective && !isFillBlank) {
      const correctAnswer = (pq.question.answer as { parts: Array<{ answer: string }> }).parts[0]?.answer
      const isCorrect = ans.studentAnswer.trim().toUpperCase() === correctAnswer.trim().toUpperCase()
      const score = isCorrect ? pq.score : 0
      newTotalScore += score
      if (ans.needsReview) hasReview = true

      newDetails.push({
        answerRecordId: '',
        questionId: ans.questionId,
        studentAnswer: ans.studentAnswer,
        isCorrect,
        score,
        fullScore: pq.score,
        scoreStatus: ans.needsReview ? 'PENDING_REVIEW' : 'FINAL',
        needsReview: ans.needsReview,
        regionImageUrl: regionUrlMap.get(ans.questionId) ?? null,
      })
    } else if (isFillBlank) {
      if (!fillBlankAnswers.has(ans.questionId)) {
        fillBlankAnswers.set(ans.questionId, new Map())
      }
      const blankIdx = ans.blankIndex ?? 0
      if (ans.blankIndex === undefined) {
        fillBlankMissingIndex.set(ans.questionId, (fillBlankMissingIndex.get(ans.questionId) ?? 0) + 1)
      }
      fillBlankAnswers.get(ans.questionId)!.set(blankIdx, ans.studentAnswer)
    } else {
      aiGradingNeeded.push({ pq, answer: ans.studentAnswer, needsReview: ans.needsReview })
    }
  }

  for (const [questionId, blankMap] of fillBlankAnswers) {
    const pq = questionMap.get(questionId)
    if (!pq) continue

    const missingCount = fillBlankMissingIndex.get(questionId) ?? 0
    if (missingCount > 1) hasReview = true

    const answerParts = (pq.question.answer as { parts: Array<{ order: number; answer: string; acceptAnswers?: string[] }> }).parts
    const perBlankScore = Math.floor(pq.score / answerParts.length)
    let totalQScore = 0
    let anyReview = false
    const aiFallbackBlanks: Array<{ partIndex: number; studentAnswer: string }> = []

    for (let i = 0; i < answerParts.length; i++) {
      const part = answerParts[i]
      const studentAns = (blankMap.get(part.order) ?? '').trim()
      const correctAns = part.answer.trim()
      const acceptAnswers = part.acceptAnswers ?? []

      const isExactMatch = studentAns === correctAns ||
        studentAns.toUpperCase() === correctAns.toUpperCase() ||
        acceptAnswers.some((a) => a.trim() === studentAns || a.trim().toUpperCase() === studentAns.toUpperCase())

      if (isExactMatch) {
        totalQScore += perBlankScore
      } else if (studentAns) {
        aiFallbackBlanks.push({ partIndex: i, studentAnswer: studentAns })
      }
    }

    if (aiFallbackBlanks.length > 0) {
      const aiResult = await gradeFillBlankWithAI(
        pq.question.content,
        answerParts,
        blankMap,
        pq.score,
      )
      totalQScore = aiResult.score
      if (aiResult.needsReview) anyReview = true

      newDetails.push({
        answerRecordId: '',
        questionId,
        studentAnswer: Array.from(blankMap.entries()).sort(([a], [b]) => a - b).map(([, v]) => v).join('；'),
        isCorrect: aiResult.score >= pq.score * 0.9,
        score: aiResult.score,
        fullScore: pq.score,
        scoreStatus: aiResult.needsReview ? 'PENDING_REVIEW' : 'FINAL',
        aiComment: aiResult.comment,
        needsReview: aiResult.needsReview,
        regionImageUrl: regionUrlMap.get(questionId) ?? null,
      })
    } else {
      newDetails.push({
        answerRecordId: '',
        questionId,
        studentAnswer: Array.from(blankMap.entries()).sort(([a], [b]) => a - b).map(([, v]) => v).join('；'),
        isCorrect: totalQScore >= pq.score * 0.9,
        score: totalQScore,
        fullScore: pq.score,
        scoreStatus: anyReview ? 'PENDING_REVIEW' : 'FINAL',
        needsReview: anyReview,
        regionImageUrl: regionUrlMap.get(questionId) ?? null,
      })
    }

    newTotalScore += totalQScore
    if (anyReview) hasReview = true
  }

  for (const { pq, answer, needsReview } of aiGradingNeeded) {
    const result = await gradeWithAI(
      pq.question.content,
      (pq.question.answer as { parts: Array<{ answer: string; rubric?: string[] }> }).parts[0],
      answer,
      pq.score,
    )
    newTotalScore += result.score
    if (needsReview || result.needsReview) hasReview = true

    newDetails.push({
      answerRecordId: '',
      questionId: pq.questionId,
      studentAnswer: answer,
      isCorrect: result.score >= pq.score * 0.9,
      score: result.score,
      fullScore: pq.score,
      scoreStatus: (needsReview || result.needsReview) ? 'PENDING_REVIEW' : 'FINAL',
      aiComment: result.comment,
      needsReview: needsReview || result.needsReview,
      regionImageUrl: regionUrlMap.get(pq.questionId) ?? null,
    })
  }

  if (existingRecord) {
    const retainedDetails = existingRecord.answerDetails.filter(
      d => !incomingQIds.has(d.questionId)
    )
    for (const d of retainedDetails) {
      newTotalScore += d.score
      if (d.needsReview) hasReview = true
    }

    await prisma.answerDetail.deleteMany({
      where: {
        answerRecordId: existingRecord.id,
        questionId: { in: Array.from(incomingQIds) },
      },
    })

    await prisma.answerDetail.createMany({
      data: newDetails.map((d) => ({ ...d, answerRecordId: existingRecord.id })),
    })

    await prisma.answerRecord.update({
      where: { id: existingRecord.id },
      data: {
        studentName: batch.studentName,
        studentNumber: batch.studentNumber || null,
        totalScore: newTotalScore,
        fullScore: paper.totalScore,
        scoreStatus: hasReview ? 'PENDING_REVIEW' : 'FINAL',
        imageUrl: batch.imageUrls.join('\n'),
        gradedAt: new Date(),
      },
    })

    return {
      recordId: existingRecord.id,
      studentName: batch.studentName,
      studentNumber: batch.studentNumber,
      totalScore: newTotalScore,
      fullScore: paper.totalScore,
      hasReview,
    }
  }

  const seenQIds = new Set(batch.answers.map(a => a.questionId))
  for (const pq of paper.paperQuestions) {
    if (seenQIds.has(pq.questionId)) continue
    hasReview = true
    newDetails.push({
      answerRecordId: '',
      questionId: pq.questionId,
      studentAnswer: '',
      isCorrect: false,
      score: 0,
      fullScore: pq.score,
      scoreStatus: 'PENDING_REVIEW',
      needsReview: true,
      aiComment: '该页未上传，缺失作答',
    })
  }

  const record = await prisma.answerRecord.create({
    data: {
      schoolId,
      paperId: batch.paperId,
      studentId,
      studentName: batch.studentName,
      studentNumber: batch.studentNumber || null,
      totalScore: newTotalScore,
      fullScore: paper.totalScore,
      status: 'COMPLETED',
      scoreStatus: hasReview ? 'PENDING_REVIEW' : 'FINAL',
      imageUrl: batch.imageUrls.join('\n'),
      gradedAt: new Date(),
    },
  })

  await prisma.answerDetail.createMany({
    data: newDetails.map((d) => ({ ...d, answerRecordId: record.id })),
  })

  return {
    recordId: record.id,
    studentName: batch.studentName,
    studentNumber: batch.studentNumber,
    totalScore: newTotalScore,
    fullScore: paper.totalScore,
    hasReview,
  }
}

export async function gradeBatches(
  batches: BatchInput[],
  schoolId: number,
): Promise<BatchResult[]> {
  const results: BatchResult[] = []
  for (const batch of batches) {
    const r = await gradeBatch(batch, schoolId)
    results.push(r)
  }
  return results
}
