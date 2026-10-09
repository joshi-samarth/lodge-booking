/**
 * Dynamically loads the Razorpay Hosted Checkout SDK script in the browser.
 * Returns a Promise resolving to true if loaded or already present, false if load fails.
 */
export function loadRazorpayScript() {
  return new Promise((resolve) => {
    if (typeof window !== 'undefined' && window.Razorpay) {
      resolve(true);
      return;
    }

    const script = document.createElement('script');
    script.src = 'https://checkout.razorpay.com/v1/checkout.js';
    script.async = true;

    script.onload = () => {
      resolve(true);
    };

    script.onerror = () => {
      console.warn('Razorpay SDK script failed to load');
      resolve(false);
    };

    document.body.appendChild(script);
  });
}
