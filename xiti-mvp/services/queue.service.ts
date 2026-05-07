import { Queue, Worker, Job, QueueEvents } from 'bullmq'
import IORedis from 'ioredis'

const REDIS_URL = process.env.REDIS_URL || 'redis://localhost:6379'

const connection = new IORedis(REDIS_URL, { maxRetriesPerRequest: null })

export const GRADE_QUEUE = 'ai-grading'
export const OCR_QUEUE = 'ocr-recognize'
export const DEAD_LETTER_QUEUE = 'dead-letter'

export interface GradeJobData {
  batch: {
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
  schoolId: number
}

export interface OcrJobData {
  images: Array<{ buffer: string; url: string; filename: string }>
  paperId?: string
  questionIds?: string[]
  schoolId: number
}

export interface DeadLetterJobData {
  originalQueue: string
  originalJobId: string
  originalData: unknown
  error: string
  failedAt: string
}

const gradeQueue = new Queue<GradeJobData>(GRADE_QUEUE, { connection })
const ocrQueue = new Queue<OcrJobData>(OCR_QUEUE, { connection })
const deadLetterQueue = new Queue<DeadLetterJobData>(DEAD_LETTER_QUEUE, { connection })

const queueEvents = new QueueEvents(GRADE_QUEUE, { connection })

export async function enqueueGradeJob(data: GradeJobData): Promise<string> {
  const job = await gradeQueue.add('grade', data, {
    attempts: 2,
    backoff: { type: 'exponential', delay: 5000 },
    removeOnComplete: { count: 100 },
    removeOnFail: { count: 50 },
  })
  return job.id!
}

export async function enqueueOcrJob(data: OcrJobData): Promise<string> {
  const job = await ocrQueue.add('ocr', data, {
    attempts: 2,
    backoff: { type: 'exponential', delay: 5000 },
    removeOnComplete: { count: 100 },
    removeOnFail: { count: 50 },
  })
  return job.id!
}

export async function getJobStatus(queueName: string, jobId: string) {
  let queue: Queue
  if (queueName === GRADE_QUEUE) queue = gradeQueue
  else if (queueName === OCR_QUEUE) queue = ocrQueue
  else if (queueName === DEAD_LETTER_QUEUE) queue = deadLetterQueue
  else throw new Error(`Unknown queue: ${queueName}`)

  const job = await queue.getJob(jobId)
  if (!job) return null

  const state = await job.getState()
  const progress = job.progress

  return {
    id: job.id,
    queue: queueName,
    state,
    progress,
    data: job.data,
    returnvalue: job.returnvalue,
    failedReason: job.failedReason,
    attemptsMade: job.attemptsMade,
    timestamp: job.timestamp,
    finishedOn: job.finishedOn,
    processedOn: job.processedOn,
  }
}

export async function listJobs(queueName: string, state: string = 'active', page: number = 1, pageSize: number = 20) {
  let queue: Queue
  if (queueName === GRADE_QUEUE) queue = gradeQueue
  else if (queueName === OCR_QUEUE) queue = ocrQueue
  else if (queueName === DEAD_LETTER_QUEUE) queue = deadLetterQueue
  else throw new Error(`Unknown queue: ${queueName}`)

  const start = (page - 1) * pageSize
  const end = start + pageSize - 1

  let jobs: Job[]
  switch (state) {
    case 'active':
      jobs = await queue.getActive(start, end)
      break
    case 'completed':
      jobs = await queue.getCompleted(start, end)
      break
    case 'failed':
      jobs = await queue.getFailed(start, end)
      break
    case 'waiting':
      jobs = await queue.getWaiting(start, end)
      break
    case 'delayed':
      jobs = await queue.getDelayed(start, end)
      break
    default:
      jobs = await queue.getJobs([state as 'completed'], start, end)
  }

  return jobs.map((j) => ({
    id: j.id,
    state: j.finishedOn ? (j.failedReason ? 'failed' : 'completed') : 'active',
    progress: j.progress,
    timestamp: j.timestamp,
    finishedOn: j.finishedOn,
    failedReason: j.failedReason,
  }))
}

export function createGradeWorker(
  processor: (job: Job<GradeJobData>) => Promise<unknown>,
) {
  const worker = new Worker<GradeJobData>(GRADE_QUEUE, processor, {
    connection,
    concurrency: 5,
  })

  worker.on('failed', async (job, err) => {
    if (job && job.attemptsMade >= job.opts?.attempts!) {
      await deadLetterQueue.add('dead-letter', {
        originalQueue: GRADE_QUEUE,
        originalJobId: job.id!,
        originalData: job.data,
        error: err.message,
        failedAt: new Date().toISOString(),
      })
    }
  })

  return worker
}

export function createOcrWorker(
  processor: (job: Job<OcrJobData>) => Promise<unknown>,
) {
  const worker = new Worker<OcrJobData>(OCR_QUEUE, processor, {
    connection,
    concurrency: 3,
  })

  worker.on('failed', async (job, err) => {
    if (job && job.attemptsMade >= job.opts?.attempts!) {
      await deadLetterQueue.add('dead-letter', {
        originalQueue: OCR_QUEUE,
        originalJobId: job.id!,
        originalData: job.data,
        error: err.message,
        failedAt: new Date().toISOString(),
      })
    }
  })

  return worker
}

export { connection, queueEvents }
