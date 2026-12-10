import { describe, it, expect, beforeEach } from 'vitest'
import { seedDemoData, getUserByEmail, listRates } from '@/lib/store'

const DEMO_EMAILS = ['customer@example.com', 'agent@example.com', 'admin@example.com']

describe('seedDemoData only adds what is missing', () => {
  beforeEach(() => seedDemoData())

  it('never rewrites an existing demo user\'s createdAt ("Joined" date)', () => {
    const before = DEMO_EMAILS.map((email) => {
      const u = getUserByEmail(email)
      return { email, createdAt: u!.createdAt }
    })

    // Simulate another server start.
    seedDemoData()

    const after = DEMO_EMAILS.map((email) => {
      const u = getUserByEmail(email)
      return { email, createdAt: u!.createdAt }
    })
    expect(after).toEqual(before)
  })

  it('does not rewrite existing rate tiers on re-seed', () => {
    const before = listRates().map((r) => ({
      country: r.destinationCountry, min: r.weightMinKg, max: r.weightMaxKg, updatedAt: r.updatedAt,
    }))

    seedDemoData()

    const after = listRates().map((r) => ({
      country: r.destinationCountry, min: r.weightMinKg, max: r.weightMaxKg, updatedAt: r.updatedAt,
    }))
    expect(after).toEqual(before)
  })
})
