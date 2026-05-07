import { createGradeWorker, createOcrWorker, GRADE_QUEUE, OCR_QUEUE } from '@/services/queue.service'
import { gradeBatch, type BatchInput } from '@/services/ai-grading.service'
import { recognizeBatchUpload } from '@/services/ocr.service'
import type { GradeJobData, OcrJobData } from '@/services/queue.service'
import { Job } from 'bullmq'

const gradeWorker = createGradeWorker(async (job: Job<GradeJobData>) => {
  const { batch, schoolId } = job.data
  await job.updateProgress(10)

  const result = await gradeBatch(batch as BatchInput, schoolId)
  await job.updateProgress(100)

  return result
})

gradeWorker.on('completed', (job) => {
  console.log(`[GradeWorker] Job ${job.id} completed`)
})

gradeWorker.on('failed', (job, err) => {
  console.error(`[GradeWorker] Job ${job?.id} failed:`, err.message)
})

gradeWorker.on('progress', (job, progress) => {
  console.log(`[GradeWorker] Job ${job.id} progress: ${progress}%`)
})

const ocrWorker = createOcrWorker(async (job: Job<OcrJobData>) => {
  const { images, paperId, questionIds, schoolId } = job.data
  await job.updateProgress(10)

  const decodedImages = images.map((img) => ({
    buffer: Buffer.from(img.buffer, 'base64'),
    url: img.url,
    filename: img.filename,
  }))

  await job.updateProgress(30)

  const result = await recognizeBatchUpload(decodedImages, schoolId, paperId, questionIds)
  await job.updateProgress(100)

  return result
})

ocrWorker.on('completed', (job) => {
  console.log(`[OCRWorker] Job ${job.id} completed`)
})

ocrWorker.on('failed', (job, err) => {
  console.error(`[OCRWorker] Job ${job?.id} failed:`, err.message)
})

console.log(`[Workers] Grade worker listening on queue: ${GRADE_QUEUE}`)
console.log(`[Workers] OCR worker listening on queue: ${OCR_QUEUE}`)
