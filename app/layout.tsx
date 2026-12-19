import type { Metadata, Viewport } from "next";
import { Alexandria } from "next/font/google";
import "./globals.css";

const alexandria = Alexandria({ subsets: ["arabic", "latin"], display: "swap" });

export const metadata: Metadata = {
  title: "مقاس الجواز",
  description: "اضبط صورة جواز سفرك على المقاس والحجم المطلوبين، داخل متصفحك.",
};

export const viewport: Viewport = { themeColor: "#0c4a3b" };

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="ar" dir="rtl" className={alexandria.className}>
      <body>{children}</body>
    </html>
  );
}
