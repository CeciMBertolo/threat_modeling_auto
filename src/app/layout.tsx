import type { Metadata } from "next";
import "./globals.css";
export const metadata: Metadata = { title: "Threat Modeling Auto", description: "Modelado de amenazas automatizado y accionable." };
export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return <html lang="es"><body>{children}</body></html>;
}
