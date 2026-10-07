import { ZodError } from "zod";
import { AppError } from "../utils/appError.js";

export const validateRequest = (schema) => {
  return async (req, _res, next) => {
    try {
      const parsed = await schema.parseAsync({
        body: req.body,
        query: req.query,
        params: req.params,
      });

      if (parsed.body !== undefined) req.body = parsed.body;
      if (parsed.query !== undefined && parsed.query !== null) {
        Object.assign(req.query, parsed.query);
      }
      if (parsed.params !== undefined && parsed.params !== null) {
        Object.assign(req.params, parsed.params);
      }

      next();
    } catch (error) {
      if (error instanceof ZodError) {
        const formattedErrors = error.issues.map((issue) => ({
          field: issue.path.join(".").replace(/^body\.|^query\.|^params\./, ""),
          message: issue.message,
        }));
        next(new AppError("Validation failed", 400, formattedErrors));
      } else {
        next(error);
      }
    }
  };
};