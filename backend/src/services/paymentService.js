const crypto = require('crypto');

function getPaymentMode() {
  const configured = (process.env.PAYMENT_MODE || 'auto').toLowerCase();
  const hasRazorpay = Boolean(
    process.env.RAZORPAY_KEY_ID && process.env.RAZORPAY_KEY_SECRET
  );

  if (configured === 'demo') return 'demo';
  if (configured === 'razorpay') {
    if (!hasRazorpay) {
      throw new Error('PAYMENT_MODE=razorpay requires RAZORPAY_KEY_ID and RAZORPAY_KEY_SECRET');
    }
    return 'razorpay';
  }
  return hasRazorpay ? 'razorpay' : 'demo';
}

function signDemoToken(orderId, paymentOrderId) {
  const secret = process.env.RAZORPAY_KEY_SECRET || 'garix-demo-checkout-secret';
  return crypto
    .createHmac('sha256', secret)
    .update(`${orderId}:${paymentOrderId}`)
    .digest('hex');
}

async function createCheckoutSession({ orderId, amountInr, customerName, whatsappNumber, cafeName }) {
  const mode = getPaymentMode();
  const amountPaise = Math.round(Number(amountInr) * 100);

  if (mode === 'razorpay') {
    const keyId = process.env.RAZORPAY_KEY_ID;
    const keySecret = process.env.RAZORPAY_KEY_SECRET;
    const auth = Buffer.from(`${keyId}:${keySecret}`).toString('base64');

    const response = await fetch('https://api.razorpay.com/v1/orders', {
      method: 'POST',
      headers: {
        Authorization: `Basic ${auth}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        amount: amountPaise,
        currency: 'INR',
        receipt: `order_${orderId}_${Date.now()}`,
        notes: {
          internal_order_id: String(orderId),
          customer_name: customerName,
          whatsapp_number: whatsappNumber,
        },
      }),
    });

    if (!response.ok) {
      const errText = await response.text();
      throw new Error(`Razorpay order creation failed: ${errText}`);
    }

    const rzpOrder = await response.json();
    return {
      provider: 'razorpay',
      paymentOrderId: rzpOrder.id,
      amountPaise,
      currency: 'INR',
      keyId,
      cafeName,
    };
  }

  // Interactive Sandbox / Demo UPI Checkout
  const paymentOrderId = `demo_ord_${orderId}_${crypto.randomBytes(4).toString('hex')}`;
  return {
    provider: 'demo',
    paymentOrderId,
    amountPaise,
    currency: 'INR',
    demoSignature: signDemoToken(orderId, paymentOrderId),
    cafeName,
  };
}

function verifyPaymentSignature({
  provider,
  orderId,
  paymentOrderId,
  paymentId,
  signature,
}) {
  if (provider === 'razorpay') {
    const secret = process.env.RAZORPAY_KEY_SECRET;
    if (!secret || !paymentOrderId || !paymentId || !signature) return false;
    const expected = crypto
      .createHmac('sha256', secret)
      .update(`${paymentOrderId}|${paymentId}`)
      .digest('hex');
    const a = Buffer.from(expected, 'utf8');
    const b = Buffer.from(signature, 'utf8');
    return a.length === b.length && crypto.timingSafeEqual(a, b);
  }

  // Demo verification accepts matching HMAC token
  if (!paymentOrderId || !signature) return false;
  const expected = signDemoToken(orderId, paymentOrderId);
  const a = Buffer.from(expected, 'utf8');
  const b = Buffer.from(signature, 'utf8');
  return a.length === b.length && crypto.timingSafeEqual(a, b);
}

module.exports = {
  getPaymentMode,
  createCheckoutSession,
  verifyPaymentSignature,
};
