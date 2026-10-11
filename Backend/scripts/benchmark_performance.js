import { prisma } from "../src/config/prisma.js";
import { availabilityService } from "../src/modules/availability/availability.service.js";
import { bookingService } from "../src/modules/booking/booking.service.js";
import { analyticsService } from "../src/modules/analytics/analytics.service.js";
import argon2 from "argon2";

async function runBenchmark() {
  console.log("==============================================================");
  console.log("🚀 STARTING COMPREHENSIVE DATABASE PERFORMANCE PROFILING");
  console.log("==============================================================\n");

  // Step 1: Ensure deterministic benchmark seed data
  console.log("1. Setting up benchmark fixtures...");
  let lodge = await prisma.lodge.findFirst({
    where: { name: "Benchmark Performance Lodge" },
  });

  if (!lodge) {
    lodge = await prisma.lodge.create({
      data: {
        name: "Benchmark Performance Lodge",
        description: "Benchmark testing lodge",
        phone: "+919876543210",
        email: "bench@lodge.com",
        addressLine: "123 Benchmark Way",
        city: "Goa",
        state: "Goa",
        country: "India",
        pincode: "403001",
        checkInTime: "14:00",
        checkOutTime: "11:00",
      },
    });
  }

  let roomType = await prisma.roomType.findFirst({
    where: { lodgeId: lodge.id, slug: "bench-deluxe" },
  });

  if (!roomType) {
    roomType = await prisma.roomType.create({
      data: {
        lodgeId: lodge.id,
        name: "Benchmark Deluxe",
        slug: "bench-deluxe",
      },
    });
  }

  // Ensure 15 benchmark physical rooms
  const existingRooms = await prisma.room.findMany({
    where: { lodgeId: lodge.id },
  });

  if (existingRooms.length < 15) {
    console.log(`Creating ${15 - existingRooms.length} benchmark rooms...`);
    for (let i = existingRooms.length + 1; i <= 15; i++) {
      await prisma.room.create({
        data: {
          lodgeId: lodge.id,
          roomTypeId: roomType.id,
          roomNumber: `BM-${100 + i}`,
          name: `Benchmark Suite ${100 + i}`,
          pricePerNight: 2000 + i * 100,
          maxAdults: 2,
          maxChildren: 1,
          maxOccupancy: 3,
          status: "ACTIVE",
        },
      });
    }
  }

  const allRooms = await prisma.room.findMany({
    where: { lodgeId: lodge.id },
  });

  // Ensure benchmark user
  const pwdHash = await argon2.hash("Benchmark123!");
  let user = await prisma.user.findUnique({
    where: { email: "bench.user@example.com" },
  });
  if (!user) {
    user = await prisma.user.create({
      data: {
        name: "Benchmark User",
        email: "bench.user@example.com",
        passwordHash: pwdHash,
        role: "CUSTOMER",
        emailVerified: true,
      },
    });
  }

  // Check existing benchmark bookings count
  const existingBookingsCount = await prisma.booking.count({
    where: { userId: user.id },
  });

  if (existingBookingsCount < 100) {
    console.log(`Seeding historical benchmark bookings (current: ${existingBookingsCount}, target: 100)...`);
    const now = Date.now();
    for (let i = existingBookingsCount; i < 100; i++) {
      const dayOffset = (i % 60) + 1;
      const inDate = new Date(now - dayOffset * 24 * 60 * 60 * 1000);
      const outDate = new Date(inDate.getTime() + 2 * 24 * 60 * 60 * 1000);
      const room = allRooms[i % allRooms.length];
      const isConfirmed = i % 3 !== 0;

      const bk = await prisma.booking.create({
        data: {
          bookingNumber: `BM-BK-${i}-${Date.now().toString(36)}`,
          userId: user.id,
          contactName: "Benchmark Guest",
          contactPhone: "+919876543210",
          contactEmail: user.email,
          checkInDate: inDate,
          checkOutDate: outDate,
          status: isConfirmed ? "CONFIRMED" : "CANCELLED",
          stayStatus: isConfirmed ? "CHECKED_OUT" : "NOT_CHECKED_IN",
          subtotal: Number(room.pricePerNight) * 2,
          totalAmount: Number(room.pricePerNight) * 2,
          confirmedAt: isConfirmed ? inDate : null,
          cancelledAt: !isConfirmed ? inDate : null,
          createdAt: inDate,
          bookingRooms: {
            create: [
              {
                roomId: room.id,
                pricePerNight: room.pricePerNight,
                adults: 2,
                children: 0,
              },
            ],
          },
        },
      });

      if (isConfirmed) {
        await prisma.payment.create({
          data: {
            bookingId: bk.id,
            amount: bk.totalAmount,
            method: "RAZORPAY",
            status: "SUCCESS",
            providerOrderId: `order_bench_${bk.id}`,
            providerPaymentId: `pay_bench_${bk.id}`,
            capturedAt: inDate,
            createdAt: inDate,
          },
        });
      }
    }
  }

  console.log("✅ Fixtures verified. Commencing benchmark measurements...\n");

  // Helper for timing
  const measure = async (name, fn, iterations = 10) => {
    // Warmup
    await fn();
    const times = [];
    for (let i = 0; i < iterations; i++) {
      const start = process.hrtime.bigint();
      await fn();
      const end = process.hrtime.bigint();
      times.push(Number(end - start) / 1e6); // milliseconds
    }
    times.sort((a, b) => a - b);
    const mean = times.reduce((acc, t) => acc + t, 0) / times.length;
    const p95 = times[Math.floor(times.length * 0.95)];
    const min = times[0];
    const max = times[times.length - 1];
    return { name, mean: Number(mean.toFixed(2)), p95: Number(p95.toFixed(2)), min: Number(min.toFixed(2)), max: Number(max.toFixed(2)) };
  };

  const results = [];

  // Benchmark 1: Availability Search
  results.push(
    await measure("1. Room Availability Search", async () => {
      await availabilityService.getAvailability({
        checkIn: "2026-12-01",
        checkOut: "2026-12-04",
        lodgeId: lodge.id,
        adults: 2,
      });
    })
  );

  // Benchmark 2: Customer Booking History List
  results.push(
    await measure("2. Customer Booking List (/bookings/me)", async () => {
      await bookingService.getUserBookings(user.id, { page: 1, limit: 10 });
    })
  );

  // Benchmark 3: Admin Booking List
  results.push(
    await measure("3. Admin Booking List (/bookings/admin)", async () => {
      await bookingService.getAdminBookings({ page: 1, limit: 20 });
    })
  );

  // Benchmark 4: Analytics Overview KPIs
  results.push(
    await measure("4. Analytics Overview (/admin/analytics/overview)", async () => {
      await analyticsService.getOverview({
        startDate: "2026-08-01",
        endDate: "2026-10-31",
        lodgeId: lodge.id,
      });
    })
  );

  // Benchmark 5: Analytics Revenue Trends
  results.push(
    await measure("5. Revenue Trends (/admin/analytics/revenue-trends)", async () => {
      await analyticsService.getRevenueTrends({
        startDate: "2026-08-01",
        endDate: "2026-10-31",
        lodgeId: lodge.id,
      });
    })
  );

  // Benchmark 6: Room Performance Report
  results.push(
    await measure("6. Room Performance (/admin/analytics/room-performance)", async () => {
      await analyticsService.getRoomPerformance({
        startDate: "2026-08-01",
        endDate: "2026-10-31",
        lodgeId: lodge.id,
      });
    })
  );

  // Benchmark 7: CSV Report Generation
  results.push(
    await measure("7. CSV Revenue Report Export", async () => {
      await analyticsService.exportReport({
        reportType: "revenue",
        startDate: "2026-08-01",
        endDate: "2026-10-31",
        lodgeId: lodge.id,
      });
    })
  );

  console.log("==============================================================");
  console.log("📊 PERFORMANCE BENCHMARK RESULTS SUMMARY");
  console.log("==============================================================");
  console.table(results);

  // Output JSON for machine comparison
  console.log("\nJSON Output:");
  console.log(JSON.stringify(results, null, 2));

  await prisma.$disconnect();
}

runBenchmark().catch((err) => {
  console.error("Benchmark error:", err);
  process.exit(1);
});
