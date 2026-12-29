import type { Metadata, Viewport } from "next";
import { Lexend, Merriweather, Ubuntu_Mono } from "next/font/google";
import { Toaster } from "@/components/ui/sonner";
import { ThemeProvider } from "@/components/theme-provider";
import { QueryProvider } from "@/providers/query-provider";
import { AuthProvider } from "@/providers/auth-provider";
import { JsonLd } from "@/components/seo/json-ld";
import { APP_NAME, APP_URL, TWITTER_HANDLE } from "@/lib/seo";
import { env } from "@/lib/env";
import "./globals.css";

const lexend = Lexend({
  subsets: ["latin"],
  variable: "--font-lexend",
  display: "swap",
});
const merriweather = Merriweather({
  subsets: ["latin"],
  weight: ["300", "400", "700", "900"],
  variable: "--font-merriweather",
  display: "swap",
});
const ubuntuMono = Ubuntu_Mono({
  subsets: ["latin"],
  weight: ["400", "700"],
  variable: "--font-ubuntu-mono",
  display: "swap",
});

export const metadata: Metadata = {
  metadataBase: new URL(APP_URL),
  title: {
    default: "Ruangku – Platform Manajemen Sekolah Modern",
    template: "%s · Ruangku",
  },
  description:
    "Ruangku adalah platform manajemen sekolah terpadu untuk kelas, sesi belajar, absensi, nilai, dan administrasi keuangan — satu tempat untuk siswa, guru, dan orang tua.",
  applicationName: APP_NAME,
  keywords: [
    "school management software",
    "student information system",
    "SIS",
    "school ERP",
    "attendance tracking",
    "fee management",
    "gradebook",
    "multi-tenant SIS",
  ],
  authors: [{ name: APP_NAME }],
  creator: APP_NAME,
  publisher: APP_NAME,
  alternates: { canonical: "/" },
  openGraph: {
    type: "website",
    url: APP_URL,
    siteName: APP_NAME,
    title: "Ruangku – Platform Manajemen Sekolah Modern",
    description:
      "Kelas interaktif dan pengalaman belajar fleksibel, dengan absensi, nilai, dan administrasi keuangan dalam satu platform sekolah.",
    images: [{ url: "/opengraph-image", width: 1200, height: 630, alt: APP_NAME }],
    locale: "id_ID",
  },
  twitter: {
    card: "summary_large_image",
    site: TWITTER_HANDLE,
    creator: TWITTER_HANDLE,
    title: "Ruangku – Platform Manajemen Sekolah Modern",
    description:
      "Kelas interaktif dan pengalaman belajar fleksibel, dengan absensi, nilai, dan administrasi keuangan dalam satu platform sekolah.",
    images: ["/twitter-image"],
  },
  robots: {
    index: true,
    follow: true,
    googleBot: {
      index: true,
      follow: true,
      "max-snippet": -1,
      "max-image-preview": "large",
      "max-video-preview": -1,
    },
  },
  icons: { icon: "/icon", apple: "/apple-icon" },
  manifest: "/manifest.webmanifest",
  verification: process.env.GOOGLE_SITE_VERIFICATION
    ? { google: process.env.GOOGLE_SITE_VERIFICATION }
    : undefined,
  // Verifikasi situs AdSense. Meta tag saja tidak menampilkan iklan — script
  // iklan hanya dimuat di halaman marketing (components/seo/adsense.tsx).
  other: env.ADSENSE_CLIENT ? { "google-adsense-account": env.ADSENSE_CLIENT } : undefined,
};

export const viewport: Viewport = {
  themeColor: [
    { media: "(prefers-color-scheme: light)", color: "#27c4e5" },
    { media: "(prefers-color-scheme: dark)", color: "#121820" },
  ],
  width: "device-width",
  initialScale: 1,
};

const organizationLd = {
  "@context": "https://schema.org",
  "@type": "Organization",
  name: APP_NAME,
  url: APP_URL,
  logo: `${APP_URL}/icon`,
  sameAs: [`https://twitter.com/${TWITTER_HANDLE.replace(/^@/u, "")}`],
  description:
    "Ruangku adalah platform manajemen sekolah terpadu untuk kelas, sesi belajar, absensi, nilai, dan administrasi keuangan.",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html
      lang="id"
      className={`${lexend.variable} ${merriweather.variable} ${ubuntuMono.variable}`}
      suppressHydrationWarning
    >
      <body className="bg-background text-foreground min-h-dvh antialiased">
        <ThemeProvider>
          <QueryProvider>
            <AuthProvider>{children}</AuthProvider>
          </QueryProvider>
          <Toaster richColors position="top-right" />
        </ThemeProvider>
        <JsonLd json={organizationLd} />
      </body>
    </html>
  );
}
