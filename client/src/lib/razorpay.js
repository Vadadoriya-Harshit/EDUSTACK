const SDK_URL = 'https://checkout.razorpay.com/v1/checkout.js';
let sdkPromise = null;

/** Dynamically loads Razorpay's Checkout script once and caches the load promise. */
export function loadRazorpaySdk() {
  if (typeof window === 'undefined') return Promise.reject(new Error('Browser required'));
  if (window.Razorpay) return Promise.resolve(window.Razorpay);
  if (sdkPromise) return sdkPromise;

  sdkPromise = new Promise((resolve, reject) => {
    const existing = document.querySelector(`script[src="${SDK_URL}"]`);
    if (existing) {
      existing.addEventListener('load', () => resolve(window.Razorpay), { once: true });
      existing.addEventListener('error', () => {
        sdkPromise = null;
        reject(new Error('Could not load Razorpay Checkout. Check your connection.'));
      }, { once: true });
      return;
    }
    const script = document.createElement('script');
    script.src = SDK_URL;
    script.async = true;
    script.onload = () => {
      if (window.Razorpay) resolve(window.Razorpay);
      else {
        sdkPromise = null;
        reject(new Error('Razorpay Checkout failed to initialize.'));
      }
    };
    script.onerror = () => {
      sdkPromise = null;
      reject(new Error('Could not load Razorpay Checkout. Check your internet connection.'));
    };
    document.head.appendChild(script);
  });
  return sdkPromise;
}

/** Opens the Razorpay Checkout modal and resolves with signed payment details, or null if dismissed. */
export async function openRazorpayCheckout(order) {
  const Razorpay = await loadRazorpaySdk();
  const brandColor = getComputedStyle(document.documentElement).getPropertyValue('--brand').trim() || '#6366f1';

  return new Promise((resolve, reject) => {
    let settled = false;
    const finish = (fn, val) => {
      if (settled) return;
      settled = true;
      fn(val);
    };

    const rzp = new Razorpay({
      key: order.keyId,
      amount: order.amount,
      currency: order.currency || 'INR',
      name: 'EduStack',
      description: order.courseName || 'Course enrollment',
      order_id: order.orderId,
      prefill: order.prefill || {},
      theme: { color: brandColor },
      handler: (response) => finish(resolve, response),
      modal: {
        ondismiss: () => finish(resolve, null),
      },
    });
    rzp.on('payment.failed', (err) => {
      const msg = err?.error?.description || err?.error?.reason || 'Payment failed. Please try again.';
      finish(reject, new Error(msg));
    });
    rzp.open();
  });
}
