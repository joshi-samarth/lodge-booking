import express from "express";
import cookieParser from "cookie-parser";
import cors from "cors";
import { config } from "./config/index.js";
import { httpLogger } from "./utils/logger.js";
import authRoutes from "./modules/auth/auth.routes.js";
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

app.use("/auth", authRoutes);

app.use(notFoundHandler);
app.use(errorHandler);

export default app;