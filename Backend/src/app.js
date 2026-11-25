import express from "express";
import cookieParser from "cookie-parser";
import cors from "cors";
import { config, isOriginAllowed } from "./config/index.js";
import { httpLogger } from "./utils/logger.js";
import authRoutes from "./modules/auth/auth.routes.js";
import userRoutes from "./modules/user/user.routes.js";
import lodgeRoutes from "./modules/lodge/lodge.routes.js";
import roomTypeRoutes from "./modules/roomType/roomType.routes.js";
import roomRoutes from "./modules/room/room.routes.js";
import amenityRoutes from "./modules/amenity/amenity.routes.js";
import imageRoutes from "./modules/image/image.routes.js";
import roomBlockRoutes from "./modules/roomBlock/roomBlock.routes.js";
import cancellationRuleRoutes from "./modules/cancellationRule/cancellationRule.routes.js";
import availabilityRoutes from "./modules/availability/availability.routes.js";
import bookingRoutes, { adminBookingRouter } from "./modules/booking/booking.routes.js";
import { paymentRouter, webhookRouter, adminPaymentRouter } from "./modules/payment/payment.routes.js";
import { notificationAdminRouter } from "./modules/notification/notification.routes.js";
import reviewRoutes, { adminReviewRouter } from "./modules/review/review.routes.js";
import analyticsRouter from "./modules/analytics/analytics.routes.js";
import frontDeskRoutes from "./modules/frontDesk/frontDesk.routes.js";
import { adminStaffRouter } from "./modules/staff/staff.routes.js";
import { errorHandler, notFoundHandler } from "./middlewares/error.middleware.js";

import helmet from "helmet";
import { AppError } from "./utils/appError.js";
import { apiLimiter } from "./middlewares/rateLimiter.middleware.js";

const app = express();

app.disable("x-powered-by");
app.set("trust proxy", 1);

app.use(httpLogger);

app.use(
  helmet({
    crossOriginResourcePolicy: { policy: "cross-origin" },
    crossOriginOpenerPolicy: { policy: "same-origin-allow-popups" },
    contentSecurityPolicy: false,
  })
);

// CORS must run BEFORE the rate limiter. Otherwise a rate-limited (429) response carries no
// Access-Control-Allow-Origin header and the browser reports it as a CORS failure, which hides the real
// cause and breaks login/refresh for the whole client.
app.use(
  cors({
    origin: (origin, callback) => {
      if (!origin || isOriginAllowed(origin, config.allowedOrigins)) {
        callback(null, true);
      } else {
        callback(new AppError("CORS policy violation: Origin not allowed", 403), false);
      }
    },
    credentials: true,
    maxAge: 600, // browsers may cache preflight answers for 10 minutes (fewer OPTIONS requests)
  })
);

app.use(apiLimiter);

// CSRF Defense: Validate Origin and Referer for state-changing requests (POST, PUT, PATCH, DELETE)
// Allows legitimate server-to-server requests without Origin or Referer (e.g. webhooks, backend tests)
app.use((req, _res, next) => {
  if (["GET", "HEAD", "OPTIONS"].includes(req.method)) {
    return next();
  }

  const originHeader = req.headers.origin;
  const refererHeader = req.headers.referer;

  // 1. If Origin header is present, it must match an allowed origin
  if (originHeader) {
    if (isOriginAllowed(originHeader, config.allowedOrigins)) {
      return next();
    }
    return next(new AppError("CORS policy violation: Origin not allowed", 403));
  }

  // 2. If Origin is absent, check Referer header if present
  if (refererHeader) {
    try {
      const refererOrigin = new URL(refererHeader).origin;
      if (isOriginAllowed(refererOrigin, config.allowedOrigins)) {
        return next();
      }
      return next(new AppError("CORS policy violation: Origin not allowed", 403));
    } catch {
      return next(new AppError("CORS policy violation: Origin not allowed", 403));
    }
  }

  // 3. Server-to-server requests without Origin or Referer are allowed to proceed
  next();
});

app.use(
  express.json({
    limit: "1mb",
    verify: (req, _res, buf) => {
      req.rawBody = buf;
    },
  })
);
app.use(express.urlencoded({ extended: true, limit: "1mb" }));
app.use(cookieParser());

// Health endpoint
app.get("/health", (_req, res) => {
  res.status(200).json({
    status: "ok",
    timestamp: new Date().toISOString(),
    uptime: process.uptime(),
  });
});

// Application Module Routes
app.use("/auth", authRoutes);
app.use("/users", userRoutes);
app.use("/lodges", lodgeRoutes);
app.use("/room-types", roomTypeRoutes);
app.use("/rooms", roomRoutes);
app.use("/amenities", amenityRoutes);
app.use("/images", imageRoutes);
app.use("/room-blocks", roomBlockRoutes);
app.use("/cancellation-rules", cancellationRuleRoutes);
app.use("/availability", availabilityRoutes);
app.use("/bookings", bookingRoutes);
app.use("/payments", paymentRouter);
app.use("/webhooks", webhookRouter);
app.use("/admin", adminPaymentRouter);
app.use("/admin", adminBookingRouter);
app.use("/admin", notificationAdminRouter);
app.use("/admin", adminReviewRouter);
app.use("/admin", adminStaffRouter);
app.use("/admin/analytics", analyticsRouter);
app.use("/front-desk", frontDeskRoutes);
app.use("/reviews", reviewRoutes);

app.use(notFoundHandler);
app.use(errorHandler);

export default app;