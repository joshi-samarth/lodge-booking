import { performance } from "node:perf_hooks";
import supertest from "supertest";
import app from "../src/app.js";
import { prisma } from "../src/config/prisma.js";
import { generateAccessToken } from "../src/utils/token.js";

const request = supertest(app);

// ============================================================================
// ENVIRONMENT GUARD (PHASE 1)
// ============================================================================
if (process.env.NODE_ENV === "production") {
  console.error("❌ CRITICAL SAFETY ERROR: Load tests are strictly forbidden in production!");
  process.exit(1);
}

const dbUrl = process.env.DATABASE_URL || "";
if (!dbUrl.includes("lodge_booking") && !dbUrl.includes("test")) {
  console.error("❌ CRITICAL SAFETY ERROR: Database URL is not designated for testing!");
  process.exit(1);
}

// Calculate latency percentiles
function calculateStats(latencies) {
  if (latencies.length === 0) return { p50: 0, p95: 0, p99: 0, min: 0, max: 0, mean: 0 };
  const sorted = [...latencies].sort((a, b) => a - b);
  const p50 = sorted[Math.floor(sorted.length * 0.5)];
  const p95 = sorted[Math.floor(sorted.length * 0.95)] || sorted[sorted.length - 1];
  const p99 = sorted[Math.floor(sorted.length * 0.99)] || sorted[sorted.length - 1];
  const min = sorted[0];
  const max = sorted[sorted.length - 1];
  const sum = sorted.reduce((a, b) => a + b, 0);
  const mean = sum / sorted.length;
  return {
    p50: Number(p50.toFixed(2)),
    p95: Number(p95.toFixed(2)),
    p99: Number(p99.toFixed(2)),
    min: Number(min.toFixed(2)),
    max: Number(max.toFixed(2)),
    mean: Number(mean.toFixed(2)),
  };
}

async function runLoadProfiles() {
  console.log("==============================================================");
  console.log("🚀 COMMENCING DAY 6 B3 CONCURRENCY & LOAD TESTING PROFILES");
  console.log("==============================================================\n");

  const testEmailPrefix = `load_${Date.now()}`;
  let testLodge;
  let testRoomType;
  let testRoom1;
  let testRoom2;
  let customerUser;
  let customerToken;
  let adminUser;
  let adminToken;

  try {
    // 1. Setup Test Fixtures
    console.log("1. Initializing isolated benchmark fixtures...");
    testLodge = await prisma.lodge.create({
      data: {
        name: "B3 Load Test Lodge",
        description: "Lodge for load testing",
        phone: "+919876543210",
        email: `${testEmailPrefix}@lodge.com`,
        addressLine: "123 Speed St",
        city: "Bengaluru",
        state: "Karnataka",
        country: "India",
        pincode: "560001",
        checkInTime: "14:00",
        checkOutTime: "11:00",
      },
    });

    testRoomType = await prisma.roomType.create({
      data: {
        lodgeId: testLodge.id,
        name: "Standard Suite",
        slug: `std-suite-${Date.now()}`,
      },
    });

    testRoom1 = await prisma.room.create({
      data: {
        lodgeId: testLodge.id,
        roomTypeId: testRoomType.id,
        roomNumber: "L-101",
        name: "Suite 101",
        pricePerNight: 2000.0,
        maxAdults: 2,
        maxChildren: 1,
        maxOccupancy: 3,
        status: "ACTIVE",
      },
    });

    testRoom2 = await prisma.room.create({
      data: {
        lodgeId: testLodge.id,
        roomTypeId: testRoomType.id,
        roomNumber: "L-102",
        name: "Suite 102",
        pricePerNight: 2500.0,
        maxAdults: 2,
        maxChildren: 1,
        maxOccupancy: 3,
        status: "ACTIVE",
      },
    });

    customerUser = await prisma.user.create({
      data: {
        name: "Load Customer",
        email: `${testEmailPrefix}_cust@example.com`,
        role: "CUSTOMER",
        emailVerified: true,
      },
    });
    customerToken = generateAccessToken({ sub: customerUser.id, role: customerUser.role });

    adminUser = await prisma.user.create({
      data: {
        name: "Load Admin",
        email: `${testEmailPrefix}_admin@example.com`,
        role: "ADMIN",
        emailVerified: true,
      },
    });
    adminToken = generateAccessToken({ sub: adminUser.id, role: adminUser.role });

    console.log("✅ Fixtures created successfully.\n");

    const profileResults = [];

    // ========================================================================
    // PROFILE A: Normal Traffic (5 concurrent workers, mixed read operations)
    // ========================================================================
    console.log("▶ Running Profile A: Normal Traffic (5 VUs, mixed reads)...");
    {
      const latencies = [];
      let successCount = 0;
      let errorCount = 0;
      const totalRequests = 50;
      const concurrency = 5;

      const startTime = performance.now();
      const chunks = Math.ceil(totalRequests / concurrency);

      for (let c = 0; c < chunks; c++) {
        const batch = Array.from({ length: concurrency }, async (_, i) => {
          const reqStart = performance.now();
          try {
            let res;
            if (i % 3 === 0) {
              res = await request
                .get("/availability")
                .query({ checkIn: "2026-12-01", checkOut: "2026-12-04", lodgeId: testLodge.id, roomTypeIds: [testRoomType.id, testRoom2.roomTypeId] });
            } else if (i % 3 === 1) {
              res = await request
                .get("/bookings/me")
                .set("Authorization", `Bearer ${customerToken}`);
            } else {
              res = await request
                .get("/admin/analytics/overview")
                .query({ startDate: "2026-01-01", endDate: "2026-12-31" })
                .set("Authorization", `Bearer ${adminToken}`);
            }
            const duration = performance.now() - reqStart;
            latencies.push(duration);
            if (res.status === 200) successCount++;
            else errorCount++;
          } catch {
            errorCount++;
          }
        });
        await Promise.all(batch);
      }

      const totalTimeSec = (performance.now() - startTime) / 1000;
      const rps = Number((totalRequests / totalTimeSec).toFixed(1));
      const stats = calculateStats(latencies);

      profileResults.push({
        profile: "Profile A — Normal Traffic",
        vus: 5,
        totalRequests,
        rps,
        ...stats,
        successCount,
        conflictCount: 0,
        errorCount,
      });
      console.log(`  Done: ${totalRequests} reqs, ${rps} RPS, p50: ${stats.p50}ms, p95: ${stats.p95}ms, Errors: ${errorCount}`);
    }

    // ========================================================================
    // PROFILE B: Moderate Traffic (20 concurrent workers)
    // ========================================================================
    console.log("▶ Running Profile B: Moderate Traffic (20 VUs, availability & history)...");
    {
      const latencies = [];
      let successCount = 0;
      let errorCount = 0;
      const totalRequests = 100;
      const concurrency = 20;

      const startTime = performance.now();
      const chunks = Math.ceil(totalRequests / concurrency);

      for (let c = 0; c < chunks; c++) {
        const batch = Array.from({ length: concurrency }, async () => {
          const reqStart = performance.now();
          try {
            const res = await request
              .get("/availability")
              .query({ checkIn: "2026-12-05", checkOut: "2026-12-08", lodgeId: testLodge.id });
            const duration = performance.now() - reqStart;
            latencies.push(duration);
            if (res.status === 200) successCount++;
            else errorCount++;
          } catch {
            errorCount++;
          }
        });
        await Promise.all(batch);
      }

      const totalTimeSec = (performance.now() - startTime) / 1000;
      const rps = Number((totalRequests / totalTimeSec).toFixed(1));
      const stats = calculateStats(latencies);

      profileResults.push({
        profile: "Profile B — Moderate Traffic",
        vus: 20,
        totalRequests,
        rps,
        ...stats,
        successCount,
        conflictCount: 0,
        errorCount,
      });
      console.log(`  Done: ${totalRequests} reqs, ${rps} RPS, p50: ${stats.p50}ms, p95: ${stats.p95}ms, Errors: ${errorCount}`);
    }

    // ========================================================================
    // PROFILE C: Short Stress Test (50 concurrent workers)
    // ========================================================================
    console.log("▶ Running Profile C: Short Stress Test (50 VUs, read-heavy burst)...");
    {
      const latencies = [];
      let successCount = 0;
      let errorCount = 0;
      const totalRequests = 150;
      const concurrency = 50;

      const startTime = performance.now();
      const chunks = Math.ceil(totalRequests / concurrency);

      for (let c = 0; c < chunks; c++) {
        const batch = Array.from({ length: concurrency }, async () => {
          const reqStart = performance.now();
          try {
            const res = await request
              .get("/availability")
              .query({ checkIn: "2026-12-10", checkOut: "2026-12-12", lodgeId: testLodge.id });
            const duration = performance.now() - reqStart;
            latencies.push(duration);
            if (res.status === 200) successCount++;
            else errorCount++;
          } catch {
            errorCount++;
          }
        });
        await Promise.all(batch);
      }

      const totalTimeSec = (performance.now() - startTime) / 1000;
      const rps = Number((totalRequests / totalTimeSec).toFixed(1));
      const stats = calculateStats(latencies);

      profileResults.push({
        profile: "Profile C — Short Stress Test",
        vus: 50,
        totalRequests,
        rps,
        ...stats,
        successCount,
        conflictCount: 0,
        errorCount,
      });
      console.log(`  Done: ${totalRequests} reqs, ${rps} RPS, p50: ${stats.p50}ms, p95: ${stats.p95}ms, Errors: ${errorCount}`);
    }

    // ========================================================================
    // PROFILE D: Booking Contention (25 concurrent booking attempts on same room)
    // ========================================================================
    console.log("▶ Running Profile D: High Booking Contention (25 concurrent booking attempts)...");
    {
      const latencies = [];
      let successCount = 0;
      let conflictCount = 0;
      let rateLimitCount = 0;
      let errorCount = 0;
      const concurrency = 25;

      const startTime = performance.now();

      // Launch 25 simultaneous booking attempts on testRoom1 from 25 simulated customer IPs
      const bookingAttempts = Array.from({ length: concurrency }, async (_, i) => {
        const reqStart = performance.now();
        try {
          const res = await request
            .post("/bookings")
            .set("Authorization", `Bearer ${customerToken}`)
            .set("X-Forwarded-For", `192.168.1.${i + 1}`)
            .send({
              checkIn: "2026-12-20",
              checkOut: "2026-12-23",
              roomIds: [testRoom1.id],
              guestCount: 2,
              contactName: `Contender ${i + 1}`,
              contactPhone: "+919876543210",
              contactEmail: `contender_${i}@example.com`,
            });
          const duration = performance.now() - reqStart;
          latencies.push(duration);
          if (res.status === 201) successCount++;
          else if (res.status === 409) conflictCount++;
          else if (res.status === 429) rateLimitCount++;
          else errorCount++;
        } catch {
          errorCount++;
        }
      });

      await Promise.all(bookingAttempts);

      const totalTimeSec = (performance.now() - startTime) / 1000;
      const rps = Number((concurrency / totalTimeSec).toFixed(1));
      const stats = calculateStats(latencies);

      // Verify final DB state: Exactly 1 active booking must exist for testRoom1 in this date range
      const activeBookings = await prisma.bookingRoom.findMany({
        where: {
          roomId: testRoom1.id,
          booking: {
            checkInDate: new Date("2026-12-20T00:00:00.000Z"),
            checkOutDate: new Date("2026-12-23T00:00:00.000Z"),
            status: { in: ["PENDING", "CONFIRMED"] },
          },
        },
      });

      const doubleBookings = Math.max(0, activeBookings.length - 1);

      profileResults.push({
        profile: "Profile D — Booking Contention",
        vus: concurrency,
        totalRequests: concurrency,
        rps,
        ...stats,
        successCount,
        conflictCount,
        rateLimitCount,
        errorCount,
        doubleBookings,
      });

      console.log(`  Done: 25 attempts -> ${successCount} won (201), ${conflictCount} conflicts (409), ${rateLimitCount} rate-limited (429), ${errorCount} 500s`);
      console.log(`  Database verification: ${activeBookings.length} active booking(s) recorded. Double bookings: ${doubleBookings}`);
    }

    console.log("\n==============================================================");
    console.log("📊 LOAD TESTING RESULTS SUMMARY TABLE");
    console.log("==============================================================");
    console.table(profileResults);

    console.log("\nJSON Summary:");
    console.log(JSON.stringify(profileResults, null, 2));

  } finally {
    // Cleanup fixtures
    console.log("\nCleaning up benchmark fixtures...");
    try {
      if (testLodge) {
        await prisma.refund.deleteMany({
          where: { payment: { booking: { bookingRooms: { some: { room: { lodgeId: testLodge.id } } } } } },
        });
        await prisma.payment.deleteMany({
          where: { booking: { bookingRooms: { some: { room: { lodgeId: testLodge.id } } } } },
        });
        await prisma.bookingRoom.deleteMany({
          where: { room: { lodgeId: testLodge.id } },
        });
        await prisma.booking.deleteMany({
          where: { contactEmail: { contains: "contender_" } },
        });
        await prisma.room.deleteMany({ where: { lodgeId: testLodge.id } });
        await prisma.roomType.deleteMany({ where: { lodgeId: testLodge.id } });
        await prisma.lodge.delete({ where: { id: testLodge.id } });
      }
      if (customerUser) await prisma.user.delete({ where: { id: customerUser.id } });
      if (adminUser) await prisma.user.delete({ where: { id: adminUser.id } });
      console.log("✅ Cleanup complete.");
    } catch (e) {
      console.warn("Notice during cleanup:", e.message);
    }
  }

  process.exit(0);
}

runLoadProfiles().catch((err) => {
  console.error("Load testing error:", err);
  process.exit(1);
});
