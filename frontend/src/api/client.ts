// One small fetch wrapper for every backend call.
// - Adds "Authorization: Bearer <token>" (Section 9.1)
// - Turns FastAPI errors ({ detail }) into an ApiError with a readable message
// - On 401, signs the user out (AuthProvider handles the redirect)
import { env } from '@/lib/env'
import { getAccessToken, handleUnauthorized } from '@/lib/authToken'
import type { ApiErrorBody } from '@/types/api'

export class ApiError extends Error {
  status: number
  body: unknown

  constructor(status: number, message: string, body?: unknown) {
    super(message)
    this.name = 'ApiError'
    this.status = status
    this.body = body
  }
}

type QueryValue = string | number | boolean | null | undefined

export interface RequestOptions {
  method?: 'GET' | 'POST' | 'PATCH' | 'DELETE'
  query?: Record<string, QueryValue>
  json?: unknown
  form?: FormData
  signal?: AbortSignal
}

const FALLBACK_MESSAGES: Record<number, string> = {
  400: 'That request was not valid.',
  401: 'Your session has ended. Please log in again.',
  403: 'You are not allowed to do that.',
  404: 'Not found.',
  409: 'That conflicts with something that already exists.',
  413: 'That file is too large.',
  422: 'Some fields are not valid.',
  429: 'Too many attempts. Please try again later.',
  503: 'This feature is not available right now.',
}

/** Read FastAPI's { detail } (a string, or a list of { loc, msg } for 422). */
function messageFromBody(status: number, body: unknown): string {
  const detail = (body as ApiErrorBody | null)?.detail
  if (typeof detail === 'string') return detail
  if (Array.isArray(detail) && detail.length > 0) {
    return detail
      .map((d) => {
        const field = d.loc?.filter((part) => part !== 'body' && part !== 'query').join('.')
        return field ? `${field}: ${d.msg}` : d.msg
      })
      .join('\n')
  }
  return FALLBACK_MESSAGES[status] ?? 'Something went wrong. Please try again.'
}

function buildUrl(path: string, query?: Record<string, QueryValue>): string {
  const url = new URL(path, env.apiBaseUrl)
  if (query) {
    for (const [key, value] of Object.entries(query)) {
      if (value !== undefined && value !== null && value !== '') url.searchParams.set(key, String(value))
    }
  }
  return url.toString()
}

export async function apiFetch<T>(path: string, options: RequestOptions = {}): Promise<T> {
  const headers: Record<string, string> = { Accept: 'application/json' }
  const token = await getAccessToken()
  if (token) headers.Authorization = `Bearer ${token}`

  let body: BodyInit | undefined
  if (options.form) {
    body = options.form // the browser sets the multipart boundary header itself
  } else if (options.json !== undefined) {
    body = JSON.stringify(options.json)
    headers['Content-Type'] = 'application/json'
  }

  let response: Response
  try {
    response = await fetch(buildUrl(path, options.query), {
      method: options.method ?? 'GET',
      headers,
      body,
      signal: options.signal,
    })
  } catch (err) {
    if ((err as Error).name === 'AbortError') throw err
    throw new ApiError(0, 'Cannot reach the server. Check your internet connection.')
  }

  if (response.status === 204) return undefined as T

  const text = await response.text()
  let data: unknown = null
  if (text) {
    try {
      data = JSON.parse(text)
    } catch {
      data = text
    }
  }

  if (!response.ok) {
    if (response.status === 401) handleUnauthorized()
    throw new ApiError(response.status, messageFromBody(response.status, data), data)
  }
  return data as T
}

/** Human-readable message for any error thrown by a query or mutation. */
export function errorMessage(error: unknown): string {
  if (error instanceof Error) return error.message
  return 'Something went wrong. Please try again.'
}
