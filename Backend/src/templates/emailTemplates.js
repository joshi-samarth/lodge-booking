/**
 * HTML Escaping helper to prevent HTML injection from customer inputs
 * @param {any} val
 * @returns {string}
 */
export function escapeHtml(val) {
  if (val === null || val === undefined) return "";
  return String(val)
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

/**
 * Currency formatter helper for templates
 * @param {number|string} amount
 * @returns {string}
 */
function formatAmount(amount) {
  const num = Number(amount) || 0;
  return `₹${num.toLocaleString("en-IN", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
}

/**
 * Generates HTML and Plain-Text templates for notification events.
 */
export const emailTemplates = {
  /**
   * 1. Booking Confirmation Email
   */
  bookingConfirmed(payload) {
    const {
      customerName = "Guest",
      lodgeName = "Our Lodge",
      bookingNumber,
      checkInDate,
      checkOutDate,
      nights = 1,
      rooms = [],
      totalAmount = 0,
      lodgePhone = "",
      lodgeEmail = "",
      lodgeAddress = "",
      cancellationPolicy = "Standard cancellation policy applies.",
      bookingDetailsUrl = "#",
    } = payload;

    const safeName = escapeHtml(customerName);
    const safeLodgeName = escapeHtml(lodgeName);
    const safeBookingNumber = escapeHtml(bookingNumber);
    const safeCheckIn = escapeHtml(checkInDate);
    const safeCheckOut = escapeHtml(checkOutDate);
    const safePolicy = escapeHtml(cancellationPolicy);
    const safeUrl = escapeHtml(bookingDetailsUrl);

    const roomRows = rooms
      .map(
        (r) =>
          `<tr>
            <td style="padding: 8px 12px; border-bottom: 1px solid #ede6db;">Room ${escapeHtml(r.roomNumber)} (${escapeHtml(r.roomType || r.name || "Physical Room")})</td>
            <td style="padding: 8px 12px; border-bottom: 1px solid #ede6db; text-align: right;">${formatAmount(r.pricePerNight || r.pricePerNightSnapshot)} / night</td>
          </tr>`
      )
      .join("");

    const roomTextList = rooms
      .map((r) => `- Room ${r.roomNumber} (${r.roomType || r.name || "Physical Room"}): ${formatAmount(r.pricePerNight || r.pricePerNightSnapshot)}/night`)
      .join("\n");

    const html = `
      <!DOCTYPE html>
      <html>
      <head><meta charset="utf-8"/></head>
      <body style="font-family: Arial, sans-serif; background-color: #faf8f4; color: #252a27; margin: 0; padding: 20px;">
        <div style="max-width: 600px; margin: 0 auto; background-color: #ffffff; border-radius: 12px; border: 1px solid #ede6db; overflow: hidden;">
          <div style="background-color: #23473d; padding: 24px; text-align: center; color: #ffffff;">
            <span style="font-size: 12px; font-weight: bold; letter-spacing: 2px; text-transform: uppercase; color: #b78a50;">Reservation Confirmed</span>
            <h1 style="margin: 8px 0 0 0; font-size: 24px;">${safeLodgeName}</h1>
          </div>
          <div style="padding: 24px;">
            <p>Dear <strong>${safeName}</strong>,</p>
            <p>Thank you for choosing ${safeLodgeName}! Your reservation hold has been paid and confirmed.</p>

            <div style="background-color: #faf8f4; padding: 16px; border-radius: 8px; border: 1px solid #ede6db; margin: 20px 0;">
              <p style="margin: 0 0 8px 0; font-size: 14px;"><strong>Booking Reference:</strong> <span style="font-family: monospace; color: #23473d;">${safeBookingNumber}</span></p>
              <p style="margin: 0 0 8px 0; font-size: 14px;"><strong>Check-In Date:</strong> ${safeCheckIn}</p>
              <p style="margin: 0 0 8px 0; font-size: 14px;"><strong>Check-Out Date:</strong> ${safeCheckOut} (${nights} ${nights === 1 ? "Night" : "Nights"})</p>
              <p style="margin: 0; font-size: 14px;"><strong>Total Paid Amount:</strong> <strong style="color: #23473d;">${formatAmount(totalAmount)}</strong></p>
            </div>

            <h3 style="color: #23473d; margin-top: 24px;">Reserved Accommodations</h3>
            <table style="width: 100%; border-collapse: collapse; font-size: 14px; margin-bottom: 20px;">
              <thead>
                <tr style="background-color: #faf8f4; text-align: left;">
                  <th style="padding: 8px 12px; border-bottom: 2px solid #ede6db;">Room</th>
                  <th style="padding: 8px 12px; border-bottom: 2px solid #ede6db; text-align: right;">Rate</th>
                </tr>
              </thead>
              <tbody>
                ${roomRows}
              </tbody>
            </table>

            <h3 style="color: #23473d; margin-top: 24px;">Lodge Contact & Policies</h3>
            <p style="font-size: 13px; color: #717a74; margin: 4px 0;">${escapeHtml(lodgeAddress)}</p>
            ${lodgePhone ? `<p style="font-size: 13px; color: #717a74; margin: 4px 0;">Phone: ${escapeHtml(lodgePhone)}</p>` : ""}
            ${lodgeEmail ? `<p style="font-size: 13px; color: #717a74; margin: 4px 0;">Email: ${escapeHtml(lodgeEmail)}</p>` : ""}
            <p style="font-size: 12px; color: #717a74; margin-top: 12px;"><strong>Cancellation Policy:</strong> ${safePolicy}</p>
            <p style="font-size: 12px; color: #1F3442; margin-top: 10px; font-weight: 600;">A PDF copy of your complete booking confirmation is attached to this email for your records.</p>

            <div style="text-align: center; margin-top: 24px;">
              <a href="${safeUrl}" style="background-color: #b78a50; color: #ffffff; padding: 12px 24px; text-decoration: none; border-radius: 8px; font-weight: bold; font-size: 14px; display: inline-block;">View Booking Confirmation →</a>
            </div>
          </div>
          <div style="background-color: #faf8f4; padding: 16px; text-align: center; font-size: 12px; color: #717a74; border-top: 1px solid #ede6db;">
            © ${new Date().getFullYear()} ${safeLodgeName}. All rights reserved.
          </div>
        </div>
      </body>
      </html>
    `;

    const text = `
RESERVATION CONFIRMED - ${lodgeName}
=======================================

Dear ${customerName},

Thank you for choosing ${lodgeName}! Your reservation has been confirmed.

Booking Reference: ${bookingNumber}
Check-In Date: ${checkInDate}
Check-Out Date: ${checkOutDate} (${nights} ${nights === 1 ? "Night" : "Nights"})
Total Amount Paid: ${formatAmount(totalAmount)}

Reserved Rooms:
${roomTextList}

Lodge Details:
${lodgeAddress}
Phone: ${lodgePhone}
Email: ${lodgeEmail}

Cancellation Policy: ${cancellationPolicy}

View your full reservation details: ${bookingDetailsUrl}
`;

    return {
      subject: `Booking Confirmed #${bookingNumber} — ${lodgeName}`,
      html,
      text,
    };
  },

  /**
   * 2. Booking Cancellation Email
   */
  bookingCancelled(payload) {
    const {
      customerName = "Guest",
      lodgeName = "Our Lodge",
      bookingNumber,
      checkInDate,
      checkOutDate,
      cancellationDate,
      cancellationReason,
      refundAmount = 0,
      refundPercentage = 0,
      policyMessage = "",
      lodgeEmail = "",
    } = payload;

    const safeName = escapeHtml(customerName);
    const safeLodgeName = escapeHtml(lodgeName);
    const safeBookingNumber = escapeHtml(bookingNumber);
    const safeReason = escapeHtml(cancellationReason || "Requested by customer");
    const safePolicy = escapeHtml(policyMessage);

    const html = `
      <!DOCTYPE html>
      <html>
      <head><meta charset="utf-8"/></head>
      <body style="font-family: Arial, sans-serif; background-color: #faf8f4; color: #252a27; margin: 0; padding: 20px;">
        <div style="max-width: 600px; margin: 0 auto; background-color: #ffffff; border-radius: 12px; border: 1px solid #ede6db; overflow: hidden;">
          <div style="background-color: #7f1d1d; padding: 24px; text-align: center; color: #ffffff;">
            <span style="font-size: 12px; font-weight: bold; letter-spacing: 2px; text-transform: uppercase;">Reservation Cancelled</span>
            <h1 style="margin: 8px 0 0 0; font-size: 24px;">${safeLodgeName}</h1>
          </div>
          <div style="padding: 24px;">
            <p>Dear <strong>${safeName}</strong>,</p>
            <p>Your reservation <strong>#${safeBookingNumber}</strong> at ${safeLodgeName} has been cancelled.</p>

            <div style="background-color: #faf8f4; padding: 16px; border-radius: 8px; border: 1px solid #ede6db; margin: 20px 0;">
              <p style="margin: 0 0 8px 0; font-size: 14px;"><strong>Booking Reference:</strong> ${safeBookingNumber}</p>
              <p style="margin: 0 0 8px 0; font-size: 14px;"><strong>Cancelled Stay Dates:</strong> ${escapeHtml(checkInDate)} to ${escapeHtml(checkOutDate)}</p>
              <p style="margin: 0 0 8px 0; font-size: 14px;"><strong>Cancellation Date:</strong> ${escapeHtml(cancellationDate)}</p>
              <p style="margin: 0 0 8px 0; font-size: 14px;"><strong>Reason:</strong> ${safeReason}</p>
              <p style="margin: 0; font-size: 14px;"><strong>Refund Eligibility:</strong> ${refundPercentage}% (${formatAmount(refundAmount)})</p>
            </div>

            <p style="font-size: 13px; color: #717a74;">${safePolicy}</p>
            <p style="font-size: 13px; color: #717a74;">If a refund is applicable, it will be processed directly to your original payment method. For questions, contact support at ${escapeHtml(lodgeEmail)}.</p>
          </div>
        </div>
      </body>
      </html>
    `;

    const text = `
RESERVATION CANCELLED - ${lodgeName}
=======================================

Dear ${customerName},

Your reservation #${bookingNumber} at ${lodgeName} has been cancelled.

Booking Reference: ${bookingNumber}
Cancelled Dates: ${checkInDate} to ${checkOutDate}
Cancellation Date: ${cancellationDate}
Reason: ${cancellationReason || "Requested by customer"}
Refund Eligibility: ${refundPercentage}% (${formatAmount(refundAmount)})

Policy: ${policyMessage}
Support: ${lodgeEmail}
`;

    return {
      subject: `Booking Cancelled #${bookingNumber} — ${lodgeName}`,
      html,
      text,
    };
  },

  /**
   * 3. Refund Initiated Email
   */
  refundInitiated(payload) {
    const {
      customerName = "Guest",
      lodgeName = "Our Lodge",
      bookingNumber,
      refundAmount = 0,
      refundPercentage = 0,
      lodgeEmail = "",
    } = payload;

    const safeName = escapeHtml(customerName);
    const safeLodge = escapeHtml(lodgeName);
    const safeBookingNumber = escapeHtml(bookingNumber);

    const html = `
      <!DOCTYPE html>
      <html>
      <head><meta charset="utf-8"/></head>
      <body style="font-family: Arial, sans-serif; background-color: #faf8f4; color: #252a27; margin: 0; padding: 20px;">
        <div style="max-width: 600px; margin: 0 auto; background-color: #ffffff; border-radius: 12px; border: 1px solid #ede6db; overflow: hidden;">
          <div style="background-color: #1e3a8a; padding: 24px; text-align: center; color: #ffffff;">
            <span style="font-size: 12px; font-weight: bold; letter-spacing: 2px; text-transform: uppercase;">Refund Initiated</span>
            <h1 style="margin: 8px 0 0 0; font-size: 24px;">${safeLodge}</h1>
          </div>
          <div style="padding: 24px;">
            <p>Dear <strong>${safeName}</strong>,</p>
            <p>A refund request of <strong>${formatAmount(refundAmount)}</strong> (${refundPercentage}%) has been initiated for booking <strong>#${safeBookingNumber}</strong>.</p>
            <p style="font-size: 13px; color: #717a74;">The payment gateway is processing the transfer. You will receive a final confirmation once completed.</p>
          </div>
        </div>
      </body>
      </html>
    `;

    const text = `
REFUND INITIATED - ${lodgeName}
=======================================

Dear ${customerName},

A refund of ${formatAmount(refundAmount)} (${refundPercentage}%) has been initiated for booking #${bookingNumber}.
The payment gateway is processing the transfer.
`;

    return {
      subject: `Refund Initiated #${bookingNumber} — ${lodgeName}`,
      html,
      text,
    };
  },

  /**
   * 4. Refund Completed Email
   */
  refundCompleted(payload) {
    const {
      customerName = "Guest",
      lodgeName = "Our Lodge",
      bookingNumber,
      refundAmount = 0,
      providerRefundId = "",
    } = payload;

    const safeName = escapeHtml(customerName);
    const safeLodge = escapeHtml(lodgeName);
    const safeBookingNumber = escapeHtml(bookingNumber);
    const safeRef = escapeHtml(providerRefundId);

    const html = `
      <!DOCTYPE html>
      <html>
      <head><meta charset="utf-8"/></head>
      <body style="font-family: Arial, sans-serif; background-color: #faf8f4; color: #252a27; margin: 0; padding: 20px;">
        <div style="max-width: 600px; margin: 0 auto; background-color: #ffffff; border-radius: 12px; border: 1px solid #ede6db; overflow: hidden;">
          <div style="background-color: #065f46; padding: 24px; text-align: center; color: #ffffff;">
            <span style="font-size: 12px; font-weight: bold; letter-spacing: 2px; text-transform: uppercase;">Refund Completed</span>
            <h1 style="margin: 8px 0 0 0; font-size: 24px;">${safeLodge}</h1>
          </div>
          <div style="padding: 24px;">
            <p>Dear <strong>${safeName}</strong>,</p>
            <p>Your refund of <strong>${formatAmount(refundAmount)}</strong> for booking <strong>#${safeBookingNumber}</strong> has been successfully processed.</p>
            ${safeRef ? `<p style="font-size: 13px; color: #717a74;">Transaction Reference: <code>${safeRef}</code></p>` : ""}
            <p style="font-size: 13px; color: #717a74;">Depending on your bank, funds typically reflect in 5-7 business days.</p>
          </div>
        </div>
      </body>
      </html>
    `;

    const text = `
REFUND COMPLETED - ${lodgeName}
=======================================

Dear ${customerName},

Your refund of ${formatAmount(refundAmount)} for booking #${bookingNumber} has been successfully completed.
Reference ID: ${providerRefundId || "N/A"}
`;

    return {
      subject: `Refund Processed #${bookingNumber} — ${lodgeName}`,
      html,
      text,
    };
  },

  /**
   * 5. Refund Failed Email
   */
  refundFailed(payload) {
    const {
      customerName = "Guest",
      lodgeName = "Our Lodge",
      bookingNumber,
      refundAmount = 0,
      reason = "",
      lodgeEmail = "",
    } = payload;

    const safeName = escapeHtml(customerName);
    const safeLodge = escapeHtml(lodgeName);
    const safeBookingNumber = escapeHtml(bookingNumber);
    const safeReason = escapeHtml(reason);

    const html = `
      <!DOCTYPE html>
      <html>
      <head><meta charset="utf-8"/></head>
      <body style="font-family: Arial, sans-serif; background-color: #faf8f4; color: #252a27; margin: 0; padding: 20px;">
        <div style="max-width: 600px; margin: 0 auto; background-color: #ffffff; border-radius: 12px; border: 1px solid #ede6db; overflow: hidden;">
          <div style="background-color: #991b1b; padding: 24px; text-align: center; color: #ffffff;">
            <span style="font-size: 12px; font-weight: bold; letter-spacing: 2px; text-transform: uppercase;">Refund Issue</span>
            <h1 style="margin: 8px 0 0 0; font-size: 24px;">${safeLodge}</h1>
          </div>
          <div style="padding: 24px;">
            <p>Dear <strong>${safeName}</strong>,</p>
            <p>We encountered an issue processing your refund of <strong>${formatAmount(refundAmount)}</strong> for booking <strong>#${safeBookingNumber}</strong>.</p>
            ${safeReason ? `<p style="font-size: 13px; color: #991b1b;">Error details: ${safeReason}</p>` : ""}
            <p style="font-size: 13px; color: #717a74;">Our finance team has been alerted and will resolve this manually. Contact support at ${escapeHtml(lodgeEmail)} if needed.</p>
          </div>
        </div>
      </body>
      </html>
    `;

    const text = `
REFUND ISSUE - ${lodgeName}
=======================================

Dear ${customerName},

There was an issue processing your refund of ${formatAmount(refundAmount)} for booking #${bookingNumber}.
Details: ${reason || "Gateway processing exception"}
Our team is addressing this issue. Support: ${lodgeEmail}
`;

    return {
      subject: `Refund Update #${bookingNumber} — ${lodgeName}`,
      html,
      text,
    };
  },

  /**
   * 6. Arrival Reminder Email
   */
  arrivalReminder(payload) {
    const {
      customerName = "Guest",
      lodgeName = "Our Lodge",
      bookingNumber,
      checkInDate,
      checkInTime = "14:00",
      rooms = [],
      lodgeAddress = "",
      lodgePhone = "",
      googleMapsUrl = "",
    } = payload;

    const safeName = escapeHtml(customerName);
    const safeLodge = escapeHtml(lodgeName);
    const safeBookingNumber = escapeHtml(bookingNumber);
    const safeCheckIn = escapeHtml(checkInDate);
    const safeTime = escapeHtml(checkInTime);
    const safeMapsUrl = escapeHtml(googleMapsUrl);

    const roomNames = rooms.map((r) => `Room ${r.roomNumber}`).join(", ");

    const html = `
      <!DOCTYPE html>
      <html>
      <head><meta charset="utf-8"/></head>
      <body style="font-family: Arial, sans-serif; background-color: #faf8f4; color: #252a27; margin: 0; padding: 20px;">
        <div style="max-width: 600px; margin: 0 auto; background-color: #ffffff; border-radius: 12px; border: 1px solid #ede6db; overflow: hidden;">
          <div style="background-color: #23473d; padding: 24px; text-align: center; color: #ffffff;">
            <span style="font-size: 12px; font-weight: bold; letter-spacing: 2px; text-transform: uppercase; color: #b78a50;">Upcoming Arrival</span>
            <h1 style="margin: 8px 0 0 0; font-size: 24px;">We Look Forward to Welcoming You!</h1>
          </div>
          <div style="padding: 24px;">
            <p>Dear <strong>${safeName}</strong>,</p>
            <p>Your stay at <strong>${safeLodge}</strong> is starting soon! Here are your arrival details:</p>

            <div style="background-color: #faf8f4; padding: 16px; border-radius: 8px; border: 1px solid #ede6db; margin: 20px 0;">
              <p style="margin: 0 0 8px 0; font-size: 14px;"><strong>Booking Reference:</strong> ${safeBookingNumber}</p>
              <p style="margin: 0 0 8px 0; font-size: 14px;"><strong>Check-In Date:</strong> ${safeCheckIn}</p>
              <p style="margin: 0 0 8px 0; font-size: 14px;"><strong>Standard Check-In Time:</strong> ${safeTime}</p>
              <p style="margin: 0; font-size: 14px;"><strong>Reserved Room(s):</strong> ${escapeHtml(roomNames || "Physical Room")}</p>
            </div>

            <h3 style="color: #23473d;">Location & Directions</h3>
            <p style="font-size: 13px; color: #717a74;">${escapeHtml(lodgeAddress)}</p>
            ${lodgePhone ? `<p style="font-size: 13px; color: #717a74;">Phone: ${escapeHtml(lodgePhone)}</p>` : ""}

            ${
              safeMapsUrl
                ? `<div style="text-align: center; margin-top: 24px;">
                    <a href="${safeMapsUrl}" target="_blank" style="background-color: #23473d; color: #ffffff; padding: 12px 24px; text-decoration: none; border-radius: 8px; font-weight: bold; font-size: 14px; display: inline-block;">Get Directions in Google Maps →</a>
                  </div>`
                : ""
            }
          </div>
        </div>
      </body>
      </html>
    `;

    const text = `
UPCOMING ARRIVAL REMINDER - ${lodgeName}
=======================================

Dear ${customerName},

We look forward to welcoming you to ${lodgeName}!

Booking Reference: ${bookingNumber}
Check-In Date: ${checkInDate}
Check-In Time: ${checkInTime}
Reserved Room(s): ${roomNames || "Physical Room"}

Location: ${lodgeAddress}
Phone: ${lodgePhone}
${googleMapsUrl ? `Directions: ${googleMapsUrl}` : ""}
`;

    return {
      subject: `Upcoming Stay Reminder #${bookingNumber} — ${lodgeName}`,
      html,
      text,
    };
  },
};

/**
 * Renders HTML & text templates for a given eventType and payload
 */
export function renderEmailTemplate(eventType, payload = {}) {
  switch (eventType) {
    case "BOOKING_CONFIRMED":
      return emailTemplates.bookingConfirmed(payload);
    case "BOOKING_CANCELLED":
      return emailTemplates.bookingCancelled(payload);
    case "REFUND_INITIATED":
      return emailTemplates.refundInitiated(payload);
    case "REFUND_COMPLETED":
      return emailTemplates.refundCompleted(payload);
    case "REFUND_FAILED":
      return emailTemplates.refundFailed(payload);
    case "ARRIVAL_REMINDER":
      return emailTemplates.arrivalReminder(payload);
    default:
      throw new Error(`Unsupported email event type: ${eventType}`);
  }
}
