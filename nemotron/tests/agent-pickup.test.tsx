// jsdom globals (document, window, ...) must be set before testing-library binds them.
import './setup-jsdom'

import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest'
import { render, screen, within, fireEvent, waitFor, act } from '@testing-library/react'

// The decoder callback the (mocked) scanner hands to Html5Qrcode.start(), captured
// so tests can simulate a decoded QR code.
let capturedDecode: ((text: string) => void) | null = null
// Every router instance shares this one push mock, so assertions on navigation
// don't depend on which render the click handler closed over.
let pushMock: ReturnType<typeof vi.fn> = vi.fn()

vi.mock('html5-qrcode', () => {
  const Html5Qrcode = vi.fn().mockImplementation(() => ({
    start: vi.fn((_camera: unknown, _config: unknown, onDecode: (text: string) => void) => {
      capturedDecode = onDecode
      return Promise.resolve()
    }),
    stop: vi.fn().mockResolvedValue(undefined),
    clear: vi.fn(),
  })) as any
  Html5Qrcode.getCameras = vi.fn().mockResolvedValue([{ id: 'cam1', label: 'back camera' }])
  return { Html5Qrcode }
})

vi.mock('next/navigation', () => ({
  useRouter: vi.fn(() => ({ push: pushMock, refresh: vi.fn(), prefetch: vi.fn() })),
  usePathname: vi.fn(() => '/agent/pickup/pickup_demo_1'),
  useSearchParams: vi.fn(() => new URLSearchParams()),
}))

import AgentPickupPage from '@/app/agent/pickup/[id]/page'
import { Html5Qrcode } from 'html5-qrcode'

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
  pushMock.mockClear()
  capturedDecode = null
  // eslint-disable-next-line no-global-assign
  ;(globalThis as unknown as { fetch: typeof fetch }).fetch = fetchMock
})

afterEach(() => {
  vi.restoreAllMocks()
})

function jsonResponse(data: any, ok = true) {
  let read = false
  // A real Response body can only be read once; mirror that so the openOrder
  // double-read bug (calling json() twice) throws under the mock too.
  return Promise.resolve({
    ok,
    status: ok ? 200 : 400,
    json: async () => {
      if (read) throw new Error('Body has already been read.')
      read = true
      return data
    },
  })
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

// Mocks /api/pickups with two pickups (the current one and another order's).
function mockTwoPickups() {
  fetchMock.mockImplementation((url: string | Request, init?: any) => {
    const u = typeof url === 'string' ? url : (url as Request).url
    if (u.endsWith('/api/pickups') && !(init as any)?.method) {
      return jsonResponse([PICKUP, PICKUP_2])
    }
    if (u.includes('/api/orders/')) {
      return jsonResponse({ ...ORDER })
    }
    return jsonResponse({})
  })
}

const ORDER_2 = {
  id: 'order_demo_2',
  orderNumber: 'CB-1002',
  customerId: 'user_customer_2',
  receiverName: 'Fatima Al-Sayed',
  receiverPhone: '+971 50 123 4567',
  receiverAddress: 'Al Barsha, Dubai, UAE',
  destinationCountry: 'UAE',
  weightKg: 2,
  chargedWeightKg: 2,
  amount: 220,
  currency: 'AED',
  margin: 20,
  indiaPostRate: 0,
  paymentStatus: 'pending',
} as const

const PICKUP_2 = { id: 'pickup_demo_2', orderId: 'order_demo_2', agentId: 'user_agent_1', order: ORDER_2 }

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

describe('agent pickup page (opening a different order)', () => {
  const navTarget = '/agent/pickup/pickup_demo_2'

  beforeEach(() => {
    mockTwoPickups()
    // The file-level afterEach runs vi.restoreAllMocks(), which wipes the
    // scanner mock's vi.fn implementation between tests, so mounts in these
    // tests would otherwise throw. Re-install it for this describe.
    const mock = Html5Qrcode as any
    mock.mockImplementation(() => ({
      start: vi.fn((_camera: unknown, _config: unknown, onDecode: (text: string) => void) => {
        capturedDecode = onDecode
        return Promise.resolve()
      }),
      stop: vi.fn().mockResolvedValue(undefined),
      clear: vi.fn(),
    }))
    mock.getCameras = vi.fn().mockResolvedValue([{ id: 'cam1', label: 'back camera' }])
  })

  it('navigates to the other order when its order number is searched', async () => {
    const { container, unmount } = render(
      <AgentPickupPage params={Promise.resolve({ id: 'pickup_demo_1' })} />
    )

    try {
      await waitFor(() => expect(document.body.textContent).toContain('Pickup CB-1001'))

      const input = within(container).getByLabelText(/order ID \/ name \/ phone/i) as HTMLInputElement
      fireEvent.change(input, { target: { value: 'CB-1002' } })
      fireEvent.click(within(container).getByRole('button', { name: /Search/i }))

      await waitFor(() =>
        expect(pushMock.mock.calls.some((args) => args[0] === navTarget)).toBe(true)
      )
      expect(pushMock).toHaveBeenCalledWith(navTarget)
    } finally {
      unmount()
    }
  })

  it('navigates to the other order when the scanner decodes its QR code', async () => {
    const { container, unmount } = render(
      <AgentPickupPage params={Promise.resolve({ id: 'pickup_demo_1' })} />
    )

    try {
      await waitFor(() => expect(document.body.textContent).toContain('Pickup CB-1001'))

      fireEvent.click(within(container).getByRole('button', { name: /Scan sticker/i }))

      await waitFor(() => expect(capturedDecode).not.toBeNull())

      act(() => {
        capturedDecode!('CB-1002')
      })

      await waitFor(() =>
        expect(pushMock.mock.calls.some((args) => args[0] === navTarget)).toBe(true)
      )
      expect(pushMock).toHaveBeenCalledWith(navTarget)
    } finally {
      unmount()
    }
  })
})
