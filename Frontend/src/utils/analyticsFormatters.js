/**
 * Analytics Formatting and Date Helpers
 */

/**
 * Formats a numeric currency value in Indian Rupees (INR).
 * Handles null/undefined and negative numbers cleanly.
 *
 * @param {number|null|undefined} amount
 * @param {boolean} [showDecimals=false]
 * @returns {string}
 */
export function formatCurrencyINR(amount, showDecimals = false) {
  if (amount === null || amount === undefined || isNaN(amount)) {
    return '₹0';
  }

  const num = Number(amount);
  const isNegative = num < 0;
  const absNum = Math.abs(num);

  const formatted = new Intl.NumberFormat('en-IN', {
    style: 'currency',
    currency: 'INR',
    minimumFractionDigits: showDecimals ? 2 : 0,
    maximumFractionDigits: showDecimals ? 2 : 0,
  }).format(absNum);

  return isNegative ? `-${formatted}` : formatted;
}

/**
 * Formats an occupancy or conversion percentage.
 * Returns 'N/A' if value is null, undefined, or NaN.
 *
 * @param {number|null|undefined} val
 * @returns {string}
 */
export function formatPercent(val) {
  if (val === null || val === undefined || isNaN(val)) {
    return 'N/A';
  }
  return `${Number(val).toFixed(1)}%`;
}

/**
 * Returns YYYY-MM-DD string for a Date in Asia/Kolkata (+05:30) timezone.
 *
 * @param {Date} date
 * @returns {string}
 */
export function getLodgeDateStr(date = new Date()) {
  const offsetMs = (5 * 60 + 30) * 60 * 1000;
  const localDate = new Date(date.getTime() + offsetMs);
  return localDate.toISOString().split('T')[0];
}

/**
 * Computes startDate and endDate strings (YYYY-MM-DD) for dashboard reporting period presets.
 *
 * @param {'last-7-days'|'last-30-days'|'this-month'|'last-90-days'} preset
 * @returns {{ startDate: string, endDate: string, label: string }}
 */
export function getReportingPeriodDates(preset = 'last-30-days') {
  const now = new Date();
  const todayStr = getLodgeDateStr(now);

  if (preset === 'last-7-days') {
    const start = new Date(now.getTime() - 6 * 24 * 60 * 60 * 1000);
    return {
      startDate: getLodgeDateStr(start),
      endDate: todayStr,
      label: 'Last 7 Days',
    };
  }

  if (preset === 'last-30-days') {
    const start = new Date(now.getTime() - 29 * 24 * 60 * 60 * 1000);
    return {
      startDate: getLodgeDateStr(start),
      endDate: todayStr,
      label: 'Last 30 Days',
    };
  }

  if (preset === 'this-month') {
    const [year, month] = todayStr.split('-').map(Number);
    const startStr = `${year}-${String(month).padStart(2, '0')}-01`;
    return {
      startDate: startStr,
      endDate: todayStr,
      label: 'This Month',
    };
  }

  if (preset === 'last-90-days') {
    const start = new Date(now.getTime() - 89 * 24 * 60 * 60 * 1000);
    return {
      startDate: getLodgeDateStr(start),
      endDate: todayStr,
      label: 'Last 90 Days',
    };
  }

  // Default to last 30 days
  const defaultStart = new Date(now.getTime() - 29 * 24 * 60 * 60 * 1000);
  return {
    startDate: getLodgeDateStr(defaultStart),
    endDate: todayStr,
    label: 'Last 30 Days',
  };
}

/**
 * Formats a date label for chart axes.
 *
 * @param {string} dateStr - YYYY-MM-DD or YYYY-MM
 * @returns {string}
 */
export function formatChartDateLabel(dateStr) {
  if (!dateStr) return '';
  if (dateStr.length === 7) {
    // YYYY-MM
    const [y, m] = dateStr.split('-');
    const months = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
    return `${months[Number(m) - 1]} '${y.slice(2)}`;
  }
  // YYYY-MM-DD
  const parts = dateStr.split('-');
  if (parts.length === 3) {
    const months = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
    return `${months[Number(parts[1]) - 1]} ${Number(parts[2])}`;
  }
  return dateStr;
}

/**
 * Validates reporting date range according to backend requirements:
 * - Valid YYYY-MM-DD format and valid calendar dates
 * - Start date not after end date
 * - Reporting window does not exceed 366 days
 *
 * @param {string} startDate
 * @param {string} endDate
 * @returns {{ isValid: boolean, error: string | null }}
 */
export function validateReportingDates(startDate, endDate) {
  if (!startDate || !endDate) {
    return { isValid: false, error: 'Both start date and end date are required.' };
  }

  const dateRegex = /^\d{4}-\d{2}-\d{2}$/;
  if (!dateRegex.test(startDate) || !dateRegex.test(endDate)) {
    return { isValid: false, error: 'Dates must be in YYYY-MM-DD format.' };
  }

  const startParts = startDate.split('-').map(Number);
  const endParts = endDate.split('-').map(Number);

  const startUtc = new Date(Date.UTC(startParts[0], startParts[1] - 1, startParts[2]));
  const endUtc = new Date(Date.UTC(endParts[0], endParts[1] - 1, endParts[2]));

  if (
    isNaN(startUtc.getTime()) ||
    startUtc.getUTCFullYear() !== startParts[0] ||
    startUtc.getUTCMonth() !== startParts[1] - 1 ||
    startUtc.getUTCDate() !== startParts[2]
  ) {
    return { isValid: false, error: 'Start date is not a valid calendar date.' };
  }

  if (
    isNaN(endUtc.getTime()) ||
    endUtc.getUTCFullYear() !== endParts[0] ||
    endUtc.getUTCMonth() !== endParts[1] - 1 ||
    endUtc.getUTCDate() !== endParts[2]
  ) {
    return { isValid: false, error: 'End date is not a valid calendar date.' };
  }

  if (startDate > endDate) {
    return { isValid: false, error: 'Start date cannot be after end date.' };
  }

  const diffMs = endUtc.getTime() - startUtc.getTime();
  const diffDays = Math.round(diffMs / (1000 * 60 * 60 * 24));
  if (diffDays > 366) {
    return { isValid: false, error: 'Reporting date range cannot exceed 366 days.' };
  }

  return { isValid: true, error: null };
}

/**
 * Extracts a safe filename from the Content-Disposition response header.
 * Falls back to a sensible fallback name if header is missing or unparseable.
 *
 * @param {string|undefined|null} dispositionHeader
 * @param {string} fallbackFilename
 * @returns {string}
 */
export function extractCsvFilename(dispositionHeader, fallbackFilename = 'report.csv') {
  if (!dispositionHeader || typeof dispositionHeader !== 'string') {
    return fallbackFilename;
  }

  // Look for filename="something.csv" or filename=something.csv
  const filenameMatch = dispositionHeader.match(/filename\*?=(?:UTF-8'')?["']?([^"';]+)["']?/i);
  if (filenameMatch && filenameMatch[1]) {
    const rawName = filenameMatch[1].trim();
    // Remove unsafe characters for local disk saving
    const safeName = rawName.replace(/[/\\?%*:|"<>]/g, '_');
    return safeName || fallbackFilename;
  }

  return fallbackFilename;
}

/**
 * Initiates browser download of a CSV Blob with automatic cleanup of the temporary Object URL.
 *
 * @param {Blob|string} blobData
 * @param {string} filename
 */
export function downloadBlobFile(blobData, filename) {
  if (typeof window === 'undefined' || !window.URL) {
    return;
  }

  const blob = blobData instanceof Blob
    ? blobData
    : new Blob([blobData], { type: 'text/csv;charset=utf-8;' });

  const url = window.URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.setAttribute('download', filename);
  link.style.display = 'none';

  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);

  // Revoke object URL after a brief delay to allow browser to stream download
  setTimeout(() => {
    window.URL.revokeObjectURL(url);
  }, 200);
}
