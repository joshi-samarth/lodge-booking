import PDFDocument from "pdfkit";

/**
 * Format INR currency string safely for PDF (WinAnsiEncoding compatible)
 * @param {number|string} amount
 * @returns {string}
 */
export function formatInr(amount) {
  const num = Number(amount) || 0;
  return `INR ${num.toLocaleString("en-IN", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })}`;
}

/**
 * Format date nicely (e.g. "12 Oct 2026")
 * @param {string|Date} dateVal
 * @returns {string}
 */
export function formatDate(dateVal) {
  if (!dateVal) return "N/A";
  try {
    const d = new Date(dateVal);
    if (isNaN(d.getTime())) return String(dateVal);
    return d.toLocaleDateString("en-IN", {
      day: "2-digit",
      month: "short",
      year: "numeric",
    });
  } catch {
    return String(dateVal);
  }
}

/**
 * Generates an Urban Boutique styled booking confirmation PDF.
 *
 * @param {Object} data Authoritative booking and lodge data
 * @param {import("stream").Writable} outputStream Stream or response object to pipe to
 * @returns {Promise<void>} Resolves when PDF writing completes
 */
export function generateBookingConfirmationPdf(data, outputStream) {
  return new Promise((resolve, reject) => {
    try {
      const {
        bookingNumber = "N/A",
        status = "CONFIRMED",
        confirmedAt,
        checkInDate,
        checkOutDate,
        nights = 1,
        guestCount = 1,
        contactName = "Guest",
        contactEmail = "",
        contactPhone = "",
        specialRequest = null,
        subtotal = 0,
        discountAmount = 0,
        totalAmount = 0,
        paymentReference = "",
        rooms = [],
        lodge = {},
        cancellationPolicy = null,
      } = data;

      const doc = new PDFDocument({
        size: "A4",
        margins: { top: 40, bottom: 40, left: 45, right: 45 },
        info: {
          Title: `Booking Confirmation - ${bookingNumber}`,
          Author: lodge.name || "Lodge Booking",
          Subject: "Official Booking Confirmation",
          Keywords: "booking, reservation, confirmation, lodge",
        },
      });

      doc.on("error", (err) => reject(err));
      outputStream.on("finish", () => resolve());
      outputStream.on("error", (err) => reject(err));

      doc.pipe(outputStream);

      // ── Palette (Urban Boutique) ───────────────────────────────────────────
      const navy = "#1F3442";
      const copper = "#B77952";
      const sandLight = "#F7F5F0";
      const sandBorder = "#DCD7CF";
      const slate = "#38444B";
      const slateLight = "#6A7B83";
      const forest = "#1EAA64";

      const pageWidth = doc.page.width - doc.page.margins.left - doc.page.margins.right;
      const leftMargin = doc.page.margins.left;
      let y = doc.page.margins.top;

      // ── Top Header Banner (Urban Boutique) ─────────────────────────────────
      // Decorative top accent bar
      doc.rect(leftMargin, y, pageWidth, 4).fill(copper);
      y += 14;

      // Header row: Lodge branding on left, Confirmation title on right
      const headerStartY = y;

      // Left: Lodge Name & Contact Details
      doc
        .font("Helvetica-Bold")
        .fontSize(18)
        .fillColor(navy)
        .text(lodge.name || "Lodge Booking", leftMargin, y, { width: 310 });

      y = doc.y + 4;
      doc.font("Helvetica").fontSize(8.5).fillColor(slate);

      if (lodge.addressLine || lodge.city) {
        const address = [lodge.addressLine, lodge.city, lodge.state, lodge.pincode]
          .filter(Boolean)
          .join(", ");
        doc.text(address, leftMargin, y, { width: 310, lineGap: 1.5 });
        y = doc.y + 2;
      }
      if (lodge.phone) {
        doc.text(`Phone: ${lodge.phone}`, leftMargin, y, { width: 310 });
        y = doc.y + 1.5;
      }
      if (lodge.email) {
        doc.text(`Email: ${lodge.email}`, leftMargin, y, { width: 310 });
        y = doc.y + 2;
      }

      const leftColBottom = y;

      // Right: Booking Reference, Status & Date
      const rightX = leftMargin + 325;
      const rightWidth = pageWidth - 325;
      let rightY = headerStartY;

      doc
        .font("Helvetica-Bold")
        .fontSize(11)
        .fillColor(copper)
        .text("BOOKING CONFIRMATION", rightX, rightY, { width: rightWidth, align: "right" });

      rightY += 16;
      doc
        .font("Helvetica-Bold")
        .fontSize(13)
        .fillColor(navy)
        .text(`#${bookingNumber}`, rightX, rightY, { width: rightWidth, align: "right" });

      rightY += 17;

      // Status pill / text
      doc
        .font("Helvetica-Bold")
        .fontSize(9)
        .fillColor(forest)
        .text(`STATUS: ${status}`, rightX, rightY, { width: rightWidth, align: "right" });

      rightY += 13;
      doc
        .font("Helvetica")
        .fontSize(8)
        .fillColor(slateLight)
        .text(
          `Confirmed on: ${formatDate(confirmedAt || new Date())}`,
          rightX,
          rightY,
          { width: rightWidth, align: "right" }
        );

      y = Math.max(leftColBottom, rightY + 14) + 8;

      // Divider line
      doc.rect(leftMargin, y, pageWidth, 0.75).fill(sandBorder);
      y += 12;

      // ── Section: Stay & Guest Overview ─────────────────────────────────────
      const boxHeight = 72;
      const boxWidth = (pageWidth - 12) / 2;

      // Card 1: Guest Information
      doc.rect(leftMargin, y, boxWidth, boxHeight).fillAndStroke(sandLight, sandBorder);

      let card1Y = y + 8;
      doc
        .font("Helvetica-Bold")
        .fontSize(8)
        .fillColor(copper)
        .text("PRIMARY GUEST DETAILS", leftMargin + 10, card1Y);

      card1Y += 13;
      doc
        .font("Helvetica-Bold")
        .fontSize(10)
        .fillColor(navy)
        .text(contactName, leftMargin + 10, card1Y, { width: boxWidth - 20, ellipsis: true });

      card1Y += 14;
      doc.font("Helvetica").fontSize(8).fillColor(slate);
      doc.text(`Email: ${contactEmail || "N/A"}`, leftMargin + 10, card1Y, { width: boxWidth - 20, ellipsis: true });
      card1Y += 11;
      doc.text(`Phone: ${contactPhone || "N/A"}  •  Party: ${guestCount} Guest(s)`, leftMargin + 10, card1Y);

      // Card 2: Stay Schedule
      const card2X = leftMargin + boxWidth + 12;
      doc.rect(card2X, y, boxWidth, boxHeight).fillAndStroke(sandLight, sandBorder);

      let card2Y = y + 8;
      doc
        .font("Helvetica-Bold")
        .fontSize(8)
        .fillColor(copper)
        .text("STAY SCHEDULE", card2X + 10, card2Y);

      card2Y += 13;
      doc
        .font("Helvetica-Bold")
        .fontSize(9.5)
        .fillColor(navy)
        .text(
          `Check-In:   ${formatDate(checkInDate)}  (${lodge.checkInTime || "14:00"})`,
          card2X + 10,
          card2Y
        );

      card2Y += 14;
      doc
        .font("Helvetica-Bold")
        .fontSize(9.5)
        .fillColor(navy)
        .text(
          `Check-Out: ${formatDate(checkOutDate)}  (${lodge.checkOutTime || "11:00"})`,
          card2X + 10,
          card2Y
        );

      card2Y += 13;
      doc
        .font("Helvetica")
        .fontSize(8)
        .fillColor(slate)
        .text(`Duration: ${nights} ${nights === 1 ? "Night" : "Nights"}`, card2X + 10, card2Y);

      y += boxHeight + 14;

      // ── Section: Reserved Accommodations Table ─────────────────────────────
      doc
        .font("Helvetica-Bold")
        .fontSize(9)
        .fillColor(navy)
        .text(`RESERVED ROOMS (${rooms.length})`, leftMargin, y);

      y += 13;

      // Table Header
      const col1W = 230; // Room & Type
      const col2W = 75;  // Nights
      const col3W = 100; // Rate / Night
      const col4W = pageWidth - col1W - col2W - col3W; // Total

      doc.rect(leftMargin, y, pageWidth, 18).fill(navy);
      doc.font("Helvetica-Bold").fontSize(8).fillColor("#FFFFFF");
      doc.text("Room & Type", leftMargin + 8, y + 5, { width: col1W - 8 });
      doc.text("Nights", leftMargin + col1W, y + 5, { width: col2W, align: "center" });
      doc.text("Rate / Night", leftMargin + col1W + col2W, y + 5, { width: col3W - 5, align: "right" });
      doc.text("Amount", leftMargin + col1W + col2W + col3W, y + 5, { width: col4W - 8, align: "right" });

      y += 18;

      // Table Rows
      rooms.forEach((room, idx) => {
        const rowBg = idx % 2 === 0 ? "#FFFFFF" : sandLight;
        const rowH = 24;

        doc.rect(leftMargin, y, pageWidth, rowH).fillAndStroke(rowBg, sandBorder);

        const roomNum = room.roomNumber || `Room ${idx + 1}`;
        const roomName = room.name || room.roomType?.name || "Standard Room";
        const typeName = room.roomType?.name ? `(${room.roomType.name})` : "";
        const rate = Number(room.pricePerNightSnapshot || room.pricePerNight || 0);
        const lineTotal = rate * nights;

        doc
          .font("Helvetica-Bold")
          .fontSize(8.5)
          .fillColor(navy)
          .text(`Room ${roomNum} - ${roomName} ${typeName}`.trim(), leftMargin + 8, y + 7, {
            width: col1W - 12,
            ellipsis: true,
          });

        doc
          .font("Helvetica")
          .fontSize(8.5)
          .fillColor(slate)
          .text(String(nights), leftMargin + col1W, y + 7, { width: col2W, align: "center" });

        doc
          .font("Helvetica")
          .fontSize(8.5)
          .fillColor(slate)
          .text(formatInr(rate), leftMargin + col1W + col2W, y + 7, {
            width: col3W - 5,
            align: "right",
          });

        doc
          .font("Helvetica-Bold")
          .fontSize(8.5)
          .fillColor(navy)
          .text(formatInr(lineTotal), leftMargin + col1W + col2W + col3W, y + 7, {
            width: col4W - 8,
            align: "right",
          });

        y += rowH;
      });

      // ── Payment Summary Block ──────────────────────────────────────────────
      y += 8;
      const summaryW = 240;
      const summaryX = leftMargin + pageWidth - summaryW;

      if (discountAmount > 0) {
        doc.font("Helvetica").fontSize(8).fillColor(slate);
        doc.text("Subtotal:", summaryX, y, { width: 120, align: "left" });
        doc.text(formatInr(subtotal), summaryX + 120, y, { width: summaryW - 120, align: "right" });
        y += 12;

        doc.text("Discount:", summaryX, y, { width: 120, align: "left" });
        doc.text(`- ${formatInr(discountAmount)}`, summaryX + 120, y, { width: summaryW - 120, align: "right" });
        y += 12;
      }

      // Total Paid Row
      doc.rect(summaryX - 8, y - 2, summaryW + 8, 26).fillAndStroke(sandLight, copper);
      doc
        .font("Helvetica-Bold")
        .fontSize(10)
        .fillColor(navy)
        .text("Total Amount Paid:", summaryX, y + 6, { width: 120, align: "left" });

      doc
        .font("Helvetica-Bold")
        .fontSize(12)
        .fillColor(copper)
        .text(formatInr(totalAmount), summaryX + 120, y + 5, { width: summaryW - 124, align: "right" });

      y += 32;

      // Payment metadata line
      doc.font("Helvetica").fontSize(7.5).fillColor(slateLight);
      const payMeta = [
        `Payment Status: PAID`,
        paymentReference ? `Transaction ID: ${paymentReference}` : null,
        `Taxes & Fees: Included in total amount`,
      ]
        .filter(Boolean)
        .join("   •   ");
      doc.text(payMeta, leftMargin, y, { width: pageWidth });

      y += 16;

      // Special Requests if present
      if (specialRequest) {
        doc.rect(leftMargin, y, pageWidth, 28).fillAndStroke(sandLight, sandBorder);
        doc
          .font("Helvetica-Bold")
          .fontSize(7.5)
          .fillColor(copper)
          .text("SPECIAL REQUESTS OR GUEST NOTES", leftMargin + 8, y + 5);
        doc
          .font("Helvetica")
          .fontSize(8)
          .fillColor(slate)
          .text(specialRequest, leftMargin + 8, y + 15, { width: pageWidth - 16, ellipsis: true });
        y += 34;
      }

      // ── Section: Cancellation Policy Snapshot ──────────────────────────────
      const policyY = y;
      const policyHeight = 78;

      doc.rect(leftMargin, policyY, pageWidth, policyHeight).fillAndStroke(sandLight, sandBorder);

      doc
        .font("Helvetica-Bold")
        .fontSize(8)
        .fillColor(copper)
        .text("CANCELLATION & REFUND POLICY SNAPSHOT", leftMargin + 10, policyY + 7);

      let ruleY = policyY + 20;
      doc.font("Helvetica").fontSize(7.5).fillColor(slate);

      if (cancellationPolicy?.rules && cancellationPolicy.rules.length > 0) {
        cancellationPolicy.rules.slice(0, 3).forEach((rule) => {
          doc.text(
            `• Cancel at least ${rule.minHoursBeforeCheckIn} hours prior to check-in (${lodge.checkInTime || "14:00"}): ${rule.refundPercentage}% refund.`,
            leftMargin + 12,
            ruleY,
            { width: pageWidth - 24 }
          );
          ruleY += 10.5;
        });
      } else {
        doc.text(
          "• Reservations are non-refundable once confirmed unless an authorized exception is approved.",
          leftMargin + 12,
          ruleY,
          { width: pageWidth - 24 }
        );
        ruleY += 10.5;
      }

      doc
        .font("Helvetica-Oblique")
        .fontSize(7)
        .fillColor(slateLight)
        .text(
          "Check-in timeline is calculated in lodge local timezone (Asia/Kolkata). To manage or request cancellation for this reservation, log into your account at our website and visit My Bookings.",
          leftMargin + 12,
          ruleY + 1,
          { width: pageWidth - 24 }
        );

      // ── Footer ─────────────────────────────────────────────────────────────
      const footerY = doc.page.height - doc.page.margins.bottom - 42;
      doc.rect(leftMargin, footerY, pageWidth, 0.75).fill(sandBorder);

      doc
        .font("Helvetica-Bold")
        .fontSize(7.5)
        .fillColor(navy)
        .text(
          "Official Booking Confirmation • Not a Tax Invoice",
          leftMargin,
          footerY + 7,
          { width: pageWidth, align: "center" }
        );

      doc
        .font("Helvetica")
        .fontSize(7)
        .fillColor(slateLight)
        .text(
          `For assistance, contact ${lodge.name || "Lodge Reception"} at ${lodge.phone || "front desk"} or ${lodge.email || "support"}.`,
          leftMargin,
          footerY + 18,
          { width: pageWidth, align: "center" }
        );

      doc.text(
        `Generated on ${new Date().toISOString()} • Thank you for choosing ${lodge.name || "our lodge"}. We look forward to hosting you!`,
        leftMargin,
        footerY + 27,
        { width: pageWidth, align: "center" }
      );

      doc.end();
    } catch (err) {
      reject(err);
    }
  });
}

/**
 * Generates an Urban Boutique confirmation PDF and returns it as a Buffer.
 * Useful for email attachments.
 *
 * @param {Object} data
 * @returns {Promise<Buffer>}
 */
export function generateBookingConfirmationPdfBuffer(data) {
  return new Promise((resolve, reject) => {
    try {
      const chunks = [];
      const { PassThrough } = awaitImportStream();
      const stream = new PassThrough();

      stream.on("data", (chunk) => chunks.push(chunk));
      stream.on("end", () => resolve(Buffer.concat(chunks)));
      stream.on("error", (err) => reject(err));

      generateBookingConfirmationPdf(data, stream).catch(reject);
    } catch (err) {
      reject(err);
    }
  });
}

// Synchronous stream import helper for node
import stream from "stream";
function awaitImportStream() {
  return stream;
}
