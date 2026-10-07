import express from "express";
import cookieParser from "cookie-parser";
import cors from "cors";
import { config } from "./config/index.js";
import { httpLogger } from "./utils/logger.js";
import authRoutes from "./modules/auth/auth.routes.js";
import lodgeRoutes from "./modules/lodge/lodge.routes.js";
import roomTypeRoutes from "./modules/roomType/roomType.routes.js";
import roomRoutes from "./modules/room/room.routes.js";
import amenityRoutes from "./modules/amenity/amenity.routes.js";
import imageRoutes from "./modules/image/image.routes.js";
import roomBlockRoutes from "./modules/roomBlock/roomBlock.routes.js";
import cancellationRuleRoutes from "./modules/cancellationRule/cancellationRule.routes.js";
import { errorHandler, notFoundHandler } from "./middlewares/error.middleware.js";

const app = express();

app.use(httpLogger);

app.use(
  cors({
    origin: config.frontendUrl,
    credentials: true,
  })
);

app.use(express.json());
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
app.use("/lodges", lodgeRoutes);
app.use("/room-types", roomTypeRoutes);
app.use("/rooms", roomRoutes);
app.use("/amenities", amenityRoutes);
app.use("/images", imageRoutes);
app.use("/room-blocks", roomBlockRoutes);
app.use("/cancellation-rules", cancellationRuleRoutes);

app.use(notFoundHandler);
app.use(errorHandler);

export default app;