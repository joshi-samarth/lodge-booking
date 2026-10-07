/**
 * Converts minimum hours before check-in into a human-readable duration description.
 * Examples:
 * 168 -> "7 days before check-in"
 * 72  -> "3 days before check-in"
 * 24  -> "24 hours (1 day) before check-in"
 * 0   -> "Same-day / check-in time"
 * @param {number} hours
 * @returns {string}
 */
export function formatHoursDuration(hours) {
  const h = Number(hours);
  if (isNaN(h) || h < 0) return '0 hours';
  if (h === 0) return 'Less than 24 hours / Same day';
  if (h >= 24 && h % 24 === 0) {
    const days = h / 24;
    return `${days} ${days === 1 ? 'day' : 'days'} before check-in (${h} hrs)`;
  }
  return `${h} hours before check-in`;
}
