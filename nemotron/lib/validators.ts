import { z } from 'zod'

export const loginSchema = z.object({
  email: z.string().email('Enter a valid email'),
  password: z.string().min(1, 'Password is required'),
})

export const orderSchema = z.object({
  receiverName: z.string().min(1, 'Receiver name is required'),
  receiverPhone: z.string().min(1, 'Receiver phone is required'),
  receiverAddress: z.string().min(1, 'Receiver address is required'),
  destinationCountry: z.string().min(1, 'Destination country is required'),
  destinationPincode: z.string().optional(),
  weightKg: z.coerce.number().positive('Weight must be greater than 0'),
  items: z.array(z.object({
    description: z.string().min(1),
    weightKg: z.coerce.number().positive(),
    amount: z.coerce.number().nonnegative(),
  })).min(1, 'Add at least one parcel'),
})

export const rateSchema = z.object({
  destinationCountry: z.string().min(1),
  weightMinKg: z.coerce.number().nonnegative(),
  weightMaxKg: z.coerce.number().positive(),
  indiaPostRate: z.coerce.number().nonnegative(),
  margin: z.coerce.number().nonnegative(),
  currency: z.string().min(1),
})

export const pickupUpdateSchema = z.object({
  actualWeightKg: z.coerce.number().nonnegative('Actual weight is required'),
  photoUrl: z.string().optional(),
  status: z.enum(['picked_up', 'handed_to_office']),
})

export const trackingSchema = z.object({
  trackingNumber: z.string().min(1, 'Tracking number is required'),
  trackingCarrier: z.string().min(1, 'Carrier is required'),
  status: z.enum(['shipped', 'delivered']),
})

export const manualPaymentSchema = z.object({
  orderId: z.string().min(1),
  amount: z.coerce.number().positive('Amount must be greater than 0'),
  method: z.enum(['cash', 'bank_transfer']),
  reference: z.string().min(1, 'Reference is required'),
})

export type LoginInput = z.infer<typeof loginSchema>
export type OrderInput = z.infer<typeof orderSchema>
export type RateInput = z.infer<typeof rateSchema>
export type PickupUpdateInput = z.infer<typeof pickupUpdateSchema>
export type TrackingInput = z.infer<typeof trackingSchema>
export type ManualPaymentInput = z.infer<typeof manualPaymentSchema>
