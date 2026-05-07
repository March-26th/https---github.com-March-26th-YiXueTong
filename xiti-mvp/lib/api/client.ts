import { message } from 'antd'

interface ApiResult<T> {
  success: boolean
  data: T
  pagination?: {
    page: number
    pageSize: number
    total: number
  }
  error?: string
  code?: string
  details?: unknown
}

function handleError(json: { success?: boolean; error?: string }, status: number): never {
  const errMsg = json.error ?? `请求失败 (${status})`
  message.error(errMsg)
  throw new Error(errMsg)
}

export async function apiGet<T>(url: string): Promise<ApiResult<T>> {
  const res = await fetch(url)
  const json = await res.json()
  if (!res.ok || json.success === false) handleError(json, res.status)
  return json as ApiResult<T>
}

export async function apiPost<T>(url: string, body?: unknown): Promise<ApiResult<T>> {
  const res = await fetch(url, {
    method: 'POST',
    headers: body && !(body instanceof FormData) ? { 'Content-Type': 'application/json' } : undefined,
    body: body instanceof FormData ? body : body ? JSON.stringify(body) : undefined,
  })
  const json = await res.json()
  if (!res.ok || json.success === false) handleError(json, res.status)
  return json as ApiResult<T>
}

export async function apiPut<T>(url: string, body: unknown): Promise<ApiResult<T>> {
  const res = await fetch(url, {
    method: 'PUT',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  })
  const json = await res.json()
  if (!res.ok || json.success === false) handleError(json, res.status)
  return json as ApiResult<T>
}

export async function apiDelete<T = null>(url: string, body?: unknown): Promise<ApiResult<T>> {
  const res = await fetch(url, {
    method: 'DELETE',
    headers: body ? { 'Content-Type': 'application/json' } : undefined,
    body: body ? JSON.stringify(body) : undefined,
  })
  const json = await res.json()
  if (!res.ok || json.success === false) handleError(json, res.status)
  return json as ApiResult<T>
}

export async function apiPatch<T>(url: string, body: unknown): Promise<ApiResult<T>> {
  const res = await fetch(url, {
    method: 'PATCH',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  })
  const json = await res.json()
  if (!res.ok || json.success === false) handleError(json, res.status)
  return json as ApiResult<T>
}
