import axios from "axios";

const BASE_URL = "http://localhost:3000";

async function runSmokeTests() {
  console.log("🚀 Starting End-to-End API Integration Smoke Test...\n");
  const results = [];

  // 1. Health check
  try {
    const res = await axios.get(`${BASE_URL}/health`);
    console.log(`✅ 1. Health check: PASSED (status: ${res.data.status})`);
    results.push({ name: "Health check", passed: true });
  } catch (err) {
    console.error("❌ 1. Health check failed:", err.message);
    results.push({ name: "Health check", passed: false });
  }

  // 2. Customer login
  let customerToken = null;
  let customerUser = null;
  try {
    const res = await axios.post(`${BASE_URL}/auth/login`, {
      email: "john.doe@example.com",
      password: "CustomerPass123!",
    });
    customerToken = res.data.data.accessToken;
    customerUser = res.data.data.user;
    console.log(`✅ 2. Customer Login: PASSED (${customerUser.email}, role=${customerUser.role})`);
    results.push({ name: "Customer Login", passed: true });
  } catch (err) {
    console.error("❌ 2. Customer Login failed:", err.response?.data || err.message);
    results.push({ name: "Customer Login", passed: false });
  }

  // 3. Admin login
  let adminToken = null;
  let adminUser = null;
  try {
    const res = await axios.post(`${BASE_URL}/auth/login`, {
      email: "admin@lodgebooking.com",
      password: "AdminPassword123!",
    });
    adminToken = res.data.data.accessToken;
    adminUser = res.data.data.user;
    console.log(`✅ 3. Admin Login: PASSED (${adminUser.email}, role=${adminUser.role})`);
    results.push({ name: "Admin Login", passed: true });
  } catch (err) {
    console.error("❌ 3. Admin Login failed:", err.response?.data || err.message);
    results.push({ name: "Admin Login", passed: false });
  }

  // 4. Public lodge details
  let lodgeId = null;
  try {
    const res = await axios.get(`${BASE_URL}/lodges`);
    const lodge = res.data.data.find(l => l.id === "lodge_primary_seed_001") || res.data.data[0];
    lodgeId = lodge.id;
    console.log(`✅ 4. Public Lodge Browsing: PASSED ("${lodge.name}" in ${lodge.city})`);
    results.push({ name: "Public Lodge Browsing", passed: true });
  } catch (err) {
    console.error("❌ 4. Public lodge browsing failed:", err.response?.data || err.message);
    results.push({ name: "Public Lodge Browsing", passed: false });
  }

  // 5. Room types & physical rooms
  try {
    const res = await axios.get(`${BASE_URL}/lodges/${lodgeId}/room-types`);
    console.log(`✅ 5. Room Types Catalog: PASSED (${res.data.data.length} categories available)`);
    results.push({ name: "Room Types Catalog", passed: true });
  } catch (err) {
    console.error("❌ 5. Room types catalog failed:", err.response?.data || err.message);
    results.push({ name: "Room Types Catalog", passed: false });
  }

  // 6. Availability search
  try {
    const res = await axios.get(`${BASE_URL}/availability`, {
      params: {
        lodgeId,
        checkIn: "2026-11-01",
        checkOut: "2026-11-04",
      },
    });
    console.log(`✅ 6. Room Availability Search: PASSED (${res.data.data.rooms.length} physical rooms available for Nov 1-4)`);
    results.push({ name: "Room Availability Search", passed: true });
  } catch (err) {
    console.error("❌ 6. Room availability search failed:", err.response?.data || err.message);
    results.push({ name: "Room Availability Search", passed: false });
  }

  // 7. Security: Customer cannot access Admin endpoints
  try {
    await axios.get(`${BASE_URL}/bookings/admin`, {
      headers: { Authorization: `Bearer ${customerToken}` },
    });
    console.error("❌ 7. Security Check FAILED: Customer was allowed access to Admin endpoint!");
    results.push({ name: "Admin RBAC Protection", passed: false });
  } catch (err) {
    if (err.response?.status === 403) {
      console.log("✅ 7. Admin RBAC Protection: PASSED (Customer rejected with 403 Forbidden)");
      results.push({ name: "Admin RBAC Protection", passed: true });
    } else {
      console.error("❌ 7. Unexpected status:", err.response?.status);
      results.push({ name: "Admin RBAC Protection", passed: false });
    }
  }

  // 8. Admin stay operations list
  try {
    const res = await axios.get(`${BASE_URL}/bookings/admin`, {
      headers: { Authorization: `Bearer ${adminToken}` },
    });
    console.log(`✅ 8. Admin Reservations Query: PASSED (${res.data.data.bookings?.length || 0} total bookings retrieved)`);
    results.push({ name: "Admin Reservations Query", passed: true });
  } catch (err) {
    console.error("❌ 8. Admin bookings query failed:", err.response?.data || err.message);
    results.push({ name: "Admin Reservations Query", passed: false });
  }

  // 9. Customer Bookings ("My Bookings")
  try {
    const res = await axios.get(`${BASE_URL}/bookings/me`, {
      headers: { Authorization: `Bearer ${customerToken}` },
    });
    console.log(`✅ 9. Customer My Bookings: PASSED (${res.data.data?.bookings?.length || 0} personal bookings retrieved)`);
    results.push({ name: "Customer My Bookings", passed: true });
  } catch (err) {
    console.error("❌ 9. Customer bookings query failed:", err.response?.data || err.message);
    results.push({ name: "Customer My Bookings", passed: false });
  }

  // 10. Reviews public listing
  try {
    const res = await axios.get(`${BASE_URL}/lodges/${lodgeId}/reviews`);
    console.log(`✅ 10. Public Lodge Reviews: PASSED (${res.data.data?.reviews?.length || 0} published reviews listed)`);
    results.push({ name: "Public Lodge Reviews", passed: true });
  } catch (err) {
    console.error("❌ 10. Public reviews failed:", err.response?.data || err.message);
    results.push({ name: "Public Lodge Reviews", passed: false });
  }

  // 11. Public Lodge Rating Summary
  try {
    const res = await axios.get(`${BASE_URL}/lodges/${lodgeId}/reviews/summary`);
    console.log(`✅ 11. Public Lodge Rating Summary: PASSED (avgRating=${res.data.data?.averageRating || 0}, totalReviews=${res.data.data?.totalReviews || 0})`);
    results.push({ name: "Public Rating Summary", passed: true });
  } catch (err) {
    console.error("❌ 11. Rating summary failed:", err.response?.data || err.message);
    results.push({ name: "Public Rating Summary", passed: false });
  }

  // 12. Admin Review Moderation list
  try {
    const res = await axios.get(`${BASE_URL}/admin/reviews`, {
      headers: { Authorization: `Bearer ${adminToken}` },
    });
    console.log(`✅ 12. Admin Review Moderation Query: PASSED (${res.data.data?.reviews?.length || 0} reviews retrieved)`);
    results.push({ name: "Admin Review Moderation", passed: true });
  } catch (err) {
    console.error("❌ 12. Admin reviews query failed:", err.response?.data || err.message);
    results.push({ name: "Admin Review Moderation", passed: false });
  }

  console.log("\n========================================================");
  const total = results.length;
  const passed = results.filter((r) => r.passed).length;
  console.log(`🏁 SMOKE TEST SUMMARY: ${passed}/${total} PASSED`);
  console.log("========================================================\n");

  if (passed !== total) {
    process.exit(1);
  }
}

runSmokeTests();
