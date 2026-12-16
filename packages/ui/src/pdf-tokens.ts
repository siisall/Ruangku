// Token warna yang sesuai brand untuk dokumen @react-pdf/renderer.
// Menggunakan format hex biasa (renderer PDF tidak mendukung OKLCH).

export const tokens = {
  brand: "#3457D5",
  brandFg: "#FFFFFF",
  foreground: "#0F172A",
  muted: "#64748B",
  border: "#E2E8F0",
  background: "#FFFFFF",
  success: "#16A34A",
  warning: "#D97706",
  danger: "#DC2626",
  info: "#0284C7",
  radius: 6,
  fontFamily: "Inter",
} as const;

export type PdfTokens = typeof tokens;
