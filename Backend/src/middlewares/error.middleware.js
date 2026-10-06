import { AppError } from "../utils/appError.js";
import { logger } from "../utils/logger.js";

export const notFoundHandler = (req, _res, next) => {
  next(new AppError(`Route ${req.originalUrl} not found`, 404));
};

export const errorHandler = (err, req, res, _next) => {
  const statusCode = err instanceof AppError ? err.statusCode : 500;
  const message = err.message || "Internal Server Error";
  const errors = err instanceof AppError ? err.errors : undefined;

  logger.error({
    reqId: req.id,
    method: req.method,
    url: req.originalUrl,
    statusCode,
    message,
    err: {
      name: err.name,
      message: err.message,
      stack: process.env.NODE_ENV === "development" ? err.stack : undefined,
    },
  });

  res.status(statusCode).json({
    success: false,
    message,
    ...(errors && { errors }),
  });
};