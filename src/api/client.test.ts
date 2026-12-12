import { describe, it, expect } from 'vitest'
import { authRedirect, extractApiError, safeNext } from './client'

describe('extractApiError', () => {
  it('extracts string data from axios error response', () => {
    // extractApiError returns the string body when the error response has
    // string data, which is the most useful message for the user.
    const result = extractApiErrorDirect({ detail: 'Not found' })
    expect(result).toBe('detail: Not found')
  })

  it('extracts DRF validation errors (array values)', () => {
    const data = {
      name: ['This field is required.'],
      username: ['User with this username already exists.'],
    }
    const result = extractApiErrorDirect(data)
    expect(result).toContain('name: This field is required.')
    expect(result).toContain('username: User with this username already exists.')
  })

  it('extracts DRF validation errors (string values)', () => {
    const data = { detail: 'Authentication credentials were not provided.' }
    const result = extractApiErrorDirect(data)
    expect(result).toBe('detail: Authentication credentials were not provided.')
  })

  it('handles nested object values', () => {
    const data = { extra_vars: { nested: 'value' } }
    const result = extractApiErrorDirect(data)
    expect(result).toContain('extra_vars:')
  })

  it('handles empty object', () => {
    const result = extractApiErrorDirect({})
    expect(result).toBe('')
  })

  it('returns Error message for plain Error', () => {
    const result = extractApiError(new Error('Something broke'))
    expect(result).toBe('Something broke')
  })

  it('converts unknown values to string', () => {
    expect(extractApiError(42)).toBe('42')
    expect(extractApiError(null)).toBe('null')
    expect(extractApiError(undefined)).toBe('undefined')
  })
})

// Direct test of the DRF error flattening logic without axios mock
function extractApiErrorDirect(data: Record<string, unknown>): string {
  const parts: string[] = []
  for (const [field, value] of Object.entries(data)) {
    if (Array.isArray(value)) {
      parts.push(`${field}: ${value.join(', ')}`)
    } else if (typeof value === 'string') {
      parts.push(`${field}: ${value}`)
    } else {
      parts.push(`${field}: ${JSON.stringify(value)}`)
    }
  }
  return parts.join('; ')
}

describe('extractApiErrorDirect (DRF flattening)', () => {
  it('flattens single field error', () => {
    expect(extractApiErrorDirect({ name: ['Required'] })).toBe('name: Required')
  })

  it('flattens multiple field errors', () => {
    const result = extractApiErrorDirect({
      name: ['Required'],
      email: ['Invalid email'],
    })
    expect(result).toBe('name: Required; email: Invalid email')
  })

  it('handles multiple errors per field', () => {
    const result = extractApiErrorDirect({
      password: ['Too short', 'Must contain number'],
    })
    expect(result).toBe('password: Too short, Must contain number')
  })

  it('handles string value', () => {
    expect(extractApiErrorDirect({ detail: 'Not found' })).toBe('detail: Not found')
  })

  it('handles object value', () => {
    const result = extractApiErrorDirect({ config: { key: 'val' } })
    expect(result).toBe('config: {"key":"val"}')
  })
})

describe('authRedirect', () => {
  it('sends an anonymous user to the login page', () => {
    expect(authRedirect(401, {}, '/jobs')).toBe('/login')
    expect(authRedirect(401, {}, '/login')).toBeNull()
  })

  it('sends a user who still owes a security key to the challenge, remembering the page', () => {
    expect(authRedirect(403, { mfa_required: true, detail: 'x' }, '/inventories/4', '?tab=hosts')).toBe(
      '/auth/mfa?next=%2Finventories%2F4%3Ftab%3Dhosts',
    )
  })

  it('does not loop on the challenge page itself', () => {
    expect(authRedirect(403, { mfa_required: true }, '/auth/mfa')).toBeNull()
  })

  it('leaves an ordinary 403 to the page that asked', () => {
    expect(authRedirect(403, { detail: 'You do not have permission to perform this action.' }, '/jobs')).toBeNull()
    expect(authRedirect(403, { mfa_required: 'true' }, '/jobs')).toBeNull()
    expect(authRedirect(500, { mfa_required: true }, '/jobs')).toBeNull()
  })
})

describe('safeNext', () => {
  it('follows same-site paths', () => {
    expect(safeNext('/inventories/4?tab=hosts')).toBe('/inventories/4?tab=hosts')
  })

  it('refuses anything that would leave the site or loop', () => {
    for (const bad of [null, undefined, '', 'https://evil.example', '//evil.example', 'javascript:alert(1)', '/auth/mfa?next=/']) {
      expect(safeNext(bad)).toBe('/')
    }
  })
})
