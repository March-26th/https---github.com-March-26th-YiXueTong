import { NextResponse } from 'next/server'

export interface ApiSuccessResponse<T> {
  success: true
  data: T
  pagination?: {
    page: number
    pageSize: number
    total: number
  }
}

export interface ApiErrorResponse {
  success: false
  error: string
  code?: string
  details?: unknown
}

export interface ApiDeletedResponse {
  success: true
}

export type ApiResponse<T> = ApiSuccessResponse<T> | ApiDeletedResponse | ApiErrorResponse

export const apiResponse = {
  success<T>(data: T, pagination?: { page: number; pageSize: number; total: number }): NextResponse<ApiSuccessResponse<T>> {
    return NextResponse.json({
      success: true,
      data,
      ...(pagination ? { pagination } : {}),
    })
  },

  created<T>(data: T): NextResponse<ApiSuccessResponse<T>> {
    return NextResponse.json({
      success: true,
      data,
    }, { status: 201 })
  },

  deleted(): NextResponse<ApiDeletedResponse> {
    return NextResponse.json({
      success: true,
    })
  },

  error(message: string, status: number = 500, code?: string, details?: unknown): NextResponse<ApiErrorResponse> {
    return NextResponse.json({
      success: false,
      error: message,
      ...(code ? { code } : {}),
      ...(details ? { details } : {}),
    }, { status })
  },
}
