import axios from 'axios'

const api = axios.create({
  baseURL: '/api/v2',
  withCredentials: true,
  xsrfCookieName: 'csrftoken',
  xsrfHeaderName: 'X-CSRFToken',
  headers: {
    'Content-Type': 'application/json',
  },
})

export const MFA_PATH = '/auth/mfa'

/**
 * Where an authentication failure should send the browser, or null to stay.
 *
 * 401: not signed in -> the login page.
 * 403 with `mfa_required`: signed in with a password, but an organization
 * requires a security key -> the WebAuthn challenge, remembering the page
 * so the user lands back on it. Before 2026-11 the backend never sent
 * this and nothing here looked for it, so the challenge page was
 * unreachable and a required key was never asked for.
 */
export function authRedirect(status: number | undefined, data: unknown, pathname: string, search = ''): string | null {
  if (status === 401) {
    return pathname === '/login' ? null : '/login'
  }
  if (status === 403 && data && typeof data === 'object' && (data as { mfa_required?: unknown }).mfa_required === true) {
    if (pathname === MFA_PATH) return null
    return `${MFA_PATH}?next=${encodeURIComponent(pathname + search)}`
  }
  return null
}

/** Only same-site paths are followed after the challenge; anything else goes home. */
export function safeNext(next: string | null | undefined): string {
  if (!next || !next.startsWith('/') || next.startsWith('//') || next.startsWith(MFA_PATH)) return '/'
  return next
}

api.interceptors.response.use(
  (response) => response,
  (error) => {
    const target = authRedirect(error.response?.status, error.response?.data, window.location.pathname, window.location.search)
    if (target) {
      window.location.href = target
    }
    return Promise.reject(error)
  },
)

/**
 * Turn any thrown value from a fetch/axios call into a human-readable
 * one-liner suitable for showing in an error banner. DRF validation
 * errors come back as objects keyed by field name, e.g.
 *   {"name": ["Organization with this name already exists."]}
 * which axios.Error.message reduces to an unhelpful "Request failed
 * with status code 400"; this helper flattens the body instead so the
 * user sees the actual reason.
 */
export function extractApiError(e: unknown): string {
  if (axios.isAxiosError(e)) {
    const data = e.response?.data
    if (typeof data === 'string' && data.length > 0) return data
    if (data && typeof data === 'object') {
      const parts: string[] = []
      for (const [field, value] of Object.entries(data as Record<string, unknown>)) {
        if (Array.isArray(value)) {
          parts.push(`${field}: ${value.join(', ')}`)
        } else if (typeof value === 'string') {
          parts.push(`${field}: ${value}`)
        } else {
          parts.push(`${field}: ${JSON.stringify(value)}`)
        }
      }
      if (parts.length > 0) return parts.join('; ')
    }
    return e.message
  }
  if (e instanceof Error) return e.message
  return String(e)
}

export { api }
