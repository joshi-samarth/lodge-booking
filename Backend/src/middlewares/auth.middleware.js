import { AppError } from "../utils/appError.js";
import { verifyAccessToken } from "../utils/token.js";
import { prisma } from "../config/prisma.js";
import { ROLES, isValidRole } from "../utils/roles.js";

/**
 * Middleware to authenticate requests using JWT Bearer access token.
 */
export const authenticate = async (req, _res, next) => {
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
      !isValidRole(payload.role)
    ) {
      return next(new AppError("Invalid access token payload", 401));
    }

    req.user = {
      id: payload.sub,
      role: payload.role,
    };
  } catch {
    return next(new AppError("Invalid or expired access token", 401));
  }

  // Staff access is revocable immediately: a deactivated or re-roled receptionist loses access on the next
  // request instead of keeping it until the (15 min) access token expires.
  if (req.user.role === ROLES.RECEPTIONIST) {
    try {
      const staff = await prisma.user.findUnique({
        where: { id: req.user.id },
        select: { role: true, isActive: true },
      });
      if (!staff || !staff.isActive || staff.role !== ROLES.RECEPTIONIST) {
        return next(new AppError("Your staff account is inactive. Please contact the administrator.", 401));
      }
    } catch (err) {
      return next(err);
    }
  }

  next();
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
      isValidRole(payload.role)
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
