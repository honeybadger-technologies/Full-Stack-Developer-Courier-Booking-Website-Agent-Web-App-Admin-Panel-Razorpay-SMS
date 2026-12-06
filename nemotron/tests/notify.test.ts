import { describe, it, expect } from 'vitest'
import {
  buildNotificationPlan,
  buildBalancePaymentSms,
  isDltCompliant,
  type Notification,
  type NotificationEvent,
} from '../lib/notify'

describe('buildNotificationPlan', () => {
  it('creates SMS and email notifications for all four events', () => {
    const plan = buildNotificationPlan('ORD-001', '+919876543210', 'customer@example.com')

    expect(plan.orderId).toBe('ORD-001')
    expect(plan.notifications).toHaveLength(8) // 4 events * 2 channels

    const sms = plan.notifications.filter((n) => n.channel === 'sms')
    const email = plan.notifications.filter((n) => n.channel === 'email')
    expect(sms).toHaveLength(4)
    expect(email).toHaveLength(4)

    const events = plan.notifications.map((n) => n.event)
    expect(events).toEqual(['booked', 'booked', 'picked_up', 'picked_up', 'shipped', 'shipped', 'delivered', 'delivered'])

    // SMS goes to phone, email goes to email
    expect(sms.every((n) => n.to === '+919876543210')).toBe(true)
    expect(email.every((n) => n.to === 'customer@example.com')).toBe(true)
  })

  it('uses DLT-registered template IDs for SMS', () => {
    const plan = buildNotificationPlan('ORD-001', '+919876543210', 'customer@example.com')
    const sms = plan.notifications.filter((n) => n.channel === 'sms') as Notification[]

    expect(sms[0].templateId).toBe('HB_SMS_BOOKED_001')
    expect(sms[1].templateId).toBe('HB_SMS_PICKED_UP_002')
    expect(sms[2].templateId).toBe('HB_SMS_SHIPPED_003')
    expect(sms[3].templateId).toBe('HB_SMS_DELIVERED_004')
  })

  it('sets scheduledAt to an ISO timestamp', () => {
    const plan = buildNotificationPlan('ORD-001', '+919876543210', 'customer@example.com')
    expect(() => new Date(plan.notifications[0].scheduledAt).toISOString()).not.toThrow()
  })
})

describe('buildBalancePaymentSms', () => {
  it('creates an SMS with balance amount and payment link', () => {
    const sms = buildBalancePaymentSms('+919876543210', 'ORD-001', 53100, 'https://rzp.io/i/v1_TEST')

    expect(sms.channel).toBe('sms')
    expect(sms.to).toBe('+919876543210')
    expect(sms.templateId).toBe('HB_SMS_BALANCE_PAY_005')
    expect(sms.body).toContain('ORD-001')
    expect(sms.body).toContain('₹531.00')
    expect(sms.body).toContain('https://rzp.io/i/v1_TEST')
  })
})

describe('isDltCompliant', () => {
  it('returns true for HB_SMS_ prefixed template IDs', () => {
    expect(isDltCompliant('HB_SMS_BOOKED_001')).toBe(true)
    expect(isDltCompliant('HB_SMS_BALANCE_PAY_005')).toBe(true)
  })

  it('returns false for non-HB_SMS_ template IDs', () => {
    expect(isDltCompliant('OTHER_TEMPLATE_001')).toBe(false)
    expect(isDltCompliant('')).toBe(false)
  })
})
