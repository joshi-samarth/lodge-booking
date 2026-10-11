import { AppError } from "../utils/appError.js";
import { verifyAccessToken } from "../utils/token.js";

/**
 * Middleware to authenticate requests using JWT Bearer access token.
 */
export const authenticate = (req, _res, next) => {
  const authHeader = req.headers.authorization;

  if (!authHeader || !authHeader.startsWith("Bearer ")) {
    return next(
      new AppError("Authentication required. Please provide a valid access token.", 401)
    );
  }

  const token = authHeader.split(" ")[1];

  try {
    const payload = verifyAccessToken(token);

    if (
      !payload ||
      typeof payload !== "object" ||
      !payload.sub ||
      typeof payload.sub !== "string" ||
      !payload.role ||
      typeof payload.role !== "string" ||
      !["CUSTOMER", "ADMIN"].includes(payload.role)
    ) {
      return next(new AppError("Invalid access token payload", 401));
    }

    req.user = {
      id: payload.sub,
      role: payload.role,
    };

    next();
  } catch {
    return next(new AppError("Invalid or expired access token", 401));
  }
};

/**
 * Optional authentication middleware.
 * Attaches req.user if a valid Bearer token is supplied, but proceeds as guest if unauthenticated.
 */
export const optionalAuthenticate = (req, _res, next) => {
  const authHeader = req.headers.authorization;

  if (!authHeader || !authHeader.startsWith("Bearer ")) {
    return next();
  }

  const token = authHeader.split(" ")[1];

  try {
    const payload = verifyAccessToken(token);

    if (
      payload &&
      typeof payload === "object" &&
      typeof payload.sub === "string" &&
      typeof payload.role === "string" &&
      ["CUSTOMER", "ADMIN"].includes(payload.role)
    ) {
      req.user = {
        id: payload.sub,
        role: payload.role,
      };
    }
  } catch {
    // Ignore verification errors for optional authentication
  }

  next();
};

/**
 * Role-Based Access Control (RBAC) middleware factory.
 * @param {...string} allowedRoles - UserRole strings allowed (e.g. 'ADMIN', 'CUSTOMER')
 */
export const authorizeRoles = (...allowedRoles) => {
  return (req, _res, next) => {
    if (!req.user || !req.user.role) {
      return next(new AppError("Authentication required", 401));
    }

    if (!allowedRoles.includes(req.user.role)) {
      return next(new AppError("Access denied. Insufficient permissions.", 403));
    }

    next();
  };
};
