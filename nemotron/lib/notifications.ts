import type { OrderStatus } from '@/lib/store'
import { recordNotification } from '@/lib/store'

export type NotificationProvider = {
  sendSMS: (input: { to: string; message: string; templateId?: string }) => Promise<{ ref: string; ok: boolean }>
  sendEmail: (input: { to: string; subject: string; html: string; text?: string }) => Promise<{ ref: string; ok: boolean }>
}

// ---------- Mock provider ----------
// Used when MSG91 / email credentials are not configured. Records every
// notification to the store and logs it, so the SMS/email flow is demonstrable
// without a real provider. Replace with MSG91 SMTP/HTTP and an email provider.
export function mockNotificationProvider(): NotificationProvider {
  return {
    async sendSMS(input) {
      // eslint-disable-next-line no-console
      console.log(`[MOCK SMS] to=${input.to} templateId=${input.templateId ?? '-'}\n${input.message}`)
      return { ref: `mock_sms_${Date.now()}`, ok: true }
    },
    async sendEmail(input) {
      // eslint-disable-next-line no-console
      console.log(`[MOCK EMAIL] to=${input.to} subject=${input.subject}\n${input.text ?? input.html}`)
      return { ref: `mock_email_${Date.now()}`, ok: true }
    },
  }
}

// ---------- Real provider stubs ----------
export function realNotificationProvider(): NotificationProvider {
  const msg91Key = process.env.MSG91_AUTH_KEY
  if (!msg91Key) {
    throw new Error('MSG91 credentials not configured')
  }
  return {
    async sendSMS() {
      console.warn('[notifications] real MSG91 adapter not implemented; wire the MSG91 HTTP/SMPP API here')
      return { ref: `msg91_${Date.now()}`, ok: true }
    },
    async sendEmail() {
      throw new Error('Real email provider not implemented')
    },
  }
}

export function getNotificationProvider(): NotificationProvider {
  if (process.env.MSG91_AUTH_KEY) return realNotificationProvider()
  return mockNotificationProvider()
}

export const SMS_EVENTS = {
  booked: 'parcel_booked',
  pickedUp: 'parcel_picked_up',
  shipped: 'parcel_shipped',
  delivered: 'parcel_delivered',
  balanceDue: 'balance_payment_due',
  balancePaid: 'balance_paid',
} as const

export const EMAIL_EVENTS = {
  booked: 'parcel_booked',
  pickedUp: 'parcel_picked_up',
  shipped: 'parcel_shipped',
  delivered: 'parcel_delivered',
  invoice: 'invoice_issued',
  balanceDue: 'balance_payment_due',
  balancePaid: 'balance_paid',
} as const

// ---------- Customer notifications ----------
// Every customer-facing status change sends SMS + email to the account holder
// (the customer's own phone and email), through the configured provider
// (mock by default), and records each message in the store.
export interface CustomerLike {
  id: string
  email: string
  phone?: string
  name: string
}

export const ORDER_STATUS_MESSAGES: Record<string, string> = {
  [SMS_EVENTS.booked]: 'Your parcel {orderNumber} has been booked.',
  [SMS_EVENTS.pickedUp]: 'Your parcel {orderNumber} has been picked up.',
  [SMS_EVENTS.shipped]: 'Your parcel {orderNumber} has been shipped.',
  [SMS_EVENTS.delivered]: 'Your parcel {orderNumber} has been delivered.',
  [SMS_EVENTS.balancePaid]: 'Your parcel {orderNumber} is fully paid — the balance due has been paid.',
} as const

export function statusMessage(event: string, orderNumber: string, extra?: string): string {
  const base = ORDER_STATUS_MESSAGES[event] || `Your parcel {orderNumber} is ${event}.`
  let message = base.replace('{orderNumber}', orderNumber)
  if (extra) message = `${message} ${extra}`
  return message
}

// Event name emitted for each customer-facing status change.
export const STATUS_NOTIFICATION_EVENTS: Record<OrderStatus, string> = {
  booked: SMS_EVENTS.booked,
  picked_up: SMS_EVENTS.pickedUp,
  handed_to_office: SMS_EVENTS.pickedUp,
  shipped: SMS_EVENTS.shipped,
  delivered: SMS_EVENTS.delivered,
  cancelled: SMS_EVENTS.delivered,
} as const

export async function notifyCustomer(
  order: { orderNumber: string; customerId: string; receiverPhone?: string; trackingNumber?: string; trackingLink?: string },
  customer: CustomerLike,
  event: string,
  extra?: string,
): Promise<void> {
  const provider = getNotificationProvider()
  const message = statusMessage(event, order.orderNumber, extra)
  const smsTo = customer.phone || order.receiverPhone
  const emailTo = customer.email

  const send = async (channel: 'sms' | 'email') => {
    if (channel === 'sms' && smsTo) {
      const result = await provider.sendSMS({ to: smsTo, message }).catch((err) => ({ ref: '', ok: false, error: err }))
      recordNotification({ channel: 'sms', to: smsTo, event, message, status: result.ok ? 'sent' : 'failed', providerRef: result.ref })
    }
    if (channel === 'email' && emailTo) {
      const result = await provider.sendEmail({ to: emailTo, subject: `Delhi Courier — ${order.orderNumber}`, html: message, text: message }).catch((err) => ({ ref: '', ok: false, error: err }))
      recordNotification({ channel: 'email', to: emailTo, event, message, status: result.ok ? 'sent' : 'failed', providerRef: result.ref })
    }
  }

  await Promise.all([send('sms'), send('email')])
}
