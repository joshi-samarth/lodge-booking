import { AppError } from "../utils/appError.js";

export const notFoundHandler = (req, _res, next) => {
  next(new AppError(`Route ${req.originalUrl} not found`, 404));
};

export const errorHandler = (err, _req, res, _next) => {
  const statusCode = err instanceof AppError ? err.statusCode : 500;
  const message = err.message || "Internal Server Error";
  const errors = err instanceof AppError ? err.errors : undefined;

  res.status(statusCode).json({
    success: false,
    message,
    ...(errors && { errors }),
  });
};