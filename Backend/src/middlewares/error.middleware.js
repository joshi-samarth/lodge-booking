import { AppError } from "../utils/appError.js";
import { logger } from "../utils/logger.js";

export const notFoundHandler = (req, _res, next) => {
  next(new AppError(`Route ${req.originalUrl} not found`, 404));
};

export const errorHandler = (err, req, res, _next) => {
  const isProd = process.env.NODE_ENV === "production";
  let statusCode = err instanceof AppError ? err.statusCode : (err.status || 500);

  // PostgreSQL invalid UUID lookup corresponds to a non-existent resource
  if (
    err.code === "P2023" ||
    (typeof err.message === "string" && err.message.includes("invalid input syntax for type uuid"))
  ) {
    statusCode = 404;
    err.message = "Resource not found";
  }

  // In production, mask unexpected internal 500 error messages to prevent DB/system disclosure
  const message = err instanceof AppError
    ? err.message
    : (statusCode === 404 ? (err.message || "Resource not found") : (isProd && statusCode === 500 ? "Internal Server Error" : (err.message || "Internal Server Error")));
  const errors = err instanceof AppError ? err.errors : undefined;

  logger.error({
    reqId: req.id,
    method: req.method,
    url: req.originalUrl,
    statusCode,
    message: err.message,
    err: {
      name: err.name,
      message: err.message,
      stack: !isProd ? err.stack : undefined,
    },
  });

  res.status(statusCode).json({
    success: false,
    message,
    ...(errors && { errors }),
  });
};