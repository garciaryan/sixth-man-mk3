import type { Metadata, Viewport } from "next";
import type { ReactNode } from "react";
import "./globals.css";
import { Drawer } from "@/components/Drawer.tsx";

export const metadata: Metadata = { title: "Sixth Man", description: "Compare players with your league's scoring" };
export const viewport: Viewport = { width: "device-width", initialScale: 1 };

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="en">
      <body>
        <Drawer>{children}</Drawer>
      </body>
    </html>
  );
}
