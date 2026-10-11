/**
 * CSV Formatting and Export Utilities
 *
 * Implements RFC 4180 compliant CSV generation with built-in protection
 * against formula injection (CSV Injection / DDE vulnerabilities).
 */

/**
 * Sanitizes and neutralizes an individual CSV cell value.
 *
 * Protection against Formula Injection:
 * If an untrusted cell begins with '=', '+', '-', '@', '\t', or '\r'
 * (including when preceded by whitespace), spreadsheet applications (Excel,
 * Calc, Google Sheets) may attempt to evaluate it as an executable formula.
 *
 * Neutralization Policy:
 * We prefix the cell value with a single-quote (') so spreadsheet engines
 * force-interpret the cell as a plain literal string.
 *
 * RFC 4180 Escaping:
 * If the string contains double quotes, commas, or newlines, it is enclosed
 * in double quotes and inner quotes are escaped as '""'.
 *
 * @param {any} val - Raw cell value
 * @returns {string} Sanitized and escaped CSV cell
 */
export function sanitizeCsvCell(val) {
  if (val === null || val === undefined) {
    return "";
  }

  // Preserve native numeric values
  if (typeof val === "number") {
    return Number.isFinite(val) ? String(val) : "0";
  }

  if (typeof val === "boolean") {
    return val ? "true" : "false";
  }

  let str = String(val);

  // Check for formula injection triggers (OWASP CSV Injection guideline)
  const trimmed = str.trimStart();
  if (
    trimmed.length > 0 &&
    (trimmed.startsWith("=") ||
      trimmed.startsWith("+") ||
      trimmed.startsWith("-") ||
      trimmed.startsWith("@") ||
      trimmed.startsWith("\t") ||
      trimmed.startsWith("\r"))
  ) {
    // Neutralize formula trigger
    str = `'${str}`;
  }

  // RFC 4180 quoting and quote-escaping
  if (
    str.includes('"') ||
    str.includes(",") ||
    str.includes("\n") ||
    str.includes("\r")
  ) {
    return `"${str.replace(/"/g, '""')}"`;
  }

  return str;
}

/**
 * Generates an RFC 4180 CSV document with UTF-8 BOM.
 *
 * @param {Array<{ header: string, accessor: (row: any) => any }>} columns
 * @param {Array<any>} rows
 * @returns {string} UTF-8 CSV string
 */
export function generateCsv(columns, rows) {
  // UTF-8 Byte Order Mark (BOM) ensures Microsoft Excel and spreadsheet tools
  // correctly recognize UTF-8 encoding on opening without character corruption.
  const utf8Bom = "\uFEFF";

  const headerLine = columns
    .map((col) => sanitizeCsvCell(col.header))
    .join(",");

  const dataLines = rows.map((row) =>
    columns.map((col) => sanitizeCsvCell(col.accessor(row))).join(",")
  );

  return utf8Bom + [headerLine, ...dataLines].join("\r\n");
}
