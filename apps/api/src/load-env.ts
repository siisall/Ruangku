// Memuat file environment sebelum kode lain membaca process.env. Import file ini
// paling pertama sebagai side effect: `import "./load-env.js";` — ES module
// mengevaluasi import sebelum kode di file pemanggilnya, jadi memanggil dotenv
// langsung di file entry akan telat karena module lain sudah terlanjur dimuat.
//
// dotenv tidak pernah menimpa key yang sudah ter-set, jadi file pertama yang
// mendefinisikan key yang menang, dan variabel dari host (Render, Railway, CI)
// mengalahkan semua file.
//
//   production   apps/api/.env.production.local  (di-ignore git: secret asli)
//                apps/api/.env.production        (di-commit: API key, secret kosong)
//   development  test.env                       (di-ignore git: secret lokal)
//                .env                            (di-commit: template lengkap)
//
// Path di-resolve dari file ini, sehingga jalan dari src/ (tsx) maupun dist/ (node).

import { config } from "dotenv";
import { fileURLToPath } from "node:url";
import { dirname, resolve } from "node:path";

const APP_ROOT = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const REPO_ROOT = resolve(APP_ROOT, "../..");

const files =
  process.env.NODE_ENV === "production"
    ? [resolve(APP_ROOT, ".env.production.local"), resolve(APP_ROOT, ".env.production")]
    : [resolve(REPO_ROOT, "test.env"), resolve(REPO_ROOT, ".env")];

for (const path of files) config({ path, quiet: true });
