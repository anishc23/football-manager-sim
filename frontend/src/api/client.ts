// Thin fetch wrapper around the Flask /api/v1 envelope:
//   success: {"success": true, "data": <payload>}
//   error:   {"success": false, "error": {"code": <int>, "message": <str>}}
//
// Always sends credentials so the Flask session cookie (the game's only
// notion of "which club am I managing") round-trips correctly, both via
// the Vite dev proxy and same-origin production.

export class ApiError extends Error {
  status: number
  constructor(message: string, status: number) {
    super(message)
    this.status = status
  }
}

type Envelope<T> =
  | { success: true; data: T }
  | { success: false; error: { code: number; message: string } }

async function request<T>(path: string, init?: RequestInit): Promise<T> {
  const res = await fetch(`/api/v1${path}`, {
    credentials: 'include',
    headers: { 'Content-Type': 'application/json' },
    ...init,
  })
  const body = (await res.json()) as Envelope<T>
  if (!body.success) {
    throw new ApiError(body.error.message, body.error.code)
  }
  return body.data
}

export const api = {
  get: <T>(path: string) => request<T>(path),
  post: <T>(path: string, payload?: unknown) =>
    request<T>(path, { method: 'POST', body: payload !== undefined ? JSON.stringify(payload) : undefined }),
  put: <T>(path: string, payload?: unknown) =>
    request<T>(path, { method: 'PUT', body: payload !== undefined ? JSON.stringify(payload) : undefined }),
}
