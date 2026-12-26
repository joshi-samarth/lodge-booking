import {
  BRAND,
  escapeHtml,
  formatAmount,
  formatEmailDate,
  formatClock,
  pill,
  button,
  detailCard,
  sectionTitle,
  paragraph,
  notice,
  stayBlock,
  renderLayout,
  contactFooter,
} from "./emailLayout.js";

export { escapeHtml };

const PAYMENT_METHOD_LABELS = {
  RAZORPAY: "Online payment",
  CASH: "Cash",
  UPI: "UPI",
  CARD: "Card",
  BANK_TRANSFER: "Bank transfer",
};

const nightsLabel = (n) => `${n} ${Number(n) === 1 ? "night" : "nights"}`;

/** Text version helper: drops empty lines produced by optional fields. */
const textLines = (lines) => lines.filter((l) => l !== null && l !== undefined && l !== false).join("\n").trim();

/** Room list table (rooms: [{ roomNumber, name, roomType, pricePerNight }]) */
function roomsTable(rooms, nights) {
  if (!rooms || rooms.length === 0) return "";
  const rows = rooms
    .map((r, i) => {
      const rate = Number(r.pricePerNight || r.pricePerNightSnapshot || 0);
      const type = typeof r.roomType === "object" ? r.roomType?.name : r.roomType;
      return `
      <tr>
        <td style="padding:12px 16px;${i ? `border-top:1px solid ${BRAND.border};` : ""}vertical-align:top;">
          <p style="margin:0;font-size:14px;font-weight:700;color:${BRAND.ink};">Room ${escapeHtml(r.roomNumber)}${r.name ? ` &middot; ${escapeHtml(r.name)}` : ""}</p>
          ${type ? `<p style="margin:2px 0 0;font-size:12px;color:${BRAND.muted};">${escapeHtml(type)}</p>` : ""}
        </td>
        <td style="padding:12px 16px;${i ? `border-top:1px solid ${BRAND.border};` : ""}text-align:right;vertical-align:top;white-space:nowrap;">
          <p style="margin:0;font-size:14px;font-weight:700;color:${BRAND.ink};">${formatAmount(rate * (Number(nights) || 1))}</p>
          <p style="margin:2px 0 0;font-size:12px;color:${BRAND.muted};">${formatAmount(rate)} &times; ${escapeHtml(nightsLabel(nights || 1))}</p>
        </td>
      </tr>`;
    })
    .join("");
  return `
  ${sectionTitle("Your rooms")}
  <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="border:1px solid ${BRAND.border};border-radius:10px;border-collapse:separate;margin:0 0 20px;">
    ${rows}
  </table>`;
}

/** Large one-time code, split into boxes so it is easy to read and type. */
function otpBlock(otp, color) {
  const digits = String(otp || "")
    .split("")
    .map(
      (d) =>
        `<td align="center" style="width:44px;height:54px;background:${BRAND.sand};border:1px solid ${BRAND.border};border-radius:8px;font-family:'Courier New',Courier,monospace;font-size:28px;font-weight:700;color:${color};">${escapeHtml(d)}</td><td style="width:8px;">&nbsp;</td>`
    )
    .join("");
  return `
  <table role="presentation" cellpadding="0" cellspacing="0" border="0" style="margin:8px auto 22px;">
    <tr>${digits}</tr>
  </table>`;
}

/**
 * Generates HTML and plain-text bodies for every e-mail the system sends.
 * Payloads for booking events are enriched by the notification worker (lodge, rooms, payment) before rendering;
 * every field has a sensible fallback so a sparse payload still produces a correct e-mail.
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
      checkInTime = "",
      checkOutTime = "",
      nights = 1,
      guestCount,
      rooms = [],
      totalAmount = 0,
      paymentState = "PAID",
      paymentMethod = null,
      lodgePhone = "",
      lodgeEmail = "",
      lodgeAddress = "",
      googleMapsUrl = "",
      cancellationPolicy = "",
      bookingDetailsUrl = "#",
    } = payload;

    const isPaid = paymentState !== "PAY_AT_DESK";
    const safeLodge = escapeHtml(lodgeName);
    const safeName = escapeHtml(customerName);
    const safeNumber = escapeHtml(bookingNumber);

    const body = `
      <p style="margin:0 0 18px;">${pill("Confirmed", "green")} &nbsp;${isPaid ? pill("Paid", "green") : pill("Pay at front desk", "amber")}</p>
      ${paragraph(`Dear <strong style="color:${BRAND.ink};">${safeName}</strong>, thank you for choosing ${safeLodge}. Your stay is confirmed and we look forward to welcoming you.`)}
      ${stayBlock({ checkIn: checkInDate, checkOut: checkOutDate, checkInTime, checkOutTime, nights })}
      ${detailCard([
        ["Booking reference", `<span style="font-family:'Courier New',Courier,monospace;">${safeNumber}</span>`],
        guestCount ? ["Guests", escapeHtml(`${guestCount} ${Number(guestCount) === 1 ? "guest" : "guests"}`)] : null,
        isPaid && paymentMethod ? ["Payment method", escapeHtml(PAYMENT_METHOD_LABELS[paymentMethod] || paymentMethod)] : null,
        [isPaid ? "Total paid" : "Amount due at check-in", `<span style="color:${BRAND.copper};font-size:17px;">${formatAmount(totalAmount)}</span>`, { strong: true }],
      ])}
      ${isPaid ? "" : notice("Please settle the amount at the front desk before check-out. Cash, UPI, card and bank transfer are accepted.", "amber")}
      ${roomsTable(rooms, nights)}
      ${button("View my booking", escapeHtml(bookingDetailsUrl))}
      ${googleMapsUrl ? `<p style="margin:10px 0 0;text-align:center;font-size:13px;"><a href="${escapeHtml(googleMapsUrl)}" style="color:${BRAND.copper};font-weight:600;">Get directions to the lodge</a></p>` : ""}
      ${sectionTitle("Before you arrive")}
      ${paragraph(
        `&bull; Your booking confirmation PDF is attached. Show it at the front desk.<br/>&bull; Please carry a valid government photo ID for every adult guest.${
          cancellationPolicy ? `<br/>&bull; Cancellation policy: ${escapeHtml(cancellationPolicy)}` : ""
        }`,
        { size: 14 }
      )}
    `;

    const html = renderLayout({
      lodgeName: safeLodge,
      preheader: escapeHtml(`Booking ${bookingNumber} confirmed: ${formatEmailDate(checkInDate)} to ${formatEmailDate(checkOutDate)}`),
      eyebrow: "Booking confirmed",
      title: "Your stay is confirmed",
      bodyHtml: body,
      footerHtml: contactFooter({ lodgeAddress, lodgePhone, lodgeEmail }),
    });

    const text = textLines([
      `BOOKING CONFIRMED - ${lodgeName}`,
      "",
      `Dear ${customerName},`,
      "",
      `Thank you for choosing ${lodgeName}. Your stay is confirmed.`,
      "",
      `Booking reference: ${bookingNumber}`,
      `Check-in:  ${formatEmailDate(checkInDate)}${checkInTime ? ` from ${formatClock(checkInTime)}` : ""}`,
      `Check-out: ${formatEmailDate(checkOutDate)}${checkOutTime ? ` by ${formatClock(checkOutTime)}` : ""} (${nightsLabel(nights)})`,
      guestCount ? `Guests: ${guestCount}` : null,
      `${isPaid ? "Total paid" : "Amount due at check-in"}: ${formatAmount(totalAmount)}`,
      rooms.length ? "" : null,
      rooms.length ? "Rooms:" : null,
      ...rooms.map((r) => `- Room ${r.roomNumber}${r.name ? ` (${r.name})` : ""}: ${formatAmount(r.pricePerNight || r.pricePerNightSnapshot)} / night`),
      "",
      "Your booking confirmation PDF is attached. Please carry a valid photo ID.",
      cancellationPolicy ? `Cancellation policy: ${cancellationPolicy}` : null,
      bookingDetailsUrl && bookingDetailsUrl !== "#" ? `View your booking: ${bookingDetailsUrl}` : null,
      "",
      [lodgeAddress, lodgePhone, lodgeEmail].filter(Boolean).join(" | "),
    ]);

    return { subject: `Booking confirmed ${bookingNumber} — ${lodgeName}`, html, text };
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
      nights,
      cancellationDate,
      cancellationReason,
      refundAmount = 0,
      refundPercentage = 0,
      policyMessage = "",
      lodgePhone = "",
      lodgeEmail = "",
      lodgeAddress = "",
    } = payload;

    const refund = Number(refundAmount) || 0;
    const nextStep = payload.refundStage === "AWAITING_PAYOUT"
      ? "Contact the front desk to arrange repayment. Ask for a receipt when you receive it."
      : payload.refundStage === "AWAITING_APPROVAL"
      ? "The lodge administrator must approve your refund before it can be submitted."
      : "Your refund will go back to the original payment method. We will email you when it is complete.";
    const body = `
      <p style="margin:0 0 18px;">${pill("Cancelled", "red")}</p>
      ${paragraph(`Dear <strong style="color:${BRAND.ink};">${escapeHtml(customerName)}</strong>, your booking <strong style="color:${BRAND.ink};">${escapeHtml(bookingNumber)}</strong> at ${escapeHtml(lodgeName)} has been cancelled and the rooms have been released.`)}
      ${detailCard([
        ["Booking reference", `<span style="font-family:'Courier New',Courier,monospace;">${escapeHtml(bookingNumber)}</span>`],
        ["Stay dates", escapeHtml(`${formatEmailDate(checkInDate)} – ${formatEmailDate(checkOutDate)}`)],
        nights ? ["Length of stay", escapeHtml(nightsLabel(nights))] : null,
        cancellationDate ? ["Cancelled on", escapeHtml(formatEmailDate(cancellationDate))] : null,
        cancellationReason ? ["Reason", escapeHtml(cancellationReason)] : null,
        ["Refund", refund > 0 ? `<span style="color:${BRAND.green};">${formatAmount(refund)} (${escapeHtml(refundPercentage)}%)</span>` : "No refund due", { strong: true }],
      ])}
      ${
        refund > 0
          ? notice(nextStep, "blue")
          : ""
      }
      ${policyMessage ? paragraph(escapeHtml(policyMessage), { muted: true, size: 13 }) : ""}
      ${paragraph("We hope to welcome you another time. If you did not request this cancellation, please contact us straight away.", { size: 14 })}
    `;

    const html = renderLayout({
      lodgeName: escapeHtml(lodgeName),
      preheader: escapeHtml(`Booking ${bookingNumber} has been cancelled${refund > 0 ? `; refund of ${formatAmount(refund)}` : ""}`),
      eyebrow: "Booking cancelled",
      title: "Your booking has been cancelled",
      bodyHtml: body,
      footerHtml: contactFooter({ lodgeAddress, lodgePhone, lodgeEmail }),
      accent: BRAND.red,
    });

    const text = textLines([
      `BOOKING CANCELLED - ${lodgeName}`,
      "",
      `Dear ${customerName},`,
      "",
      `Your booking ${bookingNumber} at ${lodgeName} has been cancelled.`,
      "",
      `Stay dates: ${formatEmailDate(checkInDate)} - ${formatEmailDate(checkOutDate)}`,
      cancellationDate ? `Cancelled on: ${formatEmailDate(cancellationDate)}` : null,
      cancellationReason ? `Reason: ${cancellationReason}` : null,
      `Refund: ${refund > 0 ? `${formatAmount(refund)} (${refundPercentage}%)` : "No refund due"}`,
      refund > 0 ? nextStep : null,
      policyMessage ? `\n${policyMessage}` : null,
      "",
      [lodgeAddress, lodgePhone, lodgeEmail].filter(Boolean).join(" | "),
    ]);

    return { subject: `Booking cancelled ${bookingNumber} — ${lodgeName}`, html, text };
  },

  /**
   * 3. Refund Initiated Email
   */
  refundInitiated(payload) {
    const { customerName = "Guest", lodgeName = "Our Lodge", bookingNumber, refundAmount = 0, refundPercentage, lodgePhone = "", lodgeEmail = "", lodgeAddress = "" } = payload;

    const body = `
      <p style="margin:0 0 18px;">${pill("Refund in progress", "blue")}</p>
      ${paragraph(`Dear <strong style="color:${BRAND.ink};">${escapeHtml(customerName)}</strong>, we have started a refund for your booking <strong style="color:${BRAND.ink};">${escapeHtml(bookingNumber)}</strong>.`)}
      ${detailCard([
        ["Booking reference", `<span style="font-family:'Courier New',Courier,monospace;">${escapeHtml(bookingNumber)}</span>`],
        refundPercentage !== undefined && refundPercentage !== null ? ["Refund share", escapeHtml(`${refundPercentage}%`)] : null,
        ["Refund amount", `<span style="color:${BRAND.green};font-size:17px;">${formatAmount(refundAmount)}</span>`, { strong: true }],
      ])}
      ${notice("Refunds are returned to the original payment method. We will confirm by e-mail once it is complete. Bank processing usually takes 5–7 working days after that.", "blue")}
    `;

    const html = renderLayout({
      lodgeName: escapeHtml(lodgeName),
      preheader: escapeHtml(`Refund of ${formatAmount(refundAmount)} started for booking ${bookingNumber}`),
      eyebrow: "Refund started",
      title: "Your refund is on its way",
      bodyHtml: body,
      footerHtml: contactFooter({ lodgeAddress, lodgePhone, lodgeEmail }),
      accent: BRAND.blue,
    });

    const text = textLines([
      `REFUND STARTED - ${lodgeName}`,
      "",
      `Dear ${customerName},`,
      "",
      `A refund of ${formatAmount(refundAmount)}${refundPercentage !== undefined && refundPercentage !== null ? ` (${refundPercentage}%)` : ""} has been started for booking ${bookingNumber}.`,
      "It will be returned to the original payment method. We will confirm by e-mail once it is complete.",
    ]);

    return { subject: `Refund started for ${bookingNumber} — ${lodgeName}`, html, text };
  },

  /**
   * 4. Refund Completed Email
   */
  refundCompleted(payload) {
    const { customerName = "Guest", lodgeName = "Our Lodge", bookingNumber, refundAmount = 0, providerRefundId = "", lodgePhone = "", lodgeEmail = "", lodgeAddress = "" } = payload;

    const body = `
      <p style="margin:0 0 18px;">${pill("Refund completed", "green")}</p>
      ${paragraph(`Dear <strong style="color:${BRAND.ink};">${escapeHtml(customerName)}</strong>, your refund for booking <strong style="color:${BRAND.ink};">${escapeHtml(bookingNumber)}</strong> has been processed.`)}
      ${detailCard([
        ["Booking reference", `<span style="font-family:'Courier New',Courier,monospace;">${escapeHtml(bookingNumber)}</span>`],
        providerRefundId ? ["Refund reference", `<span style="font-family:'Courier New',Courier,monospace;">${escapeHtml(providerRefundId)}</span>`] : null,
        ["Amount refunded", `<span style="color:${BRAND.green};font-size:17px;">${formatAmount(refundAmount)}</span>`, { strong: true }],
      ])}
      ${paragraph(payload.manualPayout
        ? "The lodge recorded your manual payout. Contact the desk if you have not received it."
        : "Your bank may need additional time to credit the refund. Keep the refund reference.", { muted: true, size: 13 })}
    `;

    const html = renderLayout({
      lodgeName: escapeHtml(lodgeName),
      preheader: escapeHtml(`Your refund of ${formatAmount(refundAmount)} for booking ${bookingNumber} is complete`),
      eyebrow: "Refund completed",
      title: "Your refund has been processed",
      bodyHtml: body,
      footerHtml: contactFooter({ lodgeAddress, lodgePhone, lodgeEmail }),
      accent: BRAND.green,
    });

    const text = textLines([
      `REFUND COMPLETED - ${lodgeName}`,
      "",
      `Dear ${customerName},`,
      "",
      `Your refund of ${formatAmount(refundAmount)} for booking ${bookingNumber} has been processed.`,
      providerRefundId ? `Refund reference: ${providerRefundId}` : null,
      payload.manualPayout ? "Contact the desk if you have not received the recorded payment." : "Your bank may need additional time to credit the refund.",
    ]);

    return { subject: `Refund completed for ${bookingNumber} — ${lodgeName}`, html, text };
  },

  /**
   * 5. Refund Failed Email
   */
  refundFailed(payload) {
    const { customerName = "Guest", lodgeName = "Our Lodge", bookingNumber, refundAmount = 0, lodgeEmail = "", lodgePhone = "", lodgeAddress = "" } = payload;

    const body = `
      <p style="margin:0 0 18px;">${pill("Action in progress", "amber")}</p>
      ${paragraph(`Dear <strong style="color:${BRAND.ink};">${escapeHtml(customerName)}</strong>, we could not complete the refund of <strong style="color:${BRAND.ink};">${formatAmount(refundAmount)}</strong> for booking <strong style="color:${BRAND.ink};">${escapeHtml(bookingNumber)}</strong> on the first attempt.`)}
      ${notice("No action is needed from you. Our team has been alerted and will complete the refund manually. We will e-mail you as soon as it is done.", "amber")}
      ${paragraph(`Questions? Contact us${lodgePhone ? ` on ${escapeHtml(lodgePhone)}` : ""}${lodgeEmail ? ` or at ${escapeHtml(lodgeEmail)}` : ""} and quote your booking reference.`, { size: 14 })}
    `;

    const html = renderLayout({
      lodgeName: escapeHtml(lodgeName),
      preheader: escapeHtml(`Update on your refund for booking ${bookingNumber}`),
      eyebrow: "Refund update",
      title: "We're completing your refund",
      bodyHtml: body,
      footerHtml: contactFooter({ lodgeAddress, lodgePhone, lodgeEmail }),
      accent: BRAND.amber,
    });

    const text = textLines([
      `REFUND UPDATE - ${lodgeName}`,
      "",
      `Dear ${customerName},`,
      "",
      `We could not complete the refund of ${formatAmount(refundAmount)} for booking ${bookingNumber} on the first attempt.`,
      "Our team will complete it manually and e-mail you once it is done. No action is needed from you.",
      lodgeEmail ? `Support: ${lodgeEmail}` : null,
    ]);

    return { subject: `Refund update for ${bookingNumber} — ${lodgeName}`, html, text };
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
      checkOutDate,
      checkInTime = "14:00",
      checkOutTime = "",
      nights,
      rooms = [],
      paymentState,
      totalAmount,
      lodgeAddress = "",
      lodgePhone = "",
      lodgeEmail = "",
      googleMapsUrl = "",
    } = payload;

    const roomNames = rooms.map((r) => `Room ${r.roomNumber}`).join(", ");
    const body = `
      ${paragraph(`Dear <strong style="color:${BRAND.ink};">${escapeHtml(customerName)}</strong>, your stay at ${escapeHtml(lodgeName)} is coming up. Here is everything you need for a smooth arrival.`)}
      ${stayBlock({ checkIn: checkInDate, checkOut: checkOutDate, checkInTime, checkOutTime, nights })}
      ${detailCard([
        ["Booking reference", `<span style="font-family:'Courier New',Courier,monospace;">${escapeHtml(bookingNumber)}</span>`],
        roomNames ? ["Your rooms", escapeHtml(roomNames)] : null,
        paymentState === "PAY_AT_DESK" && totalAmount ? ["Due at check-in", `<span style="color:${BRAND.amber};">${formatAmount(totalAmount)}</span>`, { strong: true }] : null,
      ])}
      ${googleMapsUrl ? button("Get directions", escapeHtml(googleMapsUrl), BRAND.copper) : ""}
      ${sectionTitle("Checklist")}
      ${paragraph("&bull; A valid government photo ID for every adult guest<br/>&bull; Your booking confirmation (on your phone is fine)<br/>&bull; Running late? Call us so we can hold your room.", { size: 14 })}
    `;

    const html = renderLayout({
      lodgeName: escapeHtml(lodgeName),
      preheader: escapeHtml(`See you on ${formatEmailDate(checkInDate)} – check-in from ${formatClock(checkInTime)}`),
      eyebrow: "See you soon",
      title: "Your stay is almost here",
      bodyHtml: body,
      footerHtml: contactFooter({ lodgeAddress, lodgePhone, lodgeEmail }),
    });

    const text = textLines([
      `ARRIVAL REMINDER - ${lodgeName}`,
      "",
      `Dear ${customerName},`,
      "",
      `Your stay at ${lodgeName} is coming up.`,
      "",
      `Booking reference: ${bookingNumber}`,
      `Check-in: ${formatEmailDate(checkInDate)} from ${formatClock(checkInTime)}`,
      checkOutDate ? `Check-out: ${formatEmailDate(checkOutDate)}${checkOutTime ? ` by ${formatClock(checkOutTime)}` : ""}` : null,
      roomNames ? `Rooms: ${roomNames}` : null,
      "",
      "Please bring a valid photo ID for every adult guest.",
      lodgeAddress ? `Address: ${lodgeAddress}` : null,
      lodgePhone ? `Phone: ${lodgePhone}` : null,
      googleMapsUrl ? `Directions: ${googleMapsUrl}` : null,
    ]);

    return { subject: `See you soon — your stay at ${lodgeName} (${bookingNumber})`, html, text };
  },

  /**
   * 7. Sign-up e-mail verification code
   */
  verificationOtp({ name = "Guest", otp, expiryMinutes = 5, brandName = "City Lodge" }) {
    const body = `
      ${paragraph(`Hi <strong style="color:${BRAND.ink};">${escapeHtml(name)}</strong>, welcome! Enter this code on the verification screen to activate your account:`)}
      ${otpBlock(otp, BRAND.navy)}
      ${notice(`The code expires in <strong>${escapeHtml(expiryMinutes)} minutes</strong> and can be used once.`, "blue")}
      ${paragraph("Never share this code with anyone, including people who say they work for us.", { muted: true, size: 13 })}
      ${paragraph("Didn't create an account? You can safely ignore this e-mail.", { muted: true, size: 13 })}
    `;
    const html = renderLayout({
      lodgeName: escapeHtml(brandName),
      preheader: escapeHtml(`Your verification code is ${otp}`),
      eyebrow: "Verify your e-mail",
      title: "Confirm your e-mail address",
      bodyHtml: body,
    });
    const text = textLines([
      `Hi ${name}, welcome to ${brandName}!`,
      "",
      `Your verification code is: ${otp}`,
      `It expires in ${expiryMinutes} minutes. Never share this code with anyone.`,
      "",
      "Didn't create an account? You can ignore this e-mail.",
    ]);
    return { subject: `${otp} is your ${brandName} verification code`, html, text };
  },

  /**
   * 8. Password reset code
   */
  passwordResetOtp({ name = "Guest", otp, expiryMinutes = 5, brandName = "City Lodge" }) {
    const body = `
      ${paragraph(`Hi <strong style="color:${BRAND.ink};">${escapeHtml(name)}</strong>, we received a request to reset your password. Enter this code to choose a new one:`)}
      ${otpBlock(otp, BRAND.copper)}
      ${notice(`The code expires in <strong>${escapeHtml(expiryMinutes)} minutes</strong>. After the reset you will be signed out on all devices.`, "amber")}
      ${paragraph("Didn't ask for this? Ignore this e-mail; your password stays the same. Never share this code with anyone.", { muted: true, size: 13 })}
    `;
    const html = renderLayout({
      lodgeName: escapeHtml(brandName),
      preheader: escapeHtml(`Your password reset code is ${otp}`),
      eyebrow: "Password reset",
      title: "Reset your password",
      bodyHtml: body,
      accent: BRAND.copper,
    });
    const text = textLines([
      `Hi ${name},`,
      "",
      `Your ${brandName} password reset code is: ${otp}`,
      `It expires in ${expiryMinutes} minutes.`,
      "",
      "Didn't ask for this? Ignore this e-mail; your password stays the same.",
    ]);
    return { subject: `${otp} is your ${brandName} password reset code`, html, text };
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
