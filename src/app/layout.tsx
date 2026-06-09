import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "VA Stack - Multi-Layer Privacy Architecture",
  description: "Innovative privacy-preserving AI with automatic sensitivity detection and 5 privacy levels.",
  keywords: ["privacy", "AI", "machine learning", "data protection", "security", "local LLM", "differential privacy"],
  authors: [{ name: "VA Stack Team" }],
  openGraph: {
    title: "VA Stack - Multi-Layer Privacy Architecture",
    description: "Innovative privacy-preserving AI with automatic sensitivity detection",
    type: "website",
    locale: "en_US",
  },
  twitter: {
    card: "summary_large_image",
    title: "VA Stack - Multi-Layer Privacy Architecture",
    description: "Innovative privacy-preserving AI with automatic sensitivity detection",
  },
  robots: {
    index: true,
    follow: true,
  },
};

export const viewport = {
  width: "device-width",
  initialScale: 1,
  maximumScale: 5,
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en" className="dark">
      <body className="min-h-screen bg-slate-950 text-slate-100 antialiased">
        {children}
      </body>
    </html>
  );
}
