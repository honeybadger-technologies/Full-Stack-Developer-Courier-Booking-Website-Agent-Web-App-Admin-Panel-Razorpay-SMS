import { describe, it, expect } from "vitest";
import {
  canMove,
  move,
  canCancel,
  canRecordPickup,
  canComputeBalance,
  isAtLeast,
  toCustomerStatus,
  TransitionError,
  type ParcelStatus
} from "./machine";

describe("status — transitions", () => {
  it("walks the forward happy path", () => {
    let s: ParcelStatus = "draft";
    s = move(s, "quoted");
    s = move(s, "paid");
    s = move(s, "scheduled");
    s = move(s, "picked_up");
    s = move(s, "at_office");
    s = move(s, "shipped");
    s = move(s, "in_transit");
    s = move(s, "delivered");
    expect(s).toBe("delivered");
  });

  it("rejects a skipped forward jump", () => {
    expect(canMove("draft", "paid")).toBe(false);
    expect(() => move("draft", "paid")).toThrow(TransitionError);
  });

  it("rejects a backwards jump (delivered -> shipped)", () => {
    expect(canMove("delivered", "shipped")).toBe(false);
  });

  it("allows a no-op transition", () => {
    expect(canMove("paid", "paid")).toBe(true);
    expect(move("paid", "paid")).toBe("paid");
  });

  it("allows cancellation only pre-pickup", () => {
    expect(canCancel("quoted")).toBe(true);
    expect(canCancel("paid")).toBe(true);
    expect(canCancel("scheduled")).toBe(true);
    expect(canCancel("picked_up")).toBe(false);
    expect(canCancel("shipped")).toBe(false);
  });

  it("permits a balance only at or after pickup, never for a delivered parcel", () => {
    expect(canComputeBalance("quoted")).toBe(false);
    expect(canComputeBalance("picked_up")).toBe(true);
    expect(canComputeBalance("at_office")).toBe(true);
    expect(canComputeBalance("delivered")).toBe(false);
  });

  it("allows a pickup to be recorded only when one is scheduled", () => {
    expect(canRecordPickup("scheduled")).toBe(true);
    expect(canRecordPickup("paid")).toBe(false);
    expect(canRecordPickup("picked_up")).toBe(false); // already collected — no re-record
  });

  it("orders the forward line for manual-update guards", () => {
    expect(isAtLeast("shipped", "at_office")).toBe(true);
    expect(isAtLeast("at_office", "shipped")).toBe(false);
    // cancelled is off the forward line
    expect(isAtLeast("cancelled", "draft")).toBe(false);
  });
});

describe("status — customer projection", () => {
  it("never exposes internal states to the customer", () => {
    expect(toCustomerStatus("draft")).toBe("Payment pending");
    expect(toCustomerStatus("at_office")).toBe("Picked up");
    expect(toCustomerStatus("shipped")).toBe("On the way");
    expect(toCustomerStatus("in_transit")).toBe("In transit");
    expect(toCustomerStatus("delivered")).toBe("Delivered");
    expect(toCustomerStatus("cancelled")).toBe("Cancelled");
  });
});
