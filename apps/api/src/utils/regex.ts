// Kotak pencarian mengirim teks bebas. Harus dicocokkan secara literal — jangan pernah
// dikompilasi sebagai pola regex dari user (`(` yang tidak berpasangan bisa bikin error 500,
// dan pola tertentu bisa menyebabkan backtracking berdetik-detik).
export function escapeRegExp(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/gu, "\\$&");
}

export function searchPattern(q: string): RegExp {
  return new RegExp(escapeRegExp(q), "iu");
}

/**
 * Filter aksi audit-log: mencocokkan aksi yang diawali teks tertentu, sehingga
 * "school." menemukan school.signup, school.approve, … dan nama lengkap tetap
 * menemukan aksi itu saja. Di-anchor dan case-sensitive agar index action bisa
 * melayaninya; nama aksi huruf kecil semua, jadi input diubah ke huruf kecil.
 */
export function prefixPattern(text: string): RegExp {
  return new RegExp(`^${escapeRegExp(text.trim().toLocaleLowerCase())}`, "u");
}
