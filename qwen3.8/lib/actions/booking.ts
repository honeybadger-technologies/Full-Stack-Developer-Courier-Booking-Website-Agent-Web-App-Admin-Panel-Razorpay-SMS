"use server";
// The customer booking flow: quote + book a batch, open the initial payment, and start the
// Razorpay checkout. Runs RLS-as-customer. Returns just what the client needs to drive the
// Razorpay Checkout widget: the gateway order id + the brand key.

import "server-only";
import { requireUser, serverSupabase } from "../auth/session";
import { makeService } from "../app/service";
import { razorpayClient } from "../razorpay/adapter";
import { loadConfig } from "../config/env";
import type { ParcelInput, Pickup, Order } from "../domain/model";
import type { Paise } from "../money/money";

export interface BookingInput {
  parcels: ParcelInput[];
  pickup: Omit<Pickup, "id" | "agentName" | "agentId"> & { agentName?: string; agentId?: string };
}

export interface CheckoutStart {
  orderRef: string;
  razorpayOrderId: string;
  amountPaise: Paise;
  keyId: string;
  customer: { name: string; email: string; phone: string };
}

export async function startBooking(input: BookingInput): Promise<CheckoutStart> {
  const u = await requireUser();
  const svc = await makeService(u);
  const client = razorpayClient(loadConfig());

  // The pickup needs a stable id + agent name; unassigned picks get a placeholder an admin fills.
  const pickup: Pickup = {
    id: `pk_${Date.now().toString(36)}`,
    scheduledFor: input.pickup.scheduledFor,
    address: input.pickup.address,
    agentId: input.pickup.agentId ?? "unassigned",
    agentName: input.pickup.agentName ?? "To be assigned"
  };

  const { order } = await svc.book(
    { id: u.id, name: u.name, phone: u.phone, email: u.email },
    input.parcels,
    pickup
  );

  // Open the pending initial payment and create the Razorpay order for it. The "booked" event
  // fires later, when the gateway settles the payment (see the webhook), not here.
  const payment = await svc.openInitialPayment(order);
  const rzpOrder = await client.createOrder(payment.amountPaise, order.ref);

  return {
    orderRef: order.ref,
    razorpayOrderId: rzpOrder.razorpayOrderId,
    amountPaise: payment.amountPaise,
    keyId: loadConfig().razorpayKeyId,
    customer: { name: u.name, email: u.email, phone: u.phone }
  };
}

// The customer's own orders, RLS-scoped by the per-request client (a customer can only read their
// own rows). A direct read is cheaper than round-tripping through the domain service for a list.
export async function myOrders(): Promise<Order[]> {
  await requireUser();
  const { data, error } = await serverSupabase().from("orders").select("*, parcels(*)");
  if (error) throw error;
  return (data as unknown[]) as Order[];
}
