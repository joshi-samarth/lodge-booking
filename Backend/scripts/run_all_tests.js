import { execSync } from "child_process";

const testFiles = [
  "tests/auth.test.js",
  "tests/b1_lodge_roomtype.test.js",
  "tests/b2_room_amenity.test.js",
  "tests/b3_image_management.test.js",
  "tests/b4_roomblock_cancellation.test.js",
  "tests/b5_integration_fixes.test.js",
  "tests/b6_availability.test.js",
  "tests/b7_atomic_booking.test.js",
  "tests/b8_booking_lifecycle.test.js",
  "tests/b9_payment_gateway.test.js",
  "tests/b10_stay_management.test.js",
  "tests/b11_notification_outbox.test.js",
  "tests/b12_review_management.test.js",
  "tests/b13_admin_analytics.test.js",
  "tests/b14_reporting_csv_exports.test.js",
  "tests/b15_security_hardening.test.js",
  "tests/b16_database_optimization.test.js",
  "tests/b17_concurrency_reliability.test.js",
];

const results = [];

console.log("==============================================================");
console.log("🧪 RUNNING COMPREHENSIVE AUTOMATED TEST SUITE (DAYS 1-6)");
console.log("==============================================================\n");

for (const file of testFiles) {
  process.stdout.write(`Running ${file}... `);
  const startTime = Date.now();
  try {
    const output = execSync(`node --test --test-force-exit ${file}`, {
      cwd: process.cwd(),
      stdio: "pipe",
      env: { ...process.env, NODE_ENV: "test" },
      timeout: 45000,
    }).toString();

    const duration = ((Date.now() - startTime) / 1000).toFixed(1);
    
    // Extract test counts from node --test output (e.g., "# pass 21", "# fail 0")
    const passMatch = output.match(/# pass (\d+)/);
    const failMatch = output.match(/# fail (\d+)/);
    const passCount = passMatch ? parseInt(passMatch[1], 10) : 0;
    const failCount = failMatch ? parseInt(failMatch[1], 10) : 0;

    console.log(`✅ PASSED (${passCount} tests in ${duration}s)`);
    results.push({ file, passed: passCount, failed: failCount, status: "PASS", duration });
  } catch (err) {
    const duration = ((Date.now() - startTime) / 1000).toFixed(1);
    const output = err.stdout?.toString() || err.stderr?.toString() || err.message;
    const passMatch = output.match(/# pass (\d+)/);
    const failMatch = output.match(/# fail (\d+)/);
    const passCount = passMatch ? parseInt(passMatch[1], 10) : 0;
    const failCount = failMatch ? parseInt(failMatch[1], 10) : 1;

    console.log(`❌ FAILED (${failCount} failures in ${duration}s)`);
    results.push({ file, passed: passCount, failed: failCount, status: "FAIL", duration, output });
  }
}

console.log("\n==============================================================");
console.log("📊 FINAL AUTOMATED TEST SUMMARY");
console.log("==============================================================");
let totalPassed = 0;
let totalFailed = 0;

for (const r of results) {
  totalPassed += r.passed;
  totalFailed += r.failed;
  console.log(`${r.status === "PASS" ? "✅" : "❌"} ${r.file.padEnd(38)}: ${r.passed} passed, ${r.failed} failed (${r.duration}s)`);
}

console.log("--------------------------------------------------------------");
console.log(`TOTALS: ${totalPassed} passed, ${totalFailed} failed across ${results.length} suites.`);
console.log("==============================================================\n");

if (totalFailed > 0) {
  process.exit(1);
}
