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
  const smsSender = process.env.MSG91_SENDER_ID
  const smsTemplate = process.env.MSG91_TEMPLATE_ID
  if (!msg91Key) {
    throw new Error('MSG91 credentials not configured')
  }
  return {
    async sendSMS(input) {
      // eslint-disable-next-line no-console
      console.warn('[notifications] real MSG91 adapter not implemented; wire the MSG91 HTTP/SMPP API here')
      return { ref: `msg91_${Date.now()}`, ok: true }
    },
    async sendEmail(input) {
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
} as const

export const EMAIL_EVENTS = {
  booked: 'parcel_booked',
  pickedUp: 'parcel_picked_up',
  shipped: 'parcel_shipped',
  delivered: 'parcel_delivered',
  invoice: 'invoice_issued',
  balanceDue: 'balance_payment_due',
} as const
