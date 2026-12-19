import type { Metadata } from "next";
import { Baloo_2, DM_Sans } from "next/font/google";
import "./site.css";

const baloo = Baloo_2({ variable: "--font-baloo", subsets: ["latin"], weight: ["500", "700", "800"] });
const dm = DM_Sans({ variable: "--font-dm", subsets: ["latin"] });

export const metadata: Metadata = {
  metadataBase: new URL("https://millet-mama-autopilot.vercel.app"),
  title: { default: "Millet Mama: crunchy millet snacks from Pune", template: "%s | Millet Mama" },
  description: "Ragi chips, jowar puffs, bajra cookies and more. Millet snacks with no maida, tiffin-ready, from Rs 89.",
  keywords: ["millet snacks", "ragi chips", "jowar puffs", "bajra cookies", "foxtail millet", "no maida snacks", "Pune", "Sankranti gift box"],
  alternates: { canonical: "/site" },
  robots: { index: true, follow: true },
  openGraph: {
    type: "website",
    url: "/site",
    siteName: "Millet Mama",
    locale: "en_IN",
    title: "Millet Mama: crunchy millet snacks from Pune",
    description: "Crunchy millet snacks, tiffin-ready.",
    images: [{ url: "/brand/banner.jpg", alt: "Millet Mama's grandma with packs of Ragi Chips, Jowar Puffs and Bajra Cookies" }],
  },
  twitter: {
    card: "summary_large_image",
    title: "Millet Mama: crunchy millet snacks from Pune",
    description: "Crunchy millet snacks, tiffin-ready.",
    images: ["/brand/banner.jpg"],
  },
};

export default function SiteLayout({ children }: { children: React.ReactNode }) {
  return <div className={`mm ${baloo.variable} ${dm.variable}`}>{children}</div>;
}
