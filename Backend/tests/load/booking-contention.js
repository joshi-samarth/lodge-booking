/* global __ENV */
import http from "k6/http";
import { check } from "k6";

export const options = {
  scenarios: {
    contention: {
      executor: "shared-iterations",
      vus: 20,
      iterations: 20,
      maxDuration: "30s",
    },
  },
  thresholds: {
    http_req_failed: ["rate<0.99"], // We expect 1 success and 19 conflicts (409)
  },
};

const BASE_URL = __ENV.BASE_URL || "http://localhost:3000";
const TOKEN = __ENV.CUSTOMER_TOKEN || "";
const ROOM_ID = __ENV.TEST_ROOM_ID || "";

export default function () {
  const payload = JSON.stringify({
    checkIn: "2026-12-10",
    checkOut: "2026-12-12",
    roomIds: [ROOM_ID],
    guestCount: 2,
    contactName: "Load Tester",
    contactPhone: "+919876543210",
    contactEmail: "load.test@example.com",
  });

  const params = {
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${TOKEN}`,
    },
  };

  const res = http.post(`${BASE_URL}/bookings`, payload, params);

  check(res, {
    "status is 201 or 409": (r) => r.status === 201 || r.status === 409,
    "no 500 server errors": (r) => r.status !== 500,
  });
}
