// Notification plan builder — SMS + email at booked, picked_up, shipped, delivered.
// SMS is DLT-compliant (MSG91-style placeholder template IDs). Test/sandbox mode only.

export type NotificationChannel = 'sms' | 'email'
export type NotificationEvent = 'booked' | 'picked_up' | 'shipped' | 'delivered'

export interface Notification {
  event: NotificationEvent
  channel: NotificationChannel
  to: string                    // phone number (E.164) or email address
  templateId: string            // DLT-registered template ID (placeholder in sandbox)
  body: string                  // message text / email subject+body
  scheduledAt: string           // ISO timestamp
}

export interface NotificationPlan {
  orderId: string
  notifications: Notification[]
}

// DLT-compliant SMS templates (placeholders — real template IDs come from MSG91 dashboard)
const SMS_TEMPLATES: Record<NotificationEvent, string> = {
  booked:   'HB_SMS_BOOKED_001',
  picked_up: 'HB_SMS_PICKED_UP_002',
  shipped:  'HB_SMS_SHIPPED_003',
  delivered: 'HB_SMS_DELIVERED_004',
}

const EMAIL_SUBJECTS: Record<NotificationEvent, string> = {
  booked:   'Your courier booking is confirmed',
  picked_up: 'Your parcel has been picked up',
  shipped:  'Your parcel is on its way',
  delivered: 'Your parcel has been delivered',
}

export function buildNotificationPlan(
  orderId: string,
  customerPhone: string,
  customerEmail: string,
): NotificationPlan {
  const now = new Date().toISOString()
  const events: NotificationEvent[] = ['booked', 'picked_up', 'shipped', 'delivered']

  const notifications: Notification[] = events.flatMap((event) => [
    {
      event,
      channel: 'sms',
      to: customerPhone,
      templateId: SMS_TEMPLATES[event],
      body: smsBody(event),
      scheduledAt: now,
    },
    {
      event,
      channel: 'email',
      to: customerEmail,
      templateId: `HB_EMAIL_${event.toUpperCase()}_001`,
      body: emailBody(event),
      scheduledAt: now,
    },
  ])

  return { orderId, notifications }
}

function smsBody(event: NotificationEvent): string {
  switch (event) {
    case 'booked':
      return 'Your courier booking is confirmed. Track your parcel at our tracking page.'
    case 'picked_up':
      return 'Your parcel has been picked up by our agent and is on its way to the office.'
    case 'shipped':
      return 'Your parcel has been shipped via our delivery partner. Tracking link coming soon.'
    case 'delivered':
      return 'Your parcel has been delivered. Thank you for choosing us!'
    default:
      return 'Update on your courier booking.'
  }
}

function emailBody(event: NotificationEvent): string {
  switch (event) {
    case 'booked':
      return 'Thank you for booking with us. Your order is confirmed and will be picked up shortly.'
    case 'picked_up':
      return 'Good news — your parcel has been picked up by our agent.'
    case 'shipped':
      return 'Your parcel is in transit to its destination.'
    case 'delivered':
      return 'Your parcel has been delivered successfully.'
    default:
      return 'There is an update on your courier booking.'
  }
}

// Balance payment SMS — sent when actual weight differs from quoted weight.
// Contains a Razorpay payment link (sandbox/test mode).
export function buildBalancePaymentSms(
  phone: string,
  orderId: string,
  balancePaise: number,
  paymentLink: string,
): Notification {
  return {
    event: 'picked_up',
    channel: 'sms',
    to: phone,
    templateId: 'HB_SMS_BALANCE_PAY_005',
    body: `Your parcel (${orderId}) weighs more than quoted. Please pay the balance of ₹${Math.floor(balancePaise / 100)}.${(balancePaise % 100).toString().padStart(2, '0')} here: ${paymentLink}`,
    scheduledAt: new Date().toISOString(),
  }
}

export function isDltCompliant(templateId: string): boolean {
  // In production every SMS template ID must be registered with DLT.
  // Placeholders are acceptable in sandbox/test mode.
  return templateId.startsWith('HB_SMS_')
}
