import { describe, it, expect, vi, beforeEach } from 'vitest'
import { render, screen, fireEvent } from '@testing-library/react'
import { MemoryRouter, Route, Routes } from 'react-router-dom'
import { OutboundWebhookDetail } from './OutboundWebhookDetail'

const keyHook = vi.fn()
const rotate = vi.fn()

vi.mock('@/api/hooks/useEventRules', () => ({
  useOutboundWebhookDetail: () => ({
    isLoading: false,
    data: {
      id: 7, name: 'ops-hook', target_url: 'https://hooks.example.com/x', events: ['job.failed'],
      custom_headers: { Authorization: '$encrypted$' }, enabled: true, ssl_verify: true,
      last_status: '', last_sent_at: null, last_error: '', organization: 1, created: '', modified: '',
    },
  }),
  useDeleteOutboundWebhook: () => ({ mutate: vi.fn(), isPending: false }),
  useTestOutboundWebhook: () => ({ mutate: vi.fn(), isPending: false }),
  useOutboundWebhookKey: (id: string, enabled: boolean) => keyHook(id, enabled),
  useRotateOutboundWebhookKey: () => ({ mutate: rotate, isPending: false }),
}))

function renderPage() {
  return render(
    <MemoryRouter initialEntries={['/outbound_webhooks/7']}>
      <Routes>
        <Route path="/outbound_webhooks/:id" element={<OutboundWebhookDetail />} />
      </Routes>
    </MemoryRouter>,
  )
}

describe('OutboundWebhookDetail signing key', () => {
  beforeEach(() => {
    keyHook.mockReset()
    rotate.mockReset()
  })

  it('does not ask for the key until the user does', () => {
    keyHook.mockReturnValue({ data: undefined, isError: false })
    renderPage()
    expect(keyHook).toHaveBeenLastCalledWith('7', false)
    expect(screen.getByTestId('outbound-webhook-key').textContent).toMatch(/^•+$/)
  })

  it('shows the key when asked', () => {
    keyHook.mockImplementation((_id: string, enabled: boolean) => ({ data: enabled ? { webhook_key: 'k3y' } : undefined, isError: false }))
    renderPage()
    fireEvent.click(screen.getByLabelText('Show signing key'))
    expect(keyHook).toHaveBeenLastCalledWith('7', true)
    expect(screen.getByTestId('outbound-webhook-key').textContent).toBe('k3y')
  })

  it('explains a refusal instead of spinning', () => {
    keyHook.mockReturnValue({ data: undefined, isError: true })
    renderPage()
    fireEvent.click(screen.getByLabelText('Show signing key'))
    expect(screen.getByTestId('outbound-webhook-key').textContent).toContain('Only organization admins')
  })

  it('rotates', () => {
    keyHook.mockReturnValue({ data: undefined, isError: false })
    renderPage()
    fireEvent.click(screen.getByLabelText('Rotate signing key'))
    expect(rotate).toHaveBeenCalled()
  })
})
