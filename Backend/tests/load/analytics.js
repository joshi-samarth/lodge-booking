/* global __ENV */
import http from "k6/http";
import { check, sleep } from "k6";

export const options = {
  stages: [
    { duration: "20s", target: 5 },
    { duration: "40s", target: 10 },
    { duration: "20s", target: 0 },
  ],
  thresholds: {
    http_req_duration: ["p(95)<800"],
    http_req_failed: ["rate<0.01"],
  },
};

const BASE_URL = __ENV.BASE_URL || "http://localhost:3000";
const ADMIN_TOKEN = __ENV.ADMIN_TOKEN || "";

export default function () {
  const params = {
    headers: {
      Authorization: `Bearer ${ADMIN_TOKEN}`,
    },
  };

  const res = http.get(
    `${BASE_URL}/admin/analytics/overview?startDate=2026-11-01&endDate=2026-11-30`,
    params
  );

  check(res, {
    "status is 200": (r) => r.status === 200,
    "has revenue object": (r) => {
      try {
        const body = JSON.parse(r.body);
        return body.success === true && typeof body.data.revenue === "object";
      } catch {
        return false;
      }
    },
  });

  sleep(1);
}
