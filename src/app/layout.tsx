import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "Flight Matrix",
  description: "Flexible-date, open-jaw flight fare optimizer and tracker.",
};

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="en">
      <body>{children}</body>
    </html>
  );
}
