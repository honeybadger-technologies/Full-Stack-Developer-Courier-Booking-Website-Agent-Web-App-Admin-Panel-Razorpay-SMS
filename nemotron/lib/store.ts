import fs from 'fs'
import path from 'path'
import crypto from 'crypto'

export type Role = 'customer' | 'agent' | 'admin'
export type OrderStatus = 'booked' | 'picked_up' | 'handed_to_office' | 'shipped' | 'delivered' | 'cancelled'
export type PaymentStatus = 'pending' | 'paid' | 'partially_paid' | 'refunded' | 'failed'
export type PaymentMethod = 'razorpay' | 'cash' | 'bank_transfer'
export type NotificationChannel = 'sms' | 'email'
export type NotificationStatus = 'sent' | 'queued' | 'failed'

const DATA_DIR = path.join(process.env.CB_DATA_DIR || process.cwd(), 'data')
const STORE_FILE = path.join(DATA_DIR, 'courier.json')

function now(): string {
  return new Date().toISOString()
}

function id(prefix: string): string {
  return `${prefix}_${Date.now()}_${crypto.randomBytes(4).toString('hex')}`
}

export interface User {
  id: string
  email: string
  passwordHash: string
  name: string
  role: Role
  phone?: string
  createdAt: string
}

export interface OrderItem {
  id: string
  description: string
  weightKg: number
  amount: number
}

export interface Order {
  id: string
  orderNumber: string
  customerId: string
  status: OrderStatus
  receiverName: string
  receiverPhone: string
  receiverAddress: string
  destinationCountry: string
  destinationPincode?: string
  weightKg: number
  chargedWeightKg: number
  actualWeightKg?: number
  items: OrderItem[]
  amount: number
  currency: string
  margin: number
  indiaPostRate: number
  paymentStatus: PaymentStatus
  paymentMethod?: PaymentMethod
  razorpayOrderId?: string
  razorpayPaymentId?: string
  trackingNumber?: string
  trackingLink?: string
  trackingCarrier?: string
  pickupScheduledAt?: string
  pickedUpAt?: string
  handedToOfficeAt?: string
  shippedAt?: string
  deliveredAt?: string
  agentId?: string
  photoUrl?: string
  balanceDue?: number
  creditDue?: number
  statusHistory?: { status: OrderStatus; at: string; by?: string }[]
  createdAt: string
  updatedAt: string
}

export interface Payment {
  id: string
  orderId: string
  amount: number
  method: PaymentMethod
  status: PaymentStatus
  reference?: string   // razorpay payment id or manual reference
  recordedBy?: string  // admin user id for cash/bank
  createdAt: string
}

export interface Notification {
  id: string
  channel: NotificationChannel
  to: string
  event: string
  message: string
  status: NotificationStatus
  providerRef?: string
  createdAt: string
}

export interface Rate {
  id: string
  destinationCountry: string
  weightMinKg: number
  weightMaxKg: number
  indiaPostRate: number
  margin: number
  currency: string
  updatedAt: string
}

export interface Setting {
  key: string
  value: string
}

export interface Pickup {
  id: string
  orderId: string
  agentId?: string
  status: 'scheduled' | 'picked_up' | 'handed_to_office' | 'completed'
  actualWeightKg?: number
  photoUrl?: string
  scannedAt?: string
  updatedAt: string
}

export interface StoreData {
  users: User[]
  orders: Order[]
  payments: Payment[]
  notifications: Notification[]
  rates: Rate[]
  settings: Setting[]
  pickups: Pickup[]
}

const DEFAULT_STORE: StoreData = {
  users: [],
  orders: [],
  payments: [],
  notifications: [],
  rates: [],
  settings: [],
  pickups: [],
}

function ensureDir(): void {
  if (!fs.existsSync(DATA_DIR)) fs.mkdirSync(DATA_DIR, { recursive: true })
}

function readStore(): StoreData {
  ensureDir()
  if (!fs.existsSync(STORE_FILE)) return { ...DEFAULT_STORE }
  try {
    const raw = fs.readFileSync(STORE_FILE, 'utf8')
    const parsed = JSON.parse(raw) as Partial<StoreData>
    return {
      users: parsed.users ?? [],
      orders: parsed.orders ?? [],
      payments: parsed.payments ?? [],
      notifications: parsed.notifications ?? [],
      rates: parsed.rates ?? [],
      settings: parsed.settings ?? [],
      pickups: parsed.pickups ?? [],
    }
  } catch {
    return { ...DEFAULT_STORE }
  }
}

function writeStore(data: StoreData): void {
  ensureDir()
  fs.writeFileSync(STORE_FILE, JSON.stringify(data, null, 2), 'utf8')
}

function hashPassword(password: string): string {
  return crypto.createHash('sha256').update(password).digest('hex')
}

export function verifyPassword(password: string, hash: string): boolean {
  return hashPassword(password) === hash
}

// ---------- Singleton repository ----------
let cached: StoreData | null = null

function data(): StoreData {
  if (!cached) {
    cached = readStore()
    seedDemoData() // idempotent: completes the seed on existing stores too
  }
  return cached
}

function persist(next: (d: StoreData) => void): void {
  const d = data()
  next(d)
  writeStore(d)
  cached = d
}

// Users
export function getUserByEmail(email: string): User | undefined {
  return data().users.find((u) => u.email.toLowerCase() === email.toLowerCase())
}

export function getUser(id: string): User | undefined {
  return data().users.find((u) => u.id === id)
}

export function listUsers(): Omit<User, 'passwordHash'>[] {
  return data().users.map((u) => ({
    id: u.id,
    email: u.email,
    name: u.name,
    role: u.role,
    phone: u.phone,
    createdAt: u.createdAt,
  }))
}

export function createUser(input: {
  email: string; password: string; name: string; role: Role; phone?: string
}): User {
  const user: User = {
    id: id('user'),
    email: input.email.toLowerCase(),
    passwordHash: hashPassword(input.password),
    name: input.name,
    role: input.role,
    phone: input.phone,
    createdAt: now(),
  }
  persist((d) => d.users.push(user))
  return user
}

// Orders
export function getOrder(orderId: string): Order | undefined {
  return data().orders.find((o) => o.id === orderId || o.orderNumber === orderId)
}

export function listOrders(filters?: {
  customerId?: string; agentId?: string; status?: OrderStatus;
}): Order[] {
  let orders = [...data().orders]
  if (filters?.customerId) orders = orders.filter((o) => o.customerId === filters.customerId)
  if (filters?.agentId) orders = orders.filter((o) => o.agentId === filters.agentId)
  if (filters?.status) orders = orders.filter((o) => o.status === filters.status)
  return orders.sort((a, b) => (b.updatedAt || b.createdAt).localeCompare(a.updatedAt || a.createdAt))
}

export function createOrder(input: {
  customerId: string; receiverName: string; receiverPhone: string;
  receiverAddress: string; destinationCountry: string; destinationPincode?: string;
  weightKg: number; chargedWeightKg: number; items: { description: string; weightKg: number; amount: number }[];
  amount: number; currency: string; margin: number; indiaPostRate: number;
  pickupScheduledAt?: string;
}): Order {
  const orderNumber = `CB-${String(Math.floor(1000 + Math.random() * 9000))}`
  const order: Order = {
    id: id('order'),
    orderNumber,
    customerId: input.customerId,
    status: 'booked',
    statusHistory: [{ status: 'booked', at: now() }],
    receiverName: input.receiverName,
    receiverPhone: input.receiverPhone,
    receiverAddress: input.receiverAddress,
    destinationCountry: input.destinationCountry,
    destinationPincode: input.destinationPincode,
    weightKg: input.weightKg,
    chargedWeightKg: input.chargedWeightKg,
    items: input.items.map((it, i) => ({ id: `item_${i}`, ...it })),
    amount: input.amount,
    currency: input.currency,
    margin: input.margin,
    indiaPostRate: input.indiaPostRate,
    paymentStatus: 'pending',
    createdAt: now(),
    updatedAt: now(),
    pickupScheduledAt: input.pickupScheduledAt,
  }
  persist((d) => d.orders.push(order))
  return order
}

export function updateOrder(orderId: string, patch: Partial<Order>): Order | undefined {
  let result: Order | undefined
  persist((d) => {
    const idx = d.orders.findIndex((o) => o.id === orderId || o.orderNumber === orderId)
    if (idx === -1) return
    const existing = d.orders[idx]
    const merged = { ...existing, ...patch, updatedAt: now() } as Order
    if (patch.status !== undefined && patch.status !== existing.status) {
      merged.statusHistory = [
        ...(existing.statusHistory ?? []),
        { status: patch.status, at: now() },
      ]
    }
    d.orders[idx] = merged
    result = merged
  })
  return result
}

// Payments
export function createPayment(input: {
  orderId: string; amount: number; method: PaymentMethod; status: PaymentStatus;
  reference?: string; recordedBy?: string;
}): Payment {
  const payment: Payment = {
    id: id('pay'),
    orderId: input.orderId,
    amount: input.amount,
    method: input.method,
    status: input.status,
    reference: input.reference,
    recordedBy: input.recordedBy,
    createdAt: now(),
  }
  persist((d) => d.payments.push(payment))
  return payment
}

export function listPayments(orderId?: string): Payment[] {
  const payments = [...data().payments]
  if (orderId) return payments.filter((p) => p.orderId === orderId)
  return payments.sort((a, b) => b.createdAt.localeCompare(a.createdAt))
}

// Notifications
export function recordNotification(input: {
  channel: NotificationChannel; to: string; event: string; message: string;
  status: NotificationStatus; providerRef?: string;
}): Notification {
  const n: Notification = {
    id: id('notif'),
    channel: input.channel, to: input.to, event: input.event,
    message: input.message, status: input.status, providerRef: input.providerRef,
    createdAt: now(),
  }
  persist((d) => d.notifications.push(n))
  return n
}

export function listNotifications(limit = 100): Notification[] {
  return [...data().notifications]
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
    .slice(0, limit)
}

// Rates
export function listRates(): Rate[] {
  return [...data().rates].sort((a, b) =>
    a.destinationCountry.localeCompare(b.destinationCountry) || a.weightMinKg - b.weightMinKg
  )
}

export function setRate(input: {
  destinationCountry: string; weightMinKg: number; weightMaxKg: number;
  indiaPostRate: number; margin: number; currency: string;
}): Rate {
  let result: Rate | undefined
  persist((d) => {
    const idx = d.rates.findIndex(
      (r) => r.destinationCountry === input.destinationCountry &&
        r.weightMinKg === input.weightMinKg && r.weightMaxKg === input.weightMaxKg
    )
    const rate: Rate = {
      id: idx === -1 ? id('rate') : d.rates[idx].id,
      destinationCountry: input.destinationCountry,
      weightMinKg: input.weightMinKg,
      weightMaxKg: input.weightMaxKg,
      indiaPostRate: input.indiaPostRate,
      margin: input.margin,
      currency: input.currency,
      updatedAt: now(),
    }
    if (idx === -1) d.rates.push(rate)
    else d.rates[idx] = rate
    result = rate
  })
  return result!
}

export function findRate(destinationCountry: string, weightKg: number): Rate | undefined {
  return data().rates.find(
    (r) => r.destinationCountry === destinationCountry &&
      weightKg >= r.weightMinKg && weightKg < r.weightMaxKg
  )
}

// Settings
export function getSetting(key: string): string | undefined {
  return data().settings.find((s) => s.key === key)?.value
}

export function setSetting(key: string, value: string): void {
  persist((d) => {
    const idx = d.settings.findIndex((s) => s.key === key)
    if (idx === -1) d.settings.push({ key, value })
    else d.settings[idx] = { key, value }
  })
}

// Pickups
export function createPickup(input: {
  orderId: string; agentId?: string;
}): Pickup {
  const pickup: Pickup = {
    id: id('pickup'), orderId: input.orderId, agentId: input.agentId,
    status: 'scheduled', updatedAt: now(),
  }
  persist((d) => d.pickups.push(pickup))
  return pickup
}

export function getPickup(pickupId: string): Pickup | undefined {
  return data().pickups.find((p) => p.id === pickupId)
}

export function listPickups(filters?: { agentId?: string; status?: string }): Pickup[] {
  let pickups = [...data().pickups]
  if (filters?.agentId) pickups = pickups.filter((p) => p.agentId === filters.agentId)
  if (filters?.status) pickups = pickups.filter((p) => p.status === filters.status)
  return pickups.sort((a, b) => b.updatedAt.localeCompare(a.updatedAt))
}

export function updatePickup(pickupId: string, patch: Partial<Pickup>): Pickup | undefined {
  let result: Pickup | undefined
  persist((d) => {
    const idx = d.pickups.findIndex((p) => p.id === pickupId)
    if (idx === -1) return
    d.pickups[idx] = { ...d.pickups[idx], ...patch, updatedAt: now() }
    result = d.pickups[idx]
  })
  return result
}

const SEED_RATES: Rate[] = [
  { id: 'rate_1', destinationCountry: 'India', weightMinKg: 0, weightMaxKg: 0.5, indiaPostRate: 40, margin: 20, currency: 'INR', updatedAt: now() },
  { id: 'rate_2', destinationCountry: 'India', weightMinKg: 0.5, weightMaxKg: 1, indiaPostRate: 60, margin: 20, currency: 'INR', updatedAt: now() },
  { id: 'rate_3', destinationCountry: 'India', weightMinKg: 1, weightMaxKg: 2, indiaPostRate: 95, margin: 20, currency: 'INR', updatedAt: now() },
  { id: 'rate_4', destinationCountry: 'USA', weightMinKg: 0, weightMaxKg: 0.5, indiaPostRate: 700, margin: 150, currency: 'INR', updatedAt: now() },
  { id: 'rate_5', destinationCountry: 'USA', weightMinKg: 0.5, weightMaxKg: 1, indiaPostRate: 1100, margin: 150, currency: 'INR', updatedAt: now() },
  { id: 'rate_6', destinationCountry: 'UK', weightMinKg: 0, weightMaxKg: 0.5, indiaPostRate: 650, margin: 150, currency: 'INR', updatedAt: now() },
  { id: 'rate_7', destinationCountry: 'UK', weightMinKg: 0.5, weightMaxKg: 1, indiaPostRate: 1050, margin: 150, currency: 'INR', updatedAt: now() },
  { id: 'rate_8', destinationCountry: 'Australia', weightMinKg: 0, weightMaxKg: 0.5, indiaPostRate: 900, margin: 150, currency: 'INR', updatedAt: now() },
  { id: 'rate_9', destinationCountry: 'Australia', weightMinKg: 0.5, weightMaxKg: 1, indiaPostRate: 1400, margin: 150, currency: 'INR', updatedAt: now() },
  { id: 'rate_10', destinationCountry: 'India', weightMinKg: 2, weightMaxKg: 5, indiaPostRate: 140, margin: 30, currency: 'INR', updatedAt: now() },
  { id: 'rate_11', destinationCountry: 'USA', weightMinKg: 1, weightMaxKg: 2, indiaPostRate: 1600, margin: 150, currency: 'INR', updatedAt: now() },
  { id: 'rate_12', destinationCountry: 'USA', weightMinKg: 2, weightMaxKg: 5, indiaPostRate: 2200, margin: 150, currency: 'INR', updatedAt: now() },
  { id: 'rate_13', destinationCountry: 'UK', weightMinKg: 1, weightMaxKg: 2, indiaPostRate: 1450, margin: 150, currency: 'INR', updatedAt: now() },
  { id: 'rate_14', destinationCountry: 'UK', weightMinKg: 2, weightMaxKg: 5, indiaPostRate: 2100, margin: 150, currency: 'INR', updatedAt: now() },
  { id: 'rate_15', destinationCountry: 'Australia', weightMinKg: 1, weightMaxKg: 2, indiaPostRate: 1900, margin: 150, currency: 'INR', updatedAt: now() },
  { id: 'rate_16', destinationCountry: 'Australia', weightMinKg: 2, weightMaxKg: 5, indiaPostRate: 2800, margin: 150, currency: 'INR', updatedAt: now() },
  { id: 'rate_17', destinationCountry: 'Germany', weightMinKg: 0, weightMaxKg: 0.5, indiaPostRate: 1200, margin: 150, currency: 'INR', updatedAt: now() },
  { id: 'rate_18', destinationCountry: 'Germany', weightMinKg: 0.5, weightMaxKg: 1, indiaPostRate: 1700, margin: 150, currency: 'INR', updatedAt: now() },
  { id: 'rate_19', destinationCountry: 'Germany', weightMinKg: 1, weightMaxKg: 2, indiaPostRate: 2300, margin: 150, currency: 'INR', updatedAt: now() },
  { id: 'rate_20', destinationCountry: 'Germany', weightMinKg: 2, weightMaxKg: 5, indiaPostRate: 3200, margin: 150, currency: 'INR', updatedAt: now() },
  { id: 'rate_21', destinationCountry: 'Canada', weightMinKg: 0, weightMaxKg: 0.5, indiaPostRate: 1100, margin: 150, currency: 'INR', updatedAt: now() },
  { id: 'rate_22', destinationCountry: 'Canada', weightMinKg: 0.5, weightMaxKg: 1, indiaPostRate: 1600, margin: 150, currency: 'INR', updatedAt: now() },
  { id: 'rate_23', destinationCountry: 'Canada', weightMinKg: 1, weightMaxKg: 2, indiaPostRate: 2200, margin: 150, currency: 'INR', updatedAt: now() },
  { id: 'rate_24', destinationCountry: 'Canada', weightMinKg: 2, weightMaxKg: 5, indiaPostRate: 3000, margin: 150, currency: 'INR', updatedAt: now() },
  { id: 'rate_25', destinationCountry: 'UAE', weightMinKg: 0, weightMaxKg: 0.5, indiaPostRate: 900, margin: 150, currency: 'INR', updatedAt: now() },
  { id: 'rate_26', destinationCountry: 'UAE', weightMinKg: 0.5, weightMaxKg: 1, indiaPostRate: 1400, margin: 150, currency: 'INR', updatedAt: now() },
  { id: 'rate_27', destinationCountry: 'UAE', weightMinKg: 1, weightMaxKg: 2, indiaPostRate: 2000, margin: 150, currency: 'INR', updatedAt: now() },
  { id: 'rate_28', destinationCountry: 'UAE', weightMinKg: 2, weightMaxKg: 5, indiaPostRate: 2700, margin: 150, currency: 'INR', updatedAt: now() },
  { id: 'rate_29', destinationCountry: 'Singapore', weightMinKg: 0, weightMaxKg: 0.5, indiaPostRate: 950, margin: 150, currency: 'INR', updatedAt: now() },
  { id: 'rate_30', destinationCountry: 'Singapore', weightMinKg: 0.5, weightMaxKg: 1, indiaPostRate: 1450, margin: 150, currency: 'INR', updatedAt: now() },
  { id: 'rate_31', destinationCountry: 'Singapore', weightMinKg: 1, weightMaxKg: 2, indiaPostRate: 2050, margin: 150, currency: 'INR', updatedAt: now() },
  { id: 'rate_32', destinationCountry: 'Singapore', weightMinKg: 2, weightMaxKg: 5, indiaPostRate: 2750, margin: 150, currency: 'INR', updatedAt: now() },
]

// ---------- Seed demo data ----------
export function seedDemoData(): void {
  const d = data()
  // Add only the demo users that are missing; never rewrite an existing record
  // (so the "Joined" date stays stable across server restarts).
  const hash = hashPassword('password')
  const DEMO_USERS: User[] = [
    { id: 'user_customer_1', email: 'customer@example.com', passwordHash: hash, name: 'Priya Sharma', role: 'customer', phone: '+91 98765 43210', createdAt: now() },
    { id: 'user_agent_1', email: 'agent@example.com', passwordHash: hash, name: 'Rajesh Kumar', role: 'agent', phone: '+91 91234 56780', createdAt: now() },
    { id: 'user_admin_1', email: 'admin@example.com', passwordHash: hash, name: 'Admin User', role: 'admin', phone: '+91 91234 56781', createdAt: now() },
  ]
  for (const u of DEMO_USERS) {
    if (!d.users.some((existing) => existing.email.toLowerCase() === u.email.toLowerCase())) {
      d.users.push(u)
    }
  }

  // Seed only the rate tiers that are missing. Existing tiers are never
  // rewritten (so admin rate changes and a demo user's "joined" date survive
  // every server start). One source of truth for every country dropdown.
  for (const rate of SEED_RATES) {
    const exists = d.rates.some(
      (r) =>
        r.destinationCountry === rate.destinationCountry &&
        r.weightMinKg === rate.weightMinKg &&
        r.weightMaxKg === rate.weightMaxKg
    )
    if (!exists) {
      setRate({
        destinationCountry: rate.destinationCountry,
        weightMinKg: rate.weightMinKg,
        weightMaxKg: rate.weightMaxKg,
        indiaPostRate: rate.indiaPostRate,
        margin: rate.margin,
        currency: rate.currency,
      })
    }
  }

  const SEED_SETTINGS: Setting[] = [
    { key: 'brand_name', value: 'Delhi Courier' },
    { key: 'brand_tagline', value: 'Branded international courier booking' },
    { key: 'gst_number', value: '07AABCU1234R1ZP' },
    { key: 'gst_rate', value: '18' },
    { key: 'sac_code', value: '996811' },
    { key: 'admin_office_address', value: 'India Post Booking Office, Connaught Place, New Delhi, Delhi 110001' },
    { key: 'razorpay_mode', value: 'test' },
    { key: 'sms_provider', value: 'mock (MSG91)' },
    { key: 'email_provider', value: 'mock' },
  ]
  for (const setting of SEED_SETTINGS) {
    if (!d.settings.find((s) => s.key === setting.key)) d.settings.push(setting)
  }

  // Demo order + assigned pickup so the agent flow is demonstrable out of the box.
  if (!d.orders.some((o) => o.orderNumber === 'CB-1001')) {
    const demoOrder: Order = {
      id: 'order_demo_1',
      orderNumber: 'CB-1001',
      customerId: 'user_customer_1',
      status: 'booked',
      receiverName: 'Amit Verma',
      receiverPhone: '+91 98765 00001',
      receiverAddress: '42, Karol Bagh, New Delhi, Delhi 110005',
      destinationCountry: 'India',
      weightKg: 1,
      chargedWeightKg: 1,
      actualWeightKg: undefined,
      items: [{ id: 'item_1', description: 'Documents', weightKg: 1, amount: 290 }],
      amount: 290,
      currency: 'INR',
      margin: 20,
      indiaPostRate: 95,
      paymentStatus: 'paid',
      statusHistory: [{ status: 'booked', at: now() }],
      createdAt: now(),
      updatedAt: now(),
      pickupScheduledAt: new Date(Date.now() + 86400000).toISOString(),
    }
    d.orders.push(demoOrder)
    createPayment({ orderId: demoOrder.id, amount: demoOrder.amount, method: 'razorpay', status: 'paid', reference: 'pay_demo_1' })
    d.pickups.push({
      id: 'pickup_demo_1',
      orderId: demoOrder.id,
      agentId: 'user_agent_1',
      status: 'scheduled',
      updatedAt: now(),
    })
  }

  // Backfill status history for orders seeded before this field existed.
  let backfilled = false
  for (const order of d.orders) {
    if (!order.statusHistory?.length) {
      order.statusHistory = [{ status: order.status, at: order.createdAt }]
      backfilled = true
    }
  }

  // One key for every payment: the order id. Older payments that were
  // recorded against an order number (e.g. CB-3638) are migrated to the
  // order id so reconciliation matches a single key everywhere.
  const orderById = new Map(d.orders.map((o) => [o.id, o]))
  let migrated = false
  for (const payment of d.payments) {
    if (orderById.has(payment.orderId)) continue
    const byNumber = d.orders.find((o) => o.orderNumber === payment.orderId)
    if (byNumber) {
      payment.orderId = byNumber.id
      migrated = true
    }
  }

  if (backfilled || migrated) writeStore(d)
  else cached = d
}
