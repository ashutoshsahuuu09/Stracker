export { duration, timestamp, moveVideo, normalizeCourse, courseProgress, markLessonComplete } from './core'
const base = import.meta.env.VITE_API_BASE_URL || ''
export async function api<T>(path: string, options: RequestInit = {}): Promise<T> {
  const response = await fetch(`${base}/api${path}`, {
    ...options, credentials: 'include', headers: { 'Content-Type': 'application/json', ...options.headers },
  })
  if (!response.ok) {
    const data = await response.json().catch(() => ({}))
    throw new Error(typeof data.detail === 'string' ? data.detail : response.status === 422 ? 'Please check the fields and try again.' : 'The server could not complete this request. Check that the backend is running.')
  }
  return response.status === 204 ? undefined as T : response.json()
}
