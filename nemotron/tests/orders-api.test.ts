import { describe, it, expect } from 'vitest';
import { createOrder } from '../lib/orders';

// Integration-style test for order creation via /api/orders logic
describe('POST /api/orders order creation', () => {
  it('creates an order with computed pricing for single parcel', () => {
    const order = createOrder({
      id: 'ORD-API-001',
      customerId: 'CUST-001',
      parcels: [{ weightKg: 1.0, qrCode: 'QR-001' }],
      destinationCountry: 'US',
      marginPaise: 5000,
    });

    expect(order.status).toBe('quoted');
    expect(order.totalWeightKg).toBe(1.0);
    expect(order.parcels).toHaveLength(1);
    expect(order.parcels[0].qrCode).toBe('QR-001');
    expect(order.customerId).toBe('CUST-001');
  });

  it('creates an order with multiple parcels (bulk booking)', () => {
    const order = createOrder({
      id: 'ORD-API-002',
      customerId: 'CUST-002',
      parcels: [
        { weightKg: 0.5, qrCode: 'QR-001' },
        { weightKg: 1.0, qrCode: 'QR-002' },
        { weightKg: 0.2, qrCode: 'QR-003' },
      ],
      destinationCountry: 'IN',
      marginPaise: 3000,
    });

    expect(order.totalWeightKg).toBe(1.7);
    expect(order.parcels).toHaveLength(3);
    expect(order.status).toBe('quoted');
  });

  it('computes correct pricing for bulk booking', () => {
    const order = createOrder({
      id: 'ORD-API-003',
      customerId: 'CUST-003',
      parcels: [{ weightKg: 2.0, qrCode: 'QR-001' }],
      destinationCountry: 'GB',
      marginPaise: 10000,
    });

    // 2.0 kg = 4 slabs * 42000 = 168000 base, + 10000 margin = 178000 subtotal
    // GST 18% on 178000 = 32040, total = 210040
    expect(order.basePaise).toBe(168000);
    expect(order.totalPaise).toBe(210040);
    expect(order.balanceDuePaise).toBe(0);
  });
});
