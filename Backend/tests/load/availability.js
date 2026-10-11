/* global __ENV */
import http from "k6/http";
import { check, sleep } from "k6";

export const options = {
  stages: [
    { duration: "30s", target: 10 },
    { duration: "1m", target: 20 },
    { duration: "30s", target: 0 },
  ],
  thresholds: {
    http_req_duration: ["p(95)<800"], // 95% of requests must complete below 800ms
    http_req_failed: ["rate<0.01"],   // Less than 1% errors
  },
};

const BASE_URL = __ENV.BASE_URL || "http://localhost:3000";

export default function () {
  const checkIn = "2026-12-01";
  const checkOut = "2026-12-04";

  const res = http.get(`${BASE_URL}/availability?checkIn=${checkIn}&checkOut=${checkOut}&adults=2`);

  check(res, {
    "status is 200": (r) => r.status === 200,
    "has rooms array": (r) => {
      try {
        const body = JSON.parse(r.body);
        return body.success === true && Array.isArray(body.data.rooms);
      } catch {
        return false;
      }
    },
  });

  sleep(0.5);
}
