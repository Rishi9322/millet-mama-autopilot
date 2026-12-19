import type { MetadataRoute } from "next";

const URL = "https://millet-mama-autopilot.vercel.app";

export default function sitemap(): MetadataRoute.Sitemap {
  return [
    {
      url: `${URL}/site`,
      changeFrequency: "weekly",
      priority: 1,
      images: ["banner.jpg", "products/ragi-chips.jpg", "products/jowar-puffs.jpg", "products/bajra-cookies.jpg"].map((f) => `${URL}/brand/${f}`),
    },
  ];
}
