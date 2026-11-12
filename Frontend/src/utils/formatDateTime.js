/**
 * Standardized date and time formatting utilities for Indian Standard Time / Indian 12-hour AM/PM format.
 */

/**
 * Formats a date, string timestamp, or Date object into a readable date + 12-hour time with AM/PM.
 * Example output: "19 Oct 2026, 11:55 PM"
 *
 * @param {string | number | Date | null | undefined} dateInput
 * @param {Object} [options]
 * @returns {string}
 */
export function formatDateTime(dateInput, options = {}) {
  if (!dateInput) return 'N/A';
  const d = new Date(dateInput);
  if (isNaN(d.getTime())) return 'N/A';

  return d.toLocaleString('en-IN', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
    hour12: true,
    ...options,
  });
}

/**
 * Formats a timestamp into 12-hour time with AM/PM only.
 * Example output: "11:55 PM"
 *
 * @param {string | number | Date | null | undefined} dateInput
 * @param {Object} [options]
 * @returns {string}
 */
export function formatTime(dateInput, options = {}) {
  if (!dateInput) return 'N/A';
  const d = new Date(dateInput);
  if (isNaN(d.getTime())) return 'N/A';

  return d.toLocaleTimeString('en-IN', {
    hour: '2-digit',
    minute: '2-digit',
    hour12: true,
    ...options,
  });
}

/**
 * Converts a stored 24-hour clock time ("14:00", "09:30") into 12-hour AM/PM ("2:00 PM", "9:30 AM").
 * Lodge check-in/check-out times are stored as "HH:mm" strings, not timestamps.
 * Anything that is not HH:mm is returned unchanged so odd data never shows as blank.
 *
 * @param {string | null | undefined} hhmm
 * @param {string} [fallback]
 * @returns {string}
 */
export function formatClockTime(hhmm, fallback = '') {
  if (!hhmm) return fallback;
  const match = /^(\d{1,2}):(\d{2})(?::\d{2})?$/.exec(String(hhmm).trim());
  if (!match) return String(hhmm);
  const hours = Number(match[1]);
  const minutes = match[2];
  if (hours > 23 || Number(minutes) > 59) return String(hhmm);
  const period = hours >= 12 ? 'PM' : 'AM';
  const hour12 = hours % 12 === 0 ? 12 : hours % 12;
  return `${hour12}:${minutes} ${period}`;
}

/**
 * Formats a calendar date (or ISO string) into a readable Indian date format.
 * Example output: "19 Oct 2026"
 *
 * @param {string | number | Date | null | undefined} dateInput
 * @param {Object} [options]
 * @returns {string}
 */
export function formatDate(dateInput, options = {}) {
  if (!dateInput) return 'N/A';
  // Handle strict YYYY-MM-DD string without timezone offset shifting
  if (typeof dateInput === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(dateInput)) {
    const [year, month, day] = dateInput.split('-').map(Number);
    const d = new Date(Date.UTC(year, month - 1, day));
    return d.toLocaleDateString('en-IN', {
      day: '2-digit',
      month: 'short',
      year: 'numeric',
      timeZone: 'UTC',
      ...options,
    });
  }

  const d = new Date(dateInput);
  if (isNaN(d.getTime())) return 'N/A';

  return d.toLocaleDateString('en-IN', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    ...options,
  });
}
