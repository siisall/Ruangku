// Satu-satunya cara resmi untuk memancarkan JSON-LD di halaman Ruangku.
// Gunakan Server Component ini daripada menulis tag <script> mentah.

export function JsonLd({ json }: { json: Record<string, unknown> }) {
  return (
    <script
      type="application/ld+json"
      // JSON.stringify tanpa replacer aman — kita encode karakter `<`
      // agar urutan penutup </script> tidak bisa memutus tag script.
      dangerouslySetInnerHTML={{ __html: JSON.stringify(json).replace(/</g, "\\u003c") }}
    />
  );
}
