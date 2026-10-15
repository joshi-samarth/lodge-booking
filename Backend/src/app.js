import express from "express";
import cookieParser from "cookie-parser";
import cors from "cors";
import { config } from "./config/index.js";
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

app.use(apiLimiter);

const allowedOrigins = [
  config.frontendUrl,
  "http://localhost:5173",
  "http://127.0.0.1:5173",
  "http://localhost:3000",
].filter(Boolean);

app.use(
  cors({
    origin: (origin, callback) => {
      if (!origin || allowedOrigins.includes(origin)) {
        callback(null, true);
      } else {
        callback(new AppError("CORS policy violation: Origin not allowed", 403), false);
      }
    },
    credentials: true,
  })
);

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
app.use("/admin/analytics", analyticsRouter);
app.use("/reviews", reviewRoutes);

app.use(notFoundHandler);
app.use(errorHandler);

export default app;