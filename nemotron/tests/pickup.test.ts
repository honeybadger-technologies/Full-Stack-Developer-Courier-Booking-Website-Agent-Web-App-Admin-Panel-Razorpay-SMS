import { describe, it, expect } from 'vitest';
import { createOrder, transitionOrder } from '../lib/orders';

describe('POST /api/pickup scheduling logic', () => {
  it('transitions order from quoted to booked when pickup is scheduled', () => {
    const order = createOrder({
      id: 'ORD-PICKUP-001',
      customerId: 'CUST-001',
      parcels: [{ weightKg: 1.0, qrCode: 'QR-001' }],
      destinationCountry: 'IN',
      marginPaise: 5000,
    });

    expect(order.status).toBe('quoted');

    const result = transitionOrder(order, 'booked');
    expect(result.order.status).toBe('booked');
  });

  it('rejects illegal transition from delivered back to booked', () => {
    const order = createOrder({
      id: 'ORD-PICKUP-002',
      customerId: 'CUST-001',
      parcels: [{ weightKg: 1.0, qrCode: 'QR-001' }],
      destinationCountry: 'IN',
      marginPaise: 5000,
    });

    // Advance to delivered
    let current = order;
    for (const status of ['booked', 'picked_up', 'shipped', 'delivered'] as const) {
      current = transitionOrder(current, status).order;
    }

    expect(() => transitionOrder(current, 'booked')).toThrow('Illegal transition');
  });
});
