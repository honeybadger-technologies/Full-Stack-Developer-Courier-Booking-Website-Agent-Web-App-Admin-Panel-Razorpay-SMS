import { describe, it, expect } from 'vitest';
import { computePrice } from '../lib/pricing';

// Integration-style test for the /api/quote pricing logic
describe('POST /api/quote pricing', () => {
  it('computes price for 0.5 kg to India with default margin', () => {
    const result = computePrice(0.5, 'IN', 0);
    expect(result.basePaise).toBe(12000);
    expect(result.marginPaise).toBe(0);
    expect(result.totalPaise).toBe(14160); // 12000 + 18% GST = 12000 + 2160
  });

  it('computes price for 1.2 kg to US with margin', () => {
    const result = computePrice(1.2, 'US', 5000);
    // 1.2 kg = 3 slabs * 45000 = 135000 base, + 5000 margin = 140000 subtotal
    // GST 18% on 140000 = 25200, total = 165200
    expect(result.basePaise).toBe(135000);
    expect(result.subtotalPaise).toBe(140000);
    expect(result.gstPaise).toBe(25200);
    expect(result.totalPaise).toBe(165200);
  });

  it('computes price for 2.0 kg to GB with margin', () => {
    const result = computePrice(2.0, 'GB', 10000);
    // 2.0 kg = 4 slabs * 42000 = 168000 base, + 10000 margin = 178000 subtotal
    // GST 18% on 178000 = 32040, total = 210040
    expect(result.basePaise).toBe(168000);
    expect(result.totalPaise).toBe(210040);
  });

  it('rejects negative margin', () => {
    expect(() => computePrice(0.5, 'IN', -100)).toThrow('margin must be non-negative');
  });

  it('rejects zero weight', () => {
    expect(() => computePrice(0, 'IN', 0)).toThrow('weight must be greater than 0');
  });
});
