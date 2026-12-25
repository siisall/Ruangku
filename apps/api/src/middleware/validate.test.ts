import { describe, expect, it } from "vitest";
import express from "express";
import request from "supertest";
import { z } from "zod";
import { validate } from "./validate.js";
import { queryBoolean } from "@ruangku/validation/common";

// Express 5 mem-parse ulang `req.query` pada setiap pembacaan. Middleware harus
// memastikan nilai yang sudah di-parse (default, koersi) itulah yang dilihat handler.
function appWith(schema: z.ZodType) {
  const app = express();
  app.get("/", validate({ query: schema }), (req, res) => {
    res.json(req.query);
  });
  return app;
}

describe("validate({ query })", () => {
  const schema = z.object({
    page: z.coerce.number().int().positive().default(1),
    pageSize: z.coerce.number().int().positive().default(20),
    from: z.coerce.date().optional(),
    unreadOnly: queryBoolean.optional(),
  });

  it("memberikan nilai default Zod ke handler", async () => {
    const res = await request(appWith(schema)).get("/");
    expect(res.body).toEqual({ page: 1, pageSize: 20 });
  });

  it("memberikan tipe hasil koersi ke handler", async () => {
    const res = await request(appWith(schema)).get(
      "/?page=3&pageSize=5&unreadOnly=false&from=2026-11-07",
    );
    expect(res.body).toEqual({
      page: 3,
      pageSize: 5,
      unreadOnly: false,
      from: "2026-11-07T00:00:00.000Z",
    });
  });

  it("menolak nilai tidak valid dengan VALIDATION_ERROR", async () => {
    const app = appWith(schema);
    app.use(((err, _req, res, _next) => {
      res.status(400).json({ code: (err as { code?: string }).code });
    }) as express.ErrorRequestHandler);
    const res = await request(app).get("/?page=zero");
    expect(res.status).toBe(400);
    expect(res.body.code).toBe("VALIDATION_ERROR");
  });
});
