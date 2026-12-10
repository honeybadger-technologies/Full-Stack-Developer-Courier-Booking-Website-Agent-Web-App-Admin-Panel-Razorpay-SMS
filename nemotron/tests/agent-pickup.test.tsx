// jsdom globals (document, window, ...) must be set before testing-library binds them.
import './setup-jsdom'

import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest'
import { render, screen, fireEvent, waitFor } from '@testing-library/react'

vi.mock('html5-qrcode', () => {
  const Html5Qrcode = vi.fn().mockImplementation(() => ({
    start: vi.fn().mockResolvedValue(undefined),
    stop: vi.fn().mockResolvedValue(undefined),
    clear: vi.fn(),
  })) as any
  Html5Qrcode.getCameras = vi.fn().mockResolvedValue([{ id: 'cam1', label: 'back camera' }])
  return { Html5Qrcode }
})

vi.mock('next/navigation', () => ({
  useRouter: vi.fn(() => ({ push: vi.fn(), refresh: vi.fn(), prefetch: vi.fn() })),
  usePathname: vi.fn(() => '/agent/pickup/pickup_demo_1'),
  useSearchParams: vi.fn(() => new URLSearchParams()),
}))

import AgentPickupPage from '@/app/agent/pickup/[id]/page'

const ORDER = {
  id: 'order_demo_1',
  orderNumber: 'CB-1001',
  customerId: 'user_customer_1',
  receiverName: 'Amit Verma',
  receiverPhone: '+91 98765 43210',
  receiverAddress: '42, Karol Bagh, New Delhi, Delhi 110005',
  destinationCountry: 'India',
  weightKg: 1,
  chargedWeightKg: 1,
  amount: 115,
  currency: 'INR',
  margin: 20,
  indiaPostRate: 95,
  paymentStatus: 'pending',
} as const

const PICKUP = { id: 'pickup_demo_1', orderId: 'order_demo_1', agentId: 'user_agent_1', order: ORDER }

const fetchMock = vi.fn()

beforeEach(() => {
  fetchMock.mockClear()
  // eslint-disable-next-line no-global-assign
  ;(globalThis as unknown as { fetch: typeof fetch }).fetch = fetchMock
})

afterEach(() => {
  vi.restoreAllMocks()
})

function jsonResponse(data: any, ok = true) {
  return Promise.resolve({ ok, status: ok ? 200 : 400, json: async () => data })
}

function mockFetch() {
  fetchMock.mockImplementation((url: string | Request, init?: any) => {
    const u = typeof url === 'string' ? url : (url as Request).url
    if (u.endsWith('/api/pickups') && !(init as any)?.method) {
      return jsonResponse([PICKUP])
    }
    if (u.includes('/api/orders/')) {
      return jsonResponse({ ...ORDER })
    }
    if (u.includes('/api/pickups/') && (init as any)?.method === 'PATCH') {
      return jsonResponse({
        order: { ...ORDER, amount: 170, balanceDue: 55 },
        pickup: PICKUP,
        repriced: { previousAmount: 115, newAmount: 170, balance: 55 },
      })
    }
    return jsonResponse({})
  })
}

describe('agent pickup page (weight entry must not crash the scanner)', () => {
  it('types a weight, marks picked up and shows the server balance message without throwing', async () => {
    mockFetch()
    const { unmount } = render(
      <AgentPickupPage params={Promise.resolve({ id: 'pickup_demo_1' })} />
    )

    await waitFor(() => expect(document.body.textContent).toContain('Pickup CB-1001'))

    // No camera is started on page load; nothing throws on keystrokes.
    const weightInput = screen.getByLabelText(/Actual weight \(kg\)/i) as HTMLInputElement
    fireEvent.change(weightInput, { target: { value: '2.4' } })
    expect(weightInput.value).toBe('2.4')

    const markPickedUp = screen.getByRole('button', { name: /Mark picked up/i })
    fireEvent.click(markPickedUp)

    await waitFor(() => expect(document.body.textContent).toContain('Balance due'))

    expect(document.body.textContent).toContain('Repriced 2.4 kg India')
    unmount()
  })
})
