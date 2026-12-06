import { computePrice, formatRupees, weightSlabs, indiaPostBase } from '../lib/pricing';
import {
  createOrder,
  transitionOrder,
  setTrackingNumber,
  updateWeightAndBalance,
  addParcelPhoto,
} from '../lib/orders';
import { buildNotificationPlan, buildBalancePaymentSms } from '../lib/notify';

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

// ---------- Summary ----------
console.log(`\n=== Results: ${passed} passed, ${failed} failed ===`);
process.exit(failed > 0 ? 1 : 0);
