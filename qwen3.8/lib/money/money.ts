// Money is INR handled as integer paise. Floating point on currency is the classic
// "off by a paisa at the total" bug, so nothing money-shaped ever crosses a boundary
// as a float. Callers convert at the edge only.

export type Paise = number; // always an integer count of paise

export function fromRupees(rupees: number): Paise {
  // Round to the nearest paisa to absorb any caller float error at the boundary.
  return Math.round(rupees * 100);
}

export function toRupees(paise: Paise): number {
  return Math.round(paise) / 100;
}

export function add(a: Paise, b: Paise): Paise {
  return a + b;
}

export function sub(a: Paise, b: Paise): Paise {
  return a - b;
}

// Scale by an integer count (e.g. quantity). Fractional counts are a pricing problem,
// not a money problem, so the multiplier is an integer here.
export function times(amount: Paise, count: number): Paise {
  if (!Number.isInteger(count) || count < 0) {
    throw new Error(`money.times: count must be a non-negative integer, got ${count}`);
  }
  return amount * count;
}

// Multiply by basis points (e.g. 18% = 1800) and round to the nearest paisa.
export function applyBps(amount: Paise, bps: number): Paise {
  if (bps < 0 || bps > 10_000) {
    throw new Error(`money.applyBps: bps must be 0..10000, got ${bps}`);
  }
  return Math.round((amount * bps) / 10_000);
}

export function cmp(a: Paise, b: Paise): -1 | 0 | 1 {
  return a < b ? -1 : a > b ? 1 : 0;
}

export function isPositive(p: Paise): boolean {
  return p > 0;
}

// Indian grouping (1,23,456) with the rupee sign. For display only — never parsed back.
export function fmt(paise: Paise, currency = "INR"): string {
  const rupees = toRupees(paise);
  return new Intl.NumberFormat("en-IN", {
    style: "currency",
    currency,
    minimumFractionDigits: 2,
    maximumFractionDigits: 2
  }).format(rupees);
}
