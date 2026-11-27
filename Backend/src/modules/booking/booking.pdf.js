import PDFDocument from "pdfkit";
import stream from "stream";

/**
 * Format INR currency string safely for PDF.
 * The built-in PDF fonts (WinAnsi) have no rupee glyph, so the ISO code is used.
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

/** Splits a stay date into parts for the large date blocks ("TUE", "01", "Dec 2026"). */
function dateParts(dateVal) {
  const d = new Date(typeof dateVal === "string" && /^\d{4}-\d{2}-\d{2}$/.test(dateVal) ? `${dateVal}T00:00:00.000Z` : dateVal);
  if (isNaN(d.getTime())) return { weekday: "", day: "--", monthYear: String(dateVal || "") };
  return {
    weekday: d.toLocaleDateString("en-IN", { weekday: "long", timeZone: "UTC" }),
    day: d.toLocaleDateString("en-IN", { day: "2-digit", timeZone: "UTC" }),
    monthYear: d.toLocaleDateString("en-IN", { month: "long", year: "numeric", timeZone: "UTC" }),
  };
}

/** "14:00" -> "2:00 PM" */
function formatClock(hhmm, fallback) {
  const m = /^(\d{1,2}):(\d{2})/.exec(String(hhmm || fallback || ""));
  if (!m) return String(hhmm || fallback || "");
  const h = Number(m[1]);
  return `${((h + 11) % 12) + 1}:${m[2]} ${h < 12 ? "AM" : "PM"}`;
}

const PAYMENT_METHOD_LABELS = {
  RAZORPAY: "Online payment (Razorpay)",
  CASH: "Cash at front desk",
  UPI: "UPI",
  CARD: "Card",
  BANK_TRANSFER: "Bank transfer",
};

// Brand palette (matches the website)
const C = {
  navy: "#1F3442",
  navyDeep: "#16252F",
  copper: "#B77952",
  copperLight: "#D79B72",
  sand: "#F7F5F0",
  sandMid: "#F0EBE4",
  border: "#DCD7CF",
  ink: "#1F3442",
  slate: "#38444B",
  muted: "#6A7B83",
  green: "#15803D",
  greenBg: "#E7F5EC",
  amber: "#92400E",
  amberBg: "#FDF3E1",
  white: "#FFFFFF",
};

/**
 * Generates the booking confirmation PDF.
 * One design is used everywhere: the guest's download, the staff download and the e-mail attachment.
 *
 * @param {Object} data Authoritative booking and lodge data (bookingService.getBookingConfirmationPdfData)
 * @param {import("stream").Writable} outputStream Stream or response object to pipe to
 * @returns {Promise<void>} Resolves when PDF writing completes
 */
export function generateBookingConfirmationPdf(data, outputStream) {
  return new Promise((resolve, reject) => {
    try {
      const {
        bookingNumber = "N/A",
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
        paymentState = "PAID",
        paymentMethod = null,
        source = "ONLINE",
        rooms = [],
        lodge = {},
        cancellationPolicy = null,
      } = data;

      const isPaid = paymentState === "PAID";
      const lodgeName = lodge.name || "Our Lodge";

      const doc = new PDFDocument({
        size: "A4",
        margins: { top: 40, bottom: 40, left: 40, right: 40 },
        bufferPages: true, // footers ("Page 1 of 2") are drawn once every page exists
        info: {
          Title: `Booking Confirmation ${bookingNumber}`,
          Author: lodgeName,
          Subject: "Booking Confirmation",
          Keywords: "booking, reservation, confirmation",
        },
      });

      doc.on("error", (err) => reject(err));
      outputStream.on("finish", () => resolve());
      outputStream.on("error", (err) => reject(err));
      doc.pipe(outputStream);

      const PAGE_W = doc.page.width;
      const PAGE_H = doc.page.height;
      const L = 40;
      const W = PAGE_W - 80;
      const R = L + W;
      const FOOTER_H = 46;
      const BOTTOM = PAGE_H - FOOTER_H - 16;
      let y = 0;

      // ── helpers ──────────────────────────────────────────────────────────────
      const label = (text, x, yy, opts = {}) =>
        doc
          .font("Helvetica-Bold")
          .fontSize(7)
          .fillColor(opts.color || C.muted)
          .text(text.toUpperCase(), x, yy, { characterSpacing: 0.9, width: opts.width, align: opts.align || "left" });

      const sectionTitle = (text) => {
        ensureSpace(30);
        doc.font("Helvetica-Bold").fontSize(10.5).fillColor(C.navy).text(text, L, y);
        doc.rect(L, y + 16, 26, 2).fill(C.copper);
        y += 26;
      };

      const continuationHeader = () => {
        doc.rect(0, 0, PAGE_W, 34).fill(C.navy);
        doc.font("Helvetica-Bold").fontSize(9).fillColor(C.white).text(lodgeName, L, 12, { width: W / 2 });
        doc
          .font("Helvetica")
          .fontSize(8.5)
          .fillColor(C.copperLight)
          .text(`Booking ${bookingNumber} (continued)`, L + W / 2, 13, { width: W / 2, align: "right" });
        y = 54;
      };

      function ensureSpace(height) {
        if (y + height > BOTTOM) {
          doc.addPage();
          continuationHeader();
        }
      }

      const pill = (text, x, yy, fg, bg) => {
        doc.font("Helvetica-Bold").fontSize(7.5);
        const w = doc.widthOfString(text, { characterSpacing: 0.6 }) + 18;
        doc.roundedRect(x, yy, w, 17, 8.5).fill(bg);
        doc.fillColor(fg).text(text, x + 9, yy + 5, { characterSpacing: 0.6, lineBreak: false });
        return w;
      };

      // ── 1. Header band ──────────────────────────────────────────────────────
      const HEADER_H = 112;
      doc.rect(0, 0, PAGE_W, HEADER_H).fill(C.navy);
      doc.rect(0, HEADER_H, PAGE_W, 4).fill(C.copper);

      // Monogram
      const initial = (lodgeName.trim()[0] || "L").toUpperCase();
      doc.roundedRect(L, 30, 40, 40, 8).fill(C.copper);
      doc.font("Helvetica-Bold").fontSize(20).fillColor(C.white).text(initial, L, 41, { width: 40, align: "center" });

      doc.font("Helvetica-Bold").fontSize(18).fillColor(C.white).text(lodgeName, L + 52, 30, { width: 270, lineBreak: false, ellipsis: true });
      const addressLine = [lodge.addressLine, lodge.city, lodge.state, lodge.pincode].filter(Boolean).join(", ");
      doc.font("Helvetica").fontSize(8).fillColor("#CDD5D8");
      if (addressLine) doc.text(addressLine, L + 52, 54, { width: 270, lineBreak: false, ellipsis: true });
      doc.text([lodge.phone, lodge.email].filter(Boolean).join("   |   "), L + 52, 66, { width: 270, lineBreak: false, ellipsis: true });

      label("Booking confirmation", R - 220, 30, { color: C.copperLight, width: 220, align: "right" });
      doc.font("Helvetica-Bold").fontSize(17).fillColor(C.white).text(bookingNumber, R - 220, 43, { width: 220, align: "right" });
      doc
        .font("Helvetica")
        .fontSize(8)
        .fillColor("#CDD5D8")
        .text(`Issued ${formatDate(confirmedAt || new Date())}`, R - 220, 66, { width: 220, align: "right" });

      y = HEADER_H + 22;

      // ── 2. Status pills ─────────────────────────────────────────────────────
      let px = L;
      px += pill("CONFIRMED", px, y, C.green, C.greenBg) + 6;
      px += (isPaid ? pill("PAID", px, y, C.green, C.greenBg) : pill("PAYMENT DUE AT DESK", px, y, C.amber, C.amberBg)) + 6;
      pill(source === "WALK_IN" ? "BOOKED AT FRONT DESK" : "BOOKED ONLINE", px, y, C.navy, C.sandMid);

      doc
        .font("Helvetica")
        .fontSize(9)
        .fillColor(C.slate)
        .text(`Dear ${contactName}, your stay is confirmed. Please keep this document for check-in.`, L, y + 28, { width: W });
      y += 52;

      // ── 3. Stay card: check-in -> check-out ────────────────────────────────
      const STAY_H = 96;
      doc.roundedRect(L, y, W, STAY_H, 10).fillAndStroke(C.sand, C.border);

      const colW = W / 3;
      const drawDate = (x, title, dateVal, timeText) => {
        const p = dateParts(dateVal);
        label(title, x + 18, y + 14, { color: C.copper });
        doc.font("Helvetica-Bold").fontSize(30).fillColor(C.navy).text(p.day, x + 18, y + 27, { lineBreak: false });
        const dayW = doc.widthOfString(p.day);
        doc.font("Helvetica-Bold").fontSize(9.5).fillColor(C.navy).text(p.monthYear, x + 24 + dayW, y + 32, { lineBreak: false });
        doc.font("Helvetica").fontSize(8.5).fillColor(C.slate).text(p.weekday, x + 24 + dayW, y + 45, { lineBreak: false });
        doc.font("Helvetica").fontSize(8).fillColor(C.muted).text(timeText, x + 18, y + 70, { width: colW - 30 });
      };
      drawDate(L, "Check-in", checkInDate, `From ${formatClock(lodge.checkInTime, "14:00")}`);
      drawDate(L + colW, "Check-out", checkOutDate, `By ${formatClock(lodge.checkOutTime, "11:00")}`);

      // Divider + summary column
      doc.rect(L + colW - 0.5, y + 16, 1, STAY_H - 32).fill(C.border);
      doc.rect(L + 2 * colW - 0.5, y + 16, 1, STAY_H - 32).fill(C.border);
      const sx = L + 2 * colW + 18;
      label("Length of stay", sx, y + 14, { color: C.copper });
      doc.font("Helvetica-Bold").fontSize(14).fillColor(C.navy).text(`${nights} ${nights === 1 ? "night" : "nights"}`, sx, y + 28);
      label("Guests", sx, y + 52, { color: C.copper });
      doc
        .font("Helvetica-Bold")
        .fontSize(11)
        .fillColor(C.navy)
        .text(`${guestCount} ${guestCount === 1 ? "guest" : "guests"}, ${rooms.length} ${rooms.length === 1 ? "room" : "rooms"}`, sx, y + 65, { width: colW - 30 });
      y += STAY_H + 20;

      // ── 4. Guest details ───────────────────────────────────────────────────
      sectionTitle("Guest details");
      const third = W / 3;
      [
        ["Primary guest", contactName || "Guest"],
        ["Mobile", contactPhone || "Not provided"],
        ["Email", contactEmail || "Not provided"],
      ].forEach(([k, v], i) => {
        label(k, L + i * third, y);
        doc.font("Helvetica-Bold").fontSize(9.5).fillColor(C.ink).text(v, L + i * third, y + 11, { width: third - 12, lineBreak: false, ellipsis: true });
      });
      y += 40;

      // ── 5. Rooms table ─────────────────────────────────────────────────────
      sectionTitle("Room charges");
      const cols = [
        { key: "room", title: "Room", w: W * 0.42, align: "left" },
        { key: "nights", title: "Nights", w: W * 0.12, align: "center" },
        { key: "rate", title: "Rate / night", w: W * 0.22, align: "right" },
        { key: "amount", title: "Amount", w: W * 0.24, align: "right" },
      ];
      const drawTableHeader = () => {
        doc.rect(L, y, W, 22).fill(C.sandMid);
        let cx = L;
        cols.forEach((c) => {
          label(c.title, cx + 10, y + 8, { color: C.slate, width: c.w - 20, align: c.align });
          cx += c.w;
        });
        y += 22;
      };
      ensureSpace(22 + 34);
      drawTableHeader();

      rooms.forEach((room, idx) => {
        const ROW_H = 34;
        if (y + ROW_H > BOTTOM) {
          doc.addPage();
          continuationHeader();
          drawTableHeader();
        }
        const rate = Number(room.pricePerNightSnapshot || room.pricePerNight || 0);
        const roomTitle = `Room ${room.roomNumber || idx + 1}  -  ${room.name || "Room"}`;
        const typeName = room.roomType?.name || "";

        let cx = L;
        doc.font("Helvetica-Bold").fontSize(9).fillColor(C.ink).text(roomTitle, cx + 10, y + 7, { width: cols[0].w - 20, lineBreak: false, ellipsis: true });
        if (typeName) doc.font("Helvetica").fontSize(7.5).fillColor(C.muted).text(typeName, cx + 10, y + 19, { width: cols[0].w - 20, lineBreak: false, ellipsis: true });
        cx += cols[0].w;
        doc.font("Helvetica").fontSize(9).fillColor(C.slate).text(String(nights), cx + 10, y + 12, { width: cols[1].w - 20, align: "center" });
        cx += cols[1].w;
        doc.text(formatInr(rate), cx + 10, y + 12, { width: cols[2].w - 20, align: "right" });
        cx += cols[2].w;
        doc.font("Helvetica-Bold").fillColor(C.ink).text(formatInr(rate * nights), cx + 10, y + 12, { width: cols[3].w - 20, align: "right" });

        doc.rect(L, y + ROW_H - 0.75, W, 0.75).fill(C.border);
        y += ROW_H;
      });

      // ── 6. Totals + payment ────────────────────────────────────────────────
      y += 14;
      const totalsLines = discountAmount > 0 ? 2 : 1;
      const TOTAL_BOX_H = 22 + totalsLines * 16 + 30;
      ensureSpace(TOTAL_BOX_H + 10);

      // Payment details (left)
      const payW = W * 0.48;
      label("Payment", L, y);
      doc
        .font("Helvetica-Bold")
        .fontSize(10)
        .fillColor(isPaid ? C.green : C.amber)
        .text(isPaid ? "Paid in full" : "Payment due at the front desk", L, y + 12, { width: payW });
      doc.font("Helvetica").fontSize(8.5).fillColor(C.slate);
      let py = y + 28;
      if (isPaid && paymentMethod) {
        doc.text(`Method: ${PAYMENT_METHOD_LABELS[paymentMethod] || paymentMethod}`, L, py, { width: payW });
        py += 12;
      }
      if (isPaid && paymentReference) {
        doc.text(`Reference: ${paymentReference}`, L, py, { width: payW });
        py += 12;
      }
      if (!isPaid) {
        doc.text("Please settle the balance before check-out. Cash, UPI, card and bank transfer are accepted.", L, py, { width: payW });
        py = doc.y + 2;
      }
      doc.font("Helvetica").fontSize(7.5).fillColor(C.muted).text("All taxes and fees are included in the total.", L, py + 2, { width: payW });

      // Totals box (right)
      const tW = W * 0.44;
      const tX = R - tW;
      doc.roundedRect(tX, y - 4, tW, TOTAL_BOX_H, 8).fillAndStroke(C.sand, C.border);
      let ty = y + 8;
      const totalsRow = (k, v, bold = false) => {
        doc.font(bold ? "Helvetica-Bold" : "Helvetica").fontSize(9).fillColor(C.slate).text(k, tX + 14, ty, { width: tW / 2 });
        doc.text(v, tX + tW / 2, ty, { width: tW / 2 - 14, align: "right" });
        ty += 16;
      };
      totalsRow("Subtotal", formatInr(subtotal || totalAmount));
      if (discountAmount > 0) totalsRow("Discount", `- ${formatInr(discountAmount)}`);
      doc.rect(tX + 14, ty + 2, tW - 28, 0.75).fill(C.border);
      ty += 10;
      doc.font("Helvetica-Bold").fontSize(10).fillColor(C.navy).text(isPaid ? "Total paid" : "Total due", tX + 14, ty + 3, { width: tW / 2 });
      doc.font("Helvetica-Bold").fontSize(14).fillColor(C.copper).text(formatInr(totalAmount), tX + tW / 2 - 20, ty, { width: tW / 2 + 6, align: "right" });

      y = Math.max(py + 18, y - 4 + TOTAL_BOX_H) + 18;

      // ── 7. Special request ─────────────────────────────────────────────────
      if (specialRequest) {
        doc.font("Helvetica").fontSize(8.5);
        const reqH = doc.heightOfString(specialRequest, { width: W - 28 }) + 30;
        ensureSpace(reqH + 10);
        doc.roundedRect(L, y, W, reqH, 8).fillAndStroke(C.amberBg, "#F2D9AE");
        label("Special request", L + 14, y + 10, { color: C.amber });
        doc.font("Helvetica").fontSize(8.5).fillColor(C.slate).text(specialRequest, L + 14, y + 22, { width: W - 28 });
        y += reqH + 18;
      }

      // ── 8. Good to know + cancellation policy (two columns) ────────────────
      const policyLines =
        cancellationPolicy?.rules && cancellationPolicy.rules.length > 0
          ? [...cancellationPolicy.rules]
              .sort((a, b) => Number(b.minHoursBeforeCheckIn) - Number(a.minHoursBeforeCheckIn))
              .slice(0, 4)
              .map((r) => {
                const hours = Number(r.minHoursBeforeCheckIn);
                if (Number(r.refundPercentage) > 0) {
                  return hours > 0
                    ? `Cancel ${hours}+ hours before check-in: ${r.refundPercentage}% refund`
                    : `Cancel any time before check-in: ${r.refundPercentage}% refund`;
                }
                return hours > 0
                  ? `Cancel less than ${hours} hours before check-in: no refund`
                  : "Later cancellations and no-shows: no refund";
              })
          : ["This reservation is non-refundable once confirmed, unless the lodge approves an exception."];
      const infoLines = [
        "Carry a valid government photo ID for every adult guest.",
        `Check-in from ${formatClock(lodge.checkInTime, "14:00")}, check-out by ${formatClock(lodge.checkOutTime, "11:00")}.`,
        "Show this confirmation (printed or on your phone) at the front desk.",
        source === "WALK_IN"
          ? "To change or cancel this stay, please contact the lodge."
          : "To view or cancel, sign in on our website and open My Bookings.",
      ];

      const colGap = 18;
      const halfW = (W - colGap) / 2;
      doc.font("Helvetica").fontSize(8.2);
      const listHeight = (lines) => lines.reduce((h, t) => h + doc.heightOfString(t, { width: halfW - 30 }) + 5, 0);
      const boxH = Math.max(listHeight(infoLines), listHeight(policyLines)) + 38;
      ensureSpace(boxH + 10);

      const drawList = (x, title, lines) => {
        doc.roundedRect(x, y, halfW, boxH, 8).stroke(C.border);
        label(title, x + 14, y + 12, { color: C.copper });
        let ly = y + 28;
        lines.forEach((t) => {
          doc.circle(x + 17, ly + 4, 1.6).fill(C.copper);
          doc.font("Helvetica").fontSize(8.2).fillColor(C.slate).text(t, x + 25, ly, { width: halfW - 39 });
          ly = doc.y + 5;
        });
      };
      drawList(L, "Good to know", infoLines);
      drawList(L + halfW + colGap, "Cancellation policy", policyLines);
      y += boxH + 14;

      // ── 9. Footer on every page ────────────────────────────────────────────
      const range = doc.bufferedPageRange();
      for (let i = range.start; i < range.start + range.count; i++) {
        doc.switchToPage(i);
        // The footer sits inside the bottom margin; without this PDFKit would start a new page for it
        doc.page.margins.bottom = 0;
        const fy = PAGE_H - FOOTER_H;
        doc.rect(0, fy, PAGE_W, FOOTER_H).fill(C.sand);
        doc.rect(0, fy, PAGE_W, 1).fill(C.border);
        doc
          .font("Helvetica-Bold")
          .fontSize(7.5)
          .fillColor(C.navy)
          .text(`${lodgeName}  |  Booking confirmation, not a tax invoice`, L, fy + 12, { width: W * 0.7, lineBreak: false, ellipsis: true });
        doc
          .font("Helvetica")
          .fontSize(7)
          .fillColor(C.muted)
          .text(
            `Questions? ${[lodge.phone, lodge.email].filter(Boolean).join("  |  ") || "Contact the front desk"}`,
            L,
            fy + 24,
            { width: W * 0.7, lineBreak: false, ellipsis: true }
          );
        doc
          .font("Helvetica")
          .fontSize(7)
          .fillColor(C.muted)
          .text(`Page ${i - range.start + 1} of ${range.count}`, R - 120, fy + 18, { width: 120, align: "right", lineBreak: false });
      }

      doc.end();
    } catch (err) {
      reject(err);
    }
  });
}

/**
 * Generates the confirmation PDF and returns it as a Buffer (used for e-mail attachments).
 *
 * @param {Object} data
 * @returns {Promise<Buffer>}
 */
export function generateBookingConfirmationPdfBuffer(data) {
  return new Promise((resolve, reject) => {
    try {
      const chunks = [];
      const out = new stream.PassThrough();
      out.on("data", (chunk) => chunks.push(chunk));
      out.on("end", () => resolve(Buffer.concat(chunks)));
      out.on("error", (err) => reject(err));
      generateBookingConfirmationPdf(data, out).catch(reject);
    } catch (err) {
      reject(err);
    }
  });
}
