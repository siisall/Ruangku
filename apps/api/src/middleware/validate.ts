import type { RequestHandler } from "express";
import type { ZodSchema } from "zod";
import { AppError } from "../utils/envelope.js";

interface Schemas {
  body?: ZodSchema;
  query?: ZodSchema;
  params?: ZodSchema;
}

export function validate({ body, query, params }: Schemas): RequestHandler {
  return (req, _res, next) => {
    try {
      if (body) {
        const parsed = body.safeParse(req.body);
        if (!parsed.success) {
          throw new AppError(
            "VALIDATION_ERROR",
            "Invalid request body.",
            400,
            parsed.error.flatten(),
          );
        }
        (req as { body: unknown }).body = parsed.data;
      }
      if (query) {
        const parsed = query.safeParse(req.query);
        if (!parsed.success) {
          throw new AppError(
            "VALIDATION_ERROR",
            "Invalid query string.",
            400,
            parsed.error.flatten(),
          );
        }
        // Express 5 mendefinisikan `req.query` sebagai getter yang mem-parse ulang URL
        // pada setiap pembacaan, sehingga mutasi objek yang dikembalikan akan hilang.
        // Timpa getter dengan properti sendiri berisi nilai ter-parse: handler kemudian
        // membaca default dan tipe hasil koersi Zod (number, date, boolean).
        Object.defineProperty(req, "query", {
          value: parsed.data,
          writable: true,
          configurable: true,
          enumerable: true,
        });
      }
      if (params) {
        const parsed = params.safeParse(req.params);
        if (!parsed.success) {
          throw new AppError(
            "VALIDATION_ERROR",
            "Invalid path params.",
            400,
            parsed.error.flatten(),
          );
        }
        Object.assign(req.params, parsed.data);
      }
      next();
    } catch (err) {
      next(err);
    }
  };
}
