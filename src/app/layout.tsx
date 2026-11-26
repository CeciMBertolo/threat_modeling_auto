import type { Metadata } from "next";
import "./globals.css";
export const metadata: Metadata = {
  title: "Threat Modeling Auto",
  description:
    "Laboratorio académico de modelado de amenazas con evidencia, debate y revisión humana.",
};
export default function RootLayout({
  children,
}: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="es">
      <body>{children}</body>
    </html>
  );
}
