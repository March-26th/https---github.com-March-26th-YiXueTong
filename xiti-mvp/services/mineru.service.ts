import crypto from 'crypto'
import { uploadFile, createSignedUrl, deleteFile } from './upload.service'

const SINGLE_TASK_URL = 'https://mineru.net/api/v4/extract/task'
const SINGLE_POLL_URL = 'https://mineru.net/api/v4/extract/task/{task_id}'

const token = process.env.MINERU_API_TOKEN

export interface MinerUResult {
  markdown: string
  rawResponse: Record<string, unknown>
}

if (!token) {
  console.warn('[MinerU] MINERU_API_TOKEN 未配置，请在 .env.local 中添加')
}

async function pollTask(taskId: string, maxRetries = 60, intervalMs = 3000): Promise<string> {
  for (let i = 0; i < maxRetries; i++) {
    try {
      console.log(`[MinerU] 轮询任务 ${taskId}, 第 ${i + 1}/${maxRetries} 次`)
      
      const res = await fetch(SINGLE_POLL_URL.replace('{task_id}', taskId), {
        headers: {
          Authorization: `Bearer ${token}`,
        },
        signal: AbortSignal.timeout(30_000),
      })

      if (!res.ok) {
        const errorText = await res.text()
        throw new Error(`MinerU API 轮询失败: ${res.status} ${res.statusText} - ${errorText}`)
      }

      const data = await res.json()
      console.log(`[MinerU] 任务 ${taskId} 状态: ${data.data?.state || 'unknown'}`)

      if (data.code !== 0) {
        throw new Error(`MinerU API 错误: ${data.message || JSON.stringify(data)}`)
      }

      const state = data.data?.state

      if (state === 'done') {
        const zipUrl = data.data.full_zip_url
        console.log(`[MinerU] 任务 ${taskId} 完成, zip_url: ${zipUrl}`)
        return zipUrl
      }

      if (state === 'failed') {
        throw new Error(`MinerU 任务失败: ${data.data?.err_msg || '未知错误'}`)
      }

      console.log(`[MinerU] 等待 ${intervalMs}ms 后重试`)

      await new Promise((resolve) => setTimeout(resolve, intervalMs))
    } catch (err) {
      if (err instanceof Error && err.message.includes('MinerU')) {
        throw err
      }
      console.error(`[MinerU] 轮询异常: ${err instanceof Error ? err.message : '未知错误'}`)
      throw err
    }
  }

  throw new Error('MinerU 任务超时')
}

function extractMarkdownFromZip(zipBuffer: Buffer): string {
  const AdmZip = require('adm-zip')
  const zip = new AdmZip(zipBuffer)
  const zipEntries = zip.getEntries()

  for (const entry of zipEntries) {
    if (entry.entryName.endsWith('.md')) {
      return entry.getData().toString('utf8')
    }
  }

  throw new Error('ZIP 包中未找到 Markdown 文件')
}

export interface ProcessImageOptions {
  dataId?: string
  language?: string
  modelVersion?: string
}

export async function processImageBuffer(
  imageBuffer: Buffer,
  dataId?: string,
  language?: string,
  options?: ProcessImageOptions,
): Promise<MinerUResult> {
  if (!token) {
    throw new Error('MINERU_API_TOKEN 未配置')
  }

  const fileName = `${options?.dataId || dataId || crypto.randomUUID()}-${Date.now()}.png`
  const imageSize = imageBuffer.length
  const modelVersion = options?.modelVersion || process.env.MINERU_MODEL_VERSION || 'vlm'
  const effectiveLanguage = options?.language || language

  console.log(`[MinerU] 开始处理: ${fileName}, 大小: ${(imageSize / 1024).toFixed(2)} KB, model: ${modelVersion}, language: ${effectiveLanguage || 'default'}`)

  const storagePath = `temp-mineru/${fileName}`
  await uploadFile(storagePath, imageBuffer, {
    contentType: 'image/png',
    upsert: true,
    cacheControl: '300',
  })

  const publicUrl = await createSignedUrl(storagePath, 300)
  console.log(`[MinerU] 步骤 1: 提交任务，使用 5 分钟有效期签名 URL`)

  const taskRes = await fetch(SINGLE_TASK_URL, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${token}`,
    },
    body: JSON.stringify({
      url: publicUrl,
      model_version: modelVersion,
      is_ocr: true,
      enable_formula: modelVersion === 'vlm',
      enable_table: false,
      data_id: options?.dataId || dataId || 'ocr',
      ...(effectiveLanguage ? { language: effectiveLanguage } : {}),
    }),
    signal: AbortSignal.timeout(30_000),
  })

  if (!taskRes.ok) {
    const errorText = await taskRes.text()
    throw new Error(`MinerU API 提交任务失败: ${taskRes.status} ${taskRes.statusText} - ${errorText}`)
  }

  const taskData = await taskRes.json()
  console.log(`[MinerU] 步骤 1 响应: ${JSON.stringify(taskData)}`)

  if (taskData.code !== 0) {
    throw new Error(`MinerU API 错误: ${taskData.msg || JSON.stringify(taskData)}`)
  }

  const taskId = taskData.data.task_id
  console.log(`[MinerU] 步骤 2: 等待解析...`)

  const zipUrl = await pollTask(taskId)

  console.log(`[MinerU] 步骤 3: 下载结果...`)

  const zipRes = await fetch(zipUrl, {
    signal: AbortSignal.timeout(60_000),
  })

  if (!zipRes.ok) {
    throw new Error(`下载 MinerU ZIP 结果失败: ${zipRes.status}`)
  }

  const zipBuffer = Buffer.from(await zipRes.arrayBuffer())
  const markdown = extractMarkdownFromZip(zipBuffer)

  console.log(`[MinerU] 完成! 内容长度: ${markdown.length} 字符`)

  try {
    await deleteFile(storagePath)
  } catch {
    // ignore cleanup errors
  }

  return { markdown, rawResponse: taskData }
}
