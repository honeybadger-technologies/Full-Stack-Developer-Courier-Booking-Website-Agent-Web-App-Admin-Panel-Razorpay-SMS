import { computePrice, formatRupees, weightSlabs, indiaPostBase } from '../lib/pricing';
import {
  createOrder,
  transitionOrder,
  setTrackingNumber,
  updateWeightAndBalance,
  addParcelPhoto,
} from '../lib/orders';
import { buildNotificationPlan, buildBalancePaymentSms } from '../lib/notify';
import {
  createRazorpayOrder,
  verifyRazorpaySignature,
  verifyPaymentSignature,
} from '../lib/razorpay/client';
import crypto from 'crypto';

let passed = 0;
let failed = 0;

function check(name: string, condition: boolean, detail?: string) {
  if (condition) {
    passed++;
    console.log(`  ✅ ${name}`);
  } else {
    failed++;
    console.log(`  ❌ ${name}${detail ? ` — ${detail}` : ''}`);
  }
}

function section(title: string) {
  console.log(`\n### ${title}`);
}

console.log('=== Nemotron Courier Platform — Demo ===\n');

async function main() {
  // ---------- Phase 1: Core domain ----------
  section('Phase 1 — Core domain');

  check('weightSlabs(0.1 kg) = 1 slab', weightSlabs(0.1) === 1);
  check('weightSlabs(1.2 kg) = 3 slabs', weightSlabs(1.2) === 3);

  const price = computePrice(0.5, 'US', 2000);
  check('Price: base ₹450.00 + margin ₹20.00', price.basePaise === 45000 && price.marginPaise === 2000);
  check('Price: subtotal ₹470.00', price.subtotalPaise === 47000);
  check('Price: GST ₹84.60', price.gstPaise === 8460);
  check('Price: total ₹554.60', price.totalPaise === 55460);
  check('formatRupees(16520) = ₹165.20', formatRupees(16520) === '₹165.20');

  const order = createOrder({
    id: 'ORD-DEMO-001',
    customerId: 'CUST-DEMO-001',
    parcels: [{ weightKg: 1.0, qrCode: 'QR-DEMO-001' }],
    destinationCountry: 'US',
    marginPaise: 5000,
  });
  check('Order created in quoted status', order.status === 'quoted');
  check('Order total weight = 1.0 kg', order.totalWeightKg === 1.0);

  const booked = transitionOrder(order, 'booked');
  check('Transition quoted → booked', booked.order.status === 'booked');

  const pickedUp = transitionOrder(booked.order, 'picked_up');
  check('Transition booked → picked_up', pickedUp.order.status === 'picked_up');

  const withPhoto = addParcelPhoto(pickedUp.order, order.parcels[0].id, 'https://example.com/parcel.jpg');
  check('Parcel photo added', withPhoto.parcels[0].photoUrl === 'https://example.com/parcel.jpg');

  const withWeight = updateWeightAndBalance(withPhoto, 1.5);
  check('Weight re-calculated (1.5 kg)', withWeight.totalWeightKg === 1.5);
  check('Balance due > 0 for heavier parcel', withWeight.balanceDuePaise > 0);

  const shipped = transitionOrder(withWeight, 'shipped');
  check('Transition picked_up → shipped', shipped.order.status === 'shipped');

  const delivered = transitionOrder(shipped.order, 'delivered');
  check('Transition shipped → delivered', delivered.order.status === 'delivered');

  const tracked = setTrackingNumber(delivered.order, 'RA987654321IN');
  check('Tracking number set', tracked.trackingNumber === 'RA987654321IN');
  check(
    'India Post tracking link generated',
    tracked.indiaPostTrackingLink?.includes('RA987654321IN') === true,
  );

  // ---------- Notifications ----------
  section('Notifications');

  const plan = buildNotificationPlan('ORD-DEMO-001', '+919876543210', 'customer@example.com');
  check('8 notifications (4 events × 2 channels)', plan.notifications.length === 8);
  check('SMS uses DLT template IDs', plan.notifications[0].templateId === 'HB_SMS_BOOKED_001');

  const balanceSms = buildBalancePaymentSms('+919876543210', 'ORD-DEMO-001', 53100, 'https://rzp.io/i/v1_TEST');
  check('Balance SMS contains order ID', balanceSms.body.includes('ORD-DEMO-001'));
  check('Balance SMS contains amount', balanceSms.body.includes('₹531.00'));
  check('Balance SMS contains payment link', balanceSms.body.includes('https://rzp.io/i/v1_TEST'));

  // ---------- Phase 2: Customer website ----------
  section('Phase 2 — Customer website');

  const quotePrice = computePrice(1.0, 'US', 5000);
  // 1.0 kg = 2 slabs * ₹450.00 = ₹900.00 base, + ₹50.00 margin = ₹950.00 subtotal
  // GST 18% on ₹950.00 = ₹171.00, total = ₹1121.00
  check('Quote: base ₹900.00 + margin ₹50.00', quotePrice.basePaise === 90000 && quotePrice.marginPaise === 5000);
  check('Quote: subtotal ₹950.00', quotePrice.subtotalPaise === 95000);
  check('Quote: GST ₹171.00', quotePrice.gstPaise === 17100);
  check('Quote: total ₹1121.00', quotePrice.totalPaise === 112100);

  const bookingOrder = createOrder({
    id: 'ORD-BOOK-001',
    customerId: 'CUST-DEMO-001',
    parcels: [{ weightKg: 1.0, qrCode: 'QR-BOOK-001' }],
    destinationCountry: 'US',
    marginPaise: 5000,
  });
  check('Booking order created', bookingOrder.status === 'quoted');
  check('Booking order total weight = 1.0 kg', bookingOrder.totalWeightKg === 1.0);

  const bookingConfirmed = transitionOrder(bookingOrder, 'booked');
  check('Booking confirmed (quoted → booked)', bookingConfirmed.order.status === 'booked');

  const pickupScheduled = transitionOrder(bookingConfirmed.order, 'picked_up');
  check('Pickup scheduled (booked → picked_up)', pickupScheduled.order.status === 'picked_up');

  check('Phase 2 order matches quote pricing', bookingOrder.totalPaise === quotePrice.totalPaise);

  // ---------- Phase 2: Payments ----------
  section('Phase 2 — Payments');

  const razorpayOrder = await createRazorpayOrder({ amountPaise: 112100, receipt: 'ORD-DEMO-001' });
  check('Razorpay order created (test mode)', razorpayOrder.id.startsWith('order_test_'));
  check('Razorpay order amount = ₹1,121.00', razorpayOrder.amount === 112100);

  const secret = 'test_webhook_secret';
  const body = JSON.stringify({ event: 'payment.captured', payload: {} });
  const sig = crypto.createHmac('sha256', secret).update(body).digest('hex');
  check('Razorpay webhook signature verified', verifyRazorpaySignature(body, sig, secret));
  check('Razorpay webhook rejects bad sig', !verifyRazorpaySignature(body, 'bad', secret));

  const payment = {
    razorpay_order_id: razorpayOrder.id,
    razorpay_payment_id: 'pay_test_123',
    razorpay_signature: '',
  };
  const payBody = `${payment.razorpay_order_id}|${payment.razorpay_payment_id}`;
  payment.razorpay_signature = crypto.createHmac('sha256', secret).update(payBody).digest('hex');
  check('Razorpay payment signature verified', verifyPaymentSignature(payment, secret));

  // ---------- Phase 2: Bulk booking ----------
  section('Phase 2 — Bulk booking');

  const bulkOrder = createOrder({
    id: 'ORD-BULK-001',
    customerId: 'CUST-DEMO',
    parcels: [{ weightKg: 2.0, qrCode: 'QR-BULK-001' }],
    destinationCountry: 'GB',
    marginPaise: 10000,
  });
  check('Bulk order created', bulkOrder.status === 'quoted');
  check('Bulk order total weight = 2.0 kg', bulkOrder.totalWeightKg === 2.0);
  // 2.0 kg = 4 slabs * 42000 = 168000 base, + 10000 margin = 178000 subtotal
  // GST 18% on 178000 = 32040, total = 210040
  check('Bulk order total = ₹2,100.40', bulkOrder.totalPaise === 210040);

  // ---------- Phase 2: Invoices ----------
  section('Phase 2 — Invoices');

  const invPrice = computePrice(1.0, 'US', 5000);
  check('Invoice base ₹900.00 + margin ₹50.00', invPrice.basePaise === 90000 && invPrice.marginPaise === 5000);
  check('Invoice GST ₹171.00', invPrice.gstPaise === 17100);
  check('Invoice total ₹1,121.00', invPrice.totalPaise === 112100);

  // ---------- Phase 3: Pickup agent web app ----------
  section('Phase 3 — Pickup agent web app');

  const agentOrder = createOrder({
    id: 'ORD-AGENT-001',
    customerId: 'CUST-DEMO',
    parcels: [{ weightKg: 1.5, qrCode: 'QR-AGENT-001' }],
    destinationCountry: 'IN',
    marginPaise: 5000,
  });
  check('Agent order created (quoted)', agentOrder.status === 'quoted');

  const agentBooked = transitionOrder(agentOrder, 'booked');
  check('Agent order booked', agentBooked.order.status === 'booked');

  const agentPickedUpResult = transitionOrder(agentBooked.order, 'picked_up');
  const agentPickedUp = agentPickedUpResult.order;
  check('Agent order picked up', agentPickedUp.status === 'picked_up');

  // Weight re-calculation with balance due
  const agentWeightUpdated = updateWeightAndBalance(agentPickedUp, 2.0);
  check('Agent weight updated to 2.0 kg', agentWeightUpdated.totalWeightKg === 2.0);
  check('Agent balance due > 0', agentWeightUpdated.balanceDuePaise > 0);

  // Balance payment SMS for the agent's updated parcel
  const agentBalanceSms = buildBalancePaymentSms(
    '+919876543210',
    'ORD-AGENT-001',
    agentWeightUpdated.balanceDuePaise,
    'https://rzp.io/i/v1_AGENT',
  );
  check('Agent balance SMS contains order ID', agentBalanceSms.body.includes('ORD-AGENT-001'));
  check('Agent balance SMS contains amount', agentBalanceSms.body.includes('₹'));
  check('Agent balance SMS contains payment link', agentBalanceSms.body.includes('https://rzp.io/i/v1_AGENT'));

  const agentShippedResult = transitionOrder(agentWeightUpdated, 'shipped');
  const agentShipped = agentShippedResult.order;
  check('Agent order shipped', agentShipped.status === 'shipped');

  // ---------- Summary ----------
  console.log(`\n=== Results: ${passed} passed, ${failed} failed ===`);
  process.exit(failed > 0 ? 1 : 0);
}

main();
