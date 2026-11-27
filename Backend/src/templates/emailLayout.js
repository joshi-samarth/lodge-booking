/**
 * Shared, e-mail-client-safe building blocks for every message the lodge sends.
 *
 * E-mail HTML rules followed here: table layout (Outlook ignores flex/grid), inline styles only, no web fonts,
 * a hidden preheader for the inbox preview, a "bulletproof" button, and a 600px max width that shrinks on phones.
 * Every value passed in must already be escaped (escapeHtml) unless the parameter says it is HTML.
 */

export const BRAND = {
  navy: "#1F3442",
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
  red: "#B42318",
  redBg: "#FDECEA",
  blue: "#1D4ED8",
  blueBg: "#E8EFFD",
};

const FONT = "-apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif";

/**
 * HTML escaping helper to prevent HTML injection from customer inputs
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

/** "₹12,500.00" */
export function formatAmount(amount) {
  const num = Number(amount) || 0;
  return `₹${num.toLocaleString("en-IN", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
}

/** "Tue, 01 Dec 2026" from "2026-12-01", an ISO string or a Date. Unparseable input is returned as text. */
export function formatEmailDate(val) {
  if (!val) return "";
  const raw = String(val);
  const d = new Date(/^\d{4}-\d{2}-\d{2}$/.test(raw) ? `${raw}T00:00:00.000Z` : val);
  if (isNaN(d.getTime())) return raw;
  // Stay dates are stored as UTC midnight; other timestamps are shown in lodge time
  const isMidnightUtc = d.getUTCHours() === 0 && d.getUTCMinutes() === 0;
  return d.toLocaleDateString("en-IN", {
    weekday: "short",
    day: "2-digit",
    month: "short",
    year: "numeric",
    timeZone: isMidnightUtc ? "UTC" : "Asia/Kolkata",
  });
}

/** "14:00" -> "2:00 PM" */
export function formatClock(hhmm) {
  const m = /^(\d{1,2}):(\d{2})/.exec(String(hhmm || ""));
  if (!m) return String(hhmm || "");
  const h = Number(m[1]);
  return `${((h + 11) % 12) + 1}:${m[2]} ${h < 12 ? "AM" : "PM"}`;
}

/** Coloured status pill. `tone`: green | amber | red | blue | neutral */
export function pill(text, tone = "neutral") {
  const tones = {
    green: [BRAND.green, BRAND.greenBg],
    amber: [BRAND.amber, BRAND.amberBg],
    red: [BRAND.red, BRAND.redBg],
    blue: [BRAND.blue, BRAND.blueBg],
    neutral: [BRAND.navy, BRAND.sandMid],
  };
  const [fg, bg] = tones[tone] || tones.neutral;
  return `<span style="display:inline-block;padding:4px 10px;border-radius:999px;background:${bg};color:${fg};font-size:11px;font-weight:700;letter-spacing:0.6px;text-transform:uppercase;">${text}</span>`;
}

/** Big call-to-action button that renders in every client (incl. Outlook). `url` must be escaped. */
export function button(label, url, color = BRAND.navy) {
  if (!url || url === "#") return "";
  return `
  <table role="presentation" cellpadding="0" cellspacing="0" border="0" style="margin:8px auto 4px;">
    <tr>
      <td align="center" bgcolor="${color}" style="border-radius:8px;">
        <a href="${url}" target="_blank" style="display:inline-block;padding:13px 28px;font-family:${FONT};font-size:14px;font-weight:700;color:#ffffff;text-decoration:none;border-radius:8px;">${label}</a>
      </td>
    </tr>
  </table>`;
}

/**
 * Key/value rows inside a soft card. rows: [[label, valueHtml, { strong?: boolean }]]
 * Labels must be plain safe text; values are HTML (escape them first).
 */
export function detailCard(rows, { title } = {}) {
  const body = rows
    .filter(Boolean)
    .map(
      ([k, v, opts = {}], i) => `
      <tr>
        <td style="padding:10px 16px;${i ? `border-top:1px solid ${BRAND.border};` : ""}font-size:13px;color:${BRAND.muted};width:42%;vertical-align:top;">${k}</td>
        <td style="padding:10px 16px;${i ? `border-top:1px solid ${BRAND.border};` : ""}font-size:14px;color:${BRAND.ink};font-weight:${opts.strong ? 700 : 600};text-align:right;vertical-align:top;">${v}</td>
      </tr>`
    )
    .join("");
  return `
  ${title ? sectionTitle(title) : ""}
  <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="background:${BRAND.sand};border:1px solid ${BRAND.border};border-radius:10px;border-collapse:separate;margin:0 0 20px;">
    ${body}
  </table>`;
}

export function sectionTitle(text) {
  return `<p style="margin:24px 0 10px;font-size:12px;font-weight:700;letter-spacing:1px;text-transform:uppercase;color:${BRAND.copper};">${text}</p>`;
}

export function paragraph(html, { muted = false, size = 15 } = {}) {
  return `<p style="margin:0 0 14px;font-size:${size}px;line-height:1.6;color:${muted ? BRAND.muted : BRAND.slate};">${html}</p>`;
}

/** Coloured notice box. tone: green | amber | red | blue */
export function notice(html, tone = "amber") {
  const tones = {
    green: [BRAND.green, BRAND.greenBg],
    amber: [BRAND.amber, BRAND.amberBg],
    red: [BRAND.red, BRAND.redBg],
    blue: [BRAND.blue, BRAND.blueBg],
  };
  const [fg, bg] = tones[tone] || tones.amber;
  return `
  <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="margin:0 0 20px;">
    <tr><td style="background:${bg};border-left:4px solid ${fg};border-radius:6px;padding:12px 16px;font-size:13px;line-height:1.55;color:${fg};">${html}</td></tr>
  </table>`;
}

/**
 * Check-in / check-out block, the centrepiece of booking e-mails.
 * All arguments are plain values; they are escaped here.
 */
export function stayBlock({ checkIn, checkOut, checkInTime, checkOutTime, nights }) {
  const cell = (label, date, time) => `
    <td width="50%" style="padding:16px 18px;vertical-align:top;">
      <p style="margin:0 0 6px;font-size:11px;font-weight:700;letter-spacing:1px;text-transform:uppercase;color:${BRAND.copper};">${label}</p>
      <p style="margin:0;font-size:17px;font-weight:700;color:${BRAND.ink};">${escapeHtml(formatEmailDate(date))}</p>
      ${time ? `<p style="margin:4px 0 0;font-size:13px;color:${BRAND.muted};">${escapeHtml(time)}</p>` : ""}
    </td>`;
  return `
  <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="background:${BRAND.sand};border:1px solid ${BRAND.border};border-radius:10px;border-collapse:separate;margin:0 0 20px;">
    <tr>
      ${cell("Check-in", checkIn, checkInTime ? `From ${formatClock(checkInTime)}` : "")}
      ${cell("Check-out", checkOut, checkOutTime ? `By ${formatClock(checkOutTime)}` : "")}
    </tr>
    ${
      nights
        ? `<tr><td colspan="2" style="border-top:1px solid ${BRAND.border};padding:10px 18px;font-size:13px;color:${BRAND.slate};">${escapeHtml(
            `${nights} ${Number(nights) === 1 ? "night" : "nights"}`
          )}</td></tr>`
        : ""
    }
  </table>`;
}

/**
 * Wraps content in the branded shell.
 * @param {Object} o
 * @param {string} o.lodgeName     escaped
 * @param {string} o.preheader     escaped; inbox preview text
 * @param {string} o.eyebrow       escaped; small label above the title
 * @param {string} o.title         escaped
 * @param {string} o.bodyHtml      HTML
 * @param {string} [o.footerHtml]  HTML (contact details)
 * @param {string} [o.accent]      colour of the thin bar under the header
 */
export function renderLayout({ lodgeName, preheader = "", eyebrow = "", title, bodyHtml, footerHtml = "", accent = BRAND.copper }) {
  const initial = escapeHtml((String(lodgeName || "L").replace(/&amp;/g, "&").trim()[0] || "L").toUpperCase());
  return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1" />
  <meta name="x-apple-disable-message-reformatting" />
  <title>${title}</title>
</head>
<body style="margin:0;padding:0;background:${BRAND.sandMid};-webkit-text-size-adjust:100%;">
  <div style="display:none;max-height:0;overflow:hidden;opacity:0;color:transparent;">${preheader}&#8203;&nbsp;&#8203;&nbsp;&#8203;&nbsp;</div>
  <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="background:${BRAND.sandMid};">
    <tr>
      <td align="center" style="padding:28px 12px;">
        <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="max-width:600px;font-family:${FONT};">
          <!-- Header -->
          <tr>
            <td style="background:${BRAND.navy};border-radius:14px 14px 0 0;padding:22px 28px;">
              <table role="presentation" cellpadding="0" cellspacing="0" border="0">
                <tr>
                  <td width="40" height="40" align="center" valign="middle" bgcolor="${BRAND.copper}" style="border-radius:9px;font-size:19px;font-weight:700;color:#ffffff;">${initial}</td>
                  <td style="padding-left:12px;font-size:18px;font-weight:700;color:#ffffff;">${lodgeName}</td>
                </tr>
              </table>
            </td>
          </tr>
          <tr><td style="background:${accent};height:4px;line-height:4px;font-size:0;">&nbsp;</td></tr>
          <!-- Body -->
          <tr>
            <td style="background:#ffffff;padding:32px 28px 12px;">
              ${eyebrow ? `<p style="margin:0 0 8px;font-size:12px;font-weight:700;letter-spacing:1.2px;text-transform:uppercase;color:${BRAND.copper};">${eyebrow}</p>` : ""}
              <h1 style="margin:0 0 18px;font-size:24px;line-height:1.3;font-weight:700;color:${BRAND.ink};">${title}</h1>
              ${bodyHtml}
            </td>
          </tr>
          <!-- Footer -->
          <tr>
            <td style="background:#ffffff;border-radius:0 0 14px 14px;padding:0 28px 28px;">
              <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0">
                <tr><td style="border-top:1px solid ${BRAND.border};padding-top:18px;font-size:12px;line-height:1.6;color:${BRAND.muted};">
                  ${footerHtml}
                  <p style="margin:8px 0 0;">&copy; ${new Date().getFullYear()} ${lodgeName}. This is an automated message; replies may not be monitored.</p>
                </td></tr>
              </table>
            </td>
          </tr>
        </table>
      </td>
    </tr>
  </table>
</body>
</html>`;
}

/** Contact line used in footers: address, phone, email (plain values, escaped here). */
export function contactFooter({ lodgeAddress, lodgePhone, lodgeEmail }) {
  const parts = [lodgeAddress, lodgePhone, lodgeEmail].filter(Boolean).map(escapeHtml);
  return parts.length ? `<p style="margin:0;">${parts.join(" &nbsp;|&nbsp; ")}</p>` : "";
}
