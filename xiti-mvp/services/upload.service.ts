import { createClient as createSupabaseClient, type SupabaseClient } from '@supabase/supabase-js'

const BUCKET = 'answer-sheets'

let _adminClient: SupabaseClient | null = null

function getAdminClient(): SupabaseClient {
  if (!_adminClient) {
    _adminClient = createSupabaseClient(
      process.env.NEXT_PUBLIC_SUPABASE_URL!,
      process.env.SUPABASE_SERVICE_ROLE_KEY!,
    )
  }
  return _adminClient
}

export interface UploadOptions {
  contentType?: string
  upsert?: boolean
  cacheControl?: string
}

export async function uploadFile(
  path: string,
  buffer: Buffer,
  options: UploadOptions = {},
): Promise<void> {
  const supabase = getAdminClient()
  const { error } = await supabase.storage.from(BUCKET).upload(path, buffer, {
    contentType: options.contentType ?? 'application/octet-stream',
    upsert: options.upsert ?? false,
    ...(options.cacheControl ? { cacheControl: options.cacheControl } : {}),
  })
  if (error) {
    throw new Error(`文件上传失败: ${error.message}`)
  }
}

export function getPublicUrl(path: string): string {
  const supabase = getAdminClient()
  const { data } = supabase.storage.from(BUCKET).getPublicUrl(path)
  return data.publicUrl
}

export async function createSignedUrl(
  path: string,
  expiresIn: number = 300,
): Promise<string> {
  const supabase = getAdminClient()
  const { data, error } = await supabase.storage.from(BUCKET).createSignedUrl(path, expiresIn)
  if (error || !data?.signedUrl) {
    throw new Error(`生成签名 URL 失败: ${error?.message || '未知错误'}`)
  }
  return data.signedUrl
}

export async function deleteFile(paths: string | string[]): Promise<void> {
  const supabase = getAdminClient()
  const pathList = Array.isArray(paths) ? paths : [paths]
  if (pathList.length === 0) return
  const { error } = await supabase.storage.from(BUCKET).remove(pathList)
  if (error) {
    console.error('[uploadService] 文件删除失败:', error.message)
  }
}
