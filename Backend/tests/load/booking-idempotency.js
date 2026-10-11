/* global __ENV */
import http from "k6/http";
import { check } from "k6";

export const options = {
  scenarios: {
    idempotent_retries: {
      executor: "per-vu-iterations",
      vus: 5,
      iterations: 3,
      maxDuration: "30s",
    },
  },
  thresholds: {
    http_req_duration: ["p(95)<500"],
    http_req_failed: ["rate<0.01"],
  },
};

const BASE_URL = __ENV.BASE_URL || "http://localhost:3000";
const TOKEN = __ENV.CUSTOMER_TOKEN || "";
const ROOM_ID = __ENV.TEST_ROOM_ID || "";
const IDEMPOTENCY_KEY = `idem-k6-${Date.now()}`;

export default function () {
  const payload = JSON.stringify({
    checkIn: "2026-12-15",
    checkOut: "2026-12-17",
    roomIds: [ROOM_ID],
    guestCount: 2,
    contactName: "Idempotent Tester",
    contactPhone: "+919876543210",
    contactEmail: "idem.test@example.com",
  });

  const params = {
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${TOKEN}`,
      "Idempotency-Key": IDEMPOTENCY_KEY,
    },
  };

  const res = http.post(`${BASE_URL}/bookings`, payload, params);

  check(res, {
    "status is 201": (r) => r.status === 201,
  });
}
