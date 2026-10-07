/**
 * Formats a numeric price into Indian Rupees (INR) format.
 * Example: 2500 -> "₹2,500"
 * @param {number|string} amount
 * @returns {string}
 */
export function formatCurrency(amount) {
  const numeric = Number(amount);
  if (isNaN(numeric)) return '₹0';
  return `₹${numeric.toLocaleString('en-IN')}`;
}
