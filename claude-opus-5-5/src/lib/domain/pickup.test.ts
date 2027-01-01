import { describe, expect, it } from "vitest";
import { isPickupDateAllowed, isServiceablePincode, istParts, pickupDates } from "./pickup";

describe("istParts", () => {
  it("shifts UTC into India time", () => {
    expect(istParts(new Date("2027-01-01T18:29:00Z"))).toMatchObject({ date: "2027-01-01", hour: 23 });
    expect(istParts(new Date("2027-01-01T18:30:00Z"))).toMatchObject({ date: "2027-01-02", hour: 0 });
  });
});

describe("pickupDates", () => {
  // Friday 1 Jan 2027, 10:00 IST
  const fridayMorning = new Date("2027-01-01T04:30:00Z");
  // Friday 1 Jan 2027, 15:00 IST
  const fridayAfternoon = new Date("2027-01-01T09:30:00Z");

  it("offers today before the cutoff", () => {
    expect(pickupDates(fridayMorning, 14)[0]).toBe("2027-01-01");
  });

  it("starts tomorrow after the cutoff", () => {
    expect(pickupDates(fridayAfternoon, 14)[0]).toBe("2027-01-02");
  });

  it("skips Sundays", () => {
    const dates = pickupDates(fridayMorning, 14);
    expect(dates).not.toContain("2027-01-03");
    expect(dates).toContain("2027-01-04");
    expect(dates.every((d) => new Date(`${d}T00:00:00Z`).getUTCDay() !== 0)).toBe(true);
  });

  it("validates a chosen date against the same window", () => {
    expect(isPickupDateAllowed("2027-01-01", fridayMorning, 14)).toBe(true);
    expect(isPickupDateAllowed("2027-01-01", fridayAfternoon, 14)).toBe(false);
    expect(isPickupDateAllowed("2026-12-31", fridayMorning, 14)).toBe(false);
    expect(isPickupDateAllowed("2027-03-01", fridayMorning, 14)).toBe(false);
  });
});

describe("isServiceablePincode", () => {
  const ncr = ["110", "121", "122", "201"];
  it("accepts Delhi NCR pincodes", () => {
    for (const p of ["110001", "122002", "201301", "121001"]) expect(isServiceablePincode(p, ncr)).toBe(true);
  });
  it("rejects other or malformed pincodes", () => {
    for (const p of ["400001", "11000", "011001", "12200a"]) expect(isServiceablePincode(p, ncr)).toBe(false);
  });
});
