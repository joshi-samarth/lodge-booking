/**
 * Strict date validation and calculation utilities matching backend availability rules.
 * Keeps dates strictly in YYYY-MM-DD string format to avoid timezone shifts.
 */

/**
 * Returns today's date in YYYY-MM-DD format for a given timezone (default Asia/Kolkata).
 * @param {string} timeZone
 * @returns {string} YYYY-MM-DD
 */
export function getTodayDateString(timeZone = 'Asia/Kolkata') {
  try {
    return new Date().toLocaleDateString('en-CA', { timeZone });
  } catch {
    // Fallback if environment doesn't support timeZone
    const d = new Date();
    const year = d.getFullYear();
    const month = String(d.getMonth() + 1).padStart(2, '0');
    const day = String(d.getDate()).padStart(2, '0');
    return `${year}-${month}-${day}`;
  }
}

/**
 * Validates strict YYYY-MM-DD format and real calendar date.
 * @param {string} dateStr
 * @returns {boolean}
 */
export function isValidCalendarDate(dateStr) {
  if (typeof dateStr !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(dateStr)) {
    return false;
  }
  const [yearStr, monthStr, dayStr] = dateStr.split('-');
  const year = Number(yearStr);
  const month = Number(monthStr);
  const day = Number(dayStr);

  if (month < 1 || month > 12 || day < 1 || day > 31) {
    return false;
  }

  const utcDate = new Date(Date.UTC(year, month - 1, day));
  return (
    utcDate.getUTCFullYear() === year &&
    utcDate.getUTCMonth() === month - 1 &&
    utcDate.getUTCDate() === day
  );
}

/**
 * Calculates number of nights between checkIn and checkOut dates without timezone shifts.
 * @param {string} checkIn YYYY-MM-DD
 * @param {string} checkOut YYYY-MM-DD
 * @returns {number} nights count (0 if invalid)
 */
export function calculateNights(checkIn, checkOut) {
  if (!isValidCalendarDate(checkIn) || !isValidCalendarDate(checkOut)) {
    return 0;
  }
  const inDate = new Date(`${checkIn}T00:00:00.000Z`);
  const outDate = new Date(`${checkOut}T00:00:00.000Z`);
  const diffMs = outDate.getTime() - inDate.getTime();
  const diffDays = Math.round(diffMs / (1000 * 60 * 60 * 24));
  return diffDays > 0 ? diffDays : 0;
}

/**
 * Returns tomorrow's YYYY-MM-DD string given a YYYY-MM-DD date.
 * @param {string} dateStr
 * @returns {string} YYYY-MM-DD
 */
export function getNextDayString(dateStr) {
  if (!isValidCalendarDate(dateStr)) return getTodayDateString();
  const d = new Date(`${dateStr}T00:00:00.000Z`);
  d.setUTCDate(d.getUTCDate() + 1);
  return d.toISOString().split('T')[0];
}

/**
 * Validates check-in and check-out stay parameters matching backend availability rules.
 * @param {Object} params { checkIn, checkOut, adults, children }
 * @returns {Object} { isValid, errors: { checkIn?, checkOut?, adults?, children? }, nights }
 */
export function validateStayDates({ checkIn, checkOut, adults = 1, children = 0 }) {
  const errors = {};
  const todayStr = getTodayDateString('Asia/Kolkata');

  if (!checkIn) {
    errors.checkIn = 'Check-in date is required';
  } else if (!isValidCalendarDate(checkIn)) {
    errors.checkIn = 'Invalid check-in date (YYYY-MM-DD required)';
  } else if (checkIn < todayStr) {
    errors.checkIn = `Check-in date cannot be in the past (Lodge date: ${todayStr})`;
  }

  if (!checkOut) {
    errors.checkOut = 'Check-out date is required';
  } else if (!isValidCalendarDate(checkOut)) {
    errors.checkOut = 'Invalid check-out date (YYYY-MM-DD required)';
  }

  let nights = 0;
  if (isValidCalendarDate(checkIn) && isValidCalendarDate(checkOut)) {
    if (checkOut <= checkIn) {
      errors.checkOut = 'Check-out date must be strictly after check-in date';
    } else {
      nights = calculateNights(checkIn, checkOut);
      if (nights > 30) {
        errors.checkOut = 'Maximum stay duration is 30 nights';
      }
    }
  }

  if (adults !== undefined && adults !== null && adults !== '') {
    const numAdults = Number(adults);
    if (isNaN(numAdults) || numAdults < 1) {
      errors.adults = 'Adults must be at least 1';
    }
  }

  if (children !== undefined && children !== null && children !== '') {
    const numChildren = Number(children);
    if (isNaN(numChildren) || numChildren < 0) {
      errors.children = 'Children cannot be negative';
    }
  }

  return {
    isValid: Object.keys(errors).length === 0,
    errors,
    nights,
  };
}
