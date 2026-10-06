import express from "express";
import authRoutes from "./modules/auth/auth.routes.js";
import { errorHandler, notFoundHandler } from "./middlewares/error.middleware.js";

const app = express();

app.use(express.json());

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