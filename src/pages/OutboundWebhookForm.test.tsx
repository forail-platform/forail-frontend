import { describe, it, expect, vi, beforeEach } from 'vitest'
import { render, screen, fireEvent } from '@testing-library/react'
import { MemoryRouter, Route, Routes } from 'react-router-dom'
import { MASKED, OutboundWebhookForm, headersForApi, headersFromApi } from './OutboundWebhookForm'

const create = vi.fn()
const update = vi.fn()
let existing: Record<string, unknown> | undefined

vi.mock('@/api/hooks/useEventRules', () => ({
  useOutboundWebhookDetail: () => ({ data: existing, isLoading: false }),
  useCreateOutboundWebhook: () => ({ mutate: create, isPending: false }),
  useUpdateOutboundWebhook: () => ({ mutate: update, isPending: false }),
}))
vi.mock('@/api/hooks/useOrganizations', () => ({
  useOrganizations: () => ({ data: { results: [{ id: 1, name: 'Default' }] } }),
}))

function renderAt(path: string) {
  return render(
    <MemoryRouter initialEntries={[path]}>
      <Routes>
        <Route path="/outbound_webhooks/add" element={<OutboundWebhookForm />} />
        <Route path="/outbound_webhooks/:id/edit" element={<OutboundWebhookForm />} />
      </Routes>
    </MemoryRouter>,
  )
}

describe('OutboundWebhookForm', () => {
  beforeEach(() => {
    create.mockReset()
    update.mockReset()
    existing = undefined
  })

  it('sends the URL as target_url, the field the API reads', () => {
    renderAt('/outbound_webhooks/add')
    fireEvent.change(screen.getByLabelText('Name *'), { target: { value: 'ops' } })
    fireEvent.change(screen.getByLabelText('Target URL *'), { target: { value: 'https://hooks.example.com/x' } })
    fireEvent.submit(screen.getByRole('button', { name: 'Create Outbound Webhook' }).closest('form')!)
    const payload = create.mock.calls[0]![0]
    expect(payload.target_url).toBe('https://hooks.example.com/x')
    expect(payload).not.toHaveProperty('url')
  })

  it('keeps the URL when editing', () => {
    existing = {
      id: 3, name: 'ops', description: '', organization: 1, target_url: 'https://hooks.example.com/x',
      events: ['job.failed'], enabled: true, ssl_verify: true, custom_headers: {},
    }
    renderAt('/outbound_webhooks/3/edit')
    fireEvent.submit(screen.getByRole('button', { name: 'Save Changes' }).closest('form')!)
    expect(update.mock.calls[0]![0].target_url).toBe('https://hooks.example.com/x')
  })
})

describe('custom headers', () => {
  beforeEach(() => {
    create.mockReset()
    update.mockReset()
    existing = undefined
  })

  it('turns rows into the API object, keeping stored values the browser never saw', () => {
    expect(
      headersForApi([
        { name: 'Authorization', value: '', stored: true },
        { name: 'X-Team', value: 'ops', stored: false },
        { name: '  ', value: 'ignored', stored: false },
        { name: 'X-Api-Key', value: 'new', stored: true },
      ]),
    ).toEqual({ Authorization: MASKED, 'X-Team': 'ops', 'X-Api-Key': 'new' })
  })

  it('never puts a stored value into the form', () => {
    expect(headersFromApi({ Authorization: MASKED })).toEqual([{ name: 'Authorization', value: '', stored: true }])
  })

  it('adds a header on create', () => {
    renderAt('/outbound_webhooks/add')
    fireEvent.change(screen.getByLabelText('Name *'), { target: { value: 'ops' } })
    fireEvent.change(screen.getByLabelText('Target URL *'), { target: { value: 'https://hooks.example.com/x' } })
    fireEvent.click(screen.getByRole('button', { name: /Add header/ }))
    fireEvent.change(screen.getByLabelText('Header 1 name'), { target: { value: 'Authorization' } })
    fireEvent.change(screen.getByLabelText('Header 1 value'), { target: { value: 'Bearer t' } })
    fireEvent.submit(screen.getByRole('button', { name: 'Create Outbound Webhook' }).closest('form')!)
    expect(create.mock.calls[0]![0].custom_headers).toEqual({ Authorization: 'Bearer t' })
  })

  it('removing a stored header drops it; leaving one alone keeps it', () => {
    existing = {
      id: 3, name: 'ops', description: '', organization: 1, target_url: 'https://hooks.example.com/x',
      events: ['job.failed'], enabled: true, ssl_verify: true, custom_headers: { Authorization: MASKED, 'X-Old': MASKED },
    }
    renderAt('/outbound_webhooks/3/edit')
    fireEvent.click(screen.getByLabelText('Remove header 2'))
    fireEvent.submit(screen.getByRole('button', { name: 'Save Changes' }).closest('form')!)
    expect(update.mock.calls[0]![0].custom_headers).toEqual({ Authorization: MASKED })
  })
})
