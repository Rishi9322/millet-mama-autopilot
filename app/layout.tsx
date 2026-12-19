import type { Metadata } from "next";
import { Baloo_2, DM_Sans } from "next/font/google";
import "./globals.css";

// Same options as app/site/layout.tsx so both load one copy of each font.
const baloo = Baloo_2({ variable: "--font-baloo", subsets: ["latin"], weight: ["500", "700", "800"] });
const dm = DM_Sans({ variable: "--font-dm", subsets: ["latin"] });

export const metadata: Metadata = {
  title: "Millet Mama Autopilot",
  description: "Plan, write, check and publish Millet Mama's posts on schedule.",
  icons: { icon: "/brand/logo.png" },
};

// Shared shell only. The dashboard header lives in app/(dashboard)/layout.tsx; the brand site has its own in app/site.
export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="en" className={`${baloo.variable} ${dm.variable} antialiased`}>
      <body className="min-h-screen font-sans">{children}</body>
    </html>
  );
}
