import { Router } from "express";
import { validate } from "../../middleware/validate.js";
import { requireAuth } from "../../middleware/auth.js";
import { signupSchoolSchema, quickSignupSchoolSchema } from "@ruangku/validation/schools";
import * as controller from "./schools.controller.js";

export const schoolsRouter: Router = Router();

// Publik — tanpa auth: siapa saja dapat mengajukan pendaftaran sekolah.
schoolsRouter.post("/signup", validate({ body: signupSchoolSchema }), controller.signup);

// Wajib login — untuk pengguna yang sudah memiliki sesi (mis. baru masuk
// lewat Google) dan ingin mendaftarkan sekolah dalam satu langkah.
schoolsRouter.post(
  "/quick-signup",
  requireAuth,
  validate({ body: quickSignupSchoolSchema }),
  controller.quickSignup,
);

// Wajib login — mengembalikan sekolah yang dimiliki pengguna pemanggil (status apa pun),
// atau null jika belum pernah mengajukan. Dipakai oleh /welcome untuk menampilkan status
// pengajuan. Tersedia untuk semua role yang sudah login; API hanya mengembalikan sekolah milik sendiri.
schoolsRouter.get("/mine", requireAuth, controller.mine);
