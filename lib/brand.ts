// Brand facts as plain config, copied from data/*.csv and data/brand_voice.md.
// Kept in code (not tables) so the guardrails and prompt read one source of truth.

export type Product = {
  sku: string;
  name: string;
  price: number;
  facts: string;
  sweetener: "none" | "jaggery" | "cane sugar";
  baked: boolean; // only baked products may say "baked not fried"
};

export const PRODUCTS: Product[] = [
  { sku: "MM-RCH-01", name: "Ragi Chips Classic Salted", price: 99, facts: "70 g; baked; no maida; 5 g protein per pack", sweetener: "none", baked: true },
  { sku: "MM-JPF-02", name: "Masala Jowar Puffs", price: 89, facts: "60 g; puffed not fried; mild spice", sweetener: "none", baked: false },
  { sku: "MM-BCK-03", name: "Bajra Jaggery Cookies", price: 179, facts: "150 g; sweetened with jaggery; no refined sugar", sweetener: "jaggery", baked: false },
  { sku: "MM-FMX-04", name: "Foxtail Millet Breakfast Mix", price: 249, facts: "300 g; ready in 5 minutes; just add milk or curd", sweetener: "none", baked: false },
  { sku: "MM-RCC-05", name: "Ragi Choco Cookies", price: 199, facts: "150 g; launching 15 January (not on sale yet); dark chocolate; ragi flour; no maida", sweetener: "cane sugar", baked: false },
  { sku: "MM-MXN-06", name: "Millet Namkeen Mix", price: 149, facts: "200 g; roasted; tiffin-size packs inside", sweetener: "none", baked: false },
  { sku: "MM-KDS-07", name: "Kids Tiffin Pack", price: 249, facts: "5 x 25 g mini packs; assorted chips and puffs", sweetener: "none", baked: false },
  { sku: "MM-GFT-08", name: "Sankranti Gift Box", price: 599, facts: "6 items; seasonal; limited stock", sweetener: "jaggery", baked: false },
];

export const productBySku = (sku: string | null | undefined) => PRODUCTS.find((p) => p.sku === sku) ?? null;

// From content_pillars.csv
export const PILLARS = [
  { name: "Millet 101", target: 25 },
  { name: "Snack moments", target: 25 },
  { name: "Behind the scenes", target: 20 },
  { name: "Founder journey", target: 15 },
  { name: "Offers and launches", target: 15 },
] as const;

export const CHANNELS = ["telegram", "discord", "instagram_draft", "facebook_draft", "linkedin_draft", "email_draft"] as const;
export type Channel = (typeof CHANNELS)[number];
// Published via API by the cron. Email (id kept as "email_draft" so existing rows stay valid) goes to the
// newsletter subscribers through Resend; Instagram, Facebook and LinkedIn stay copy-ready drafts posted by hand.
export const LIVE_CHANNELS: Channel[] = ["telegram", "discord", "email_draft"];
export const isLive = (c: string) => (LIVE_CHANNELS as string[]).includes(c);

export const CHANNEL_LABEL: Record<Channel, string> = {
  telegram: "Telegram",
  discord: "Discord",
  instagram_draft: "Instagram (draft)",
  facebook_draft: "Facebook (draft)",
  linkedin_draft: "LinkedIn (draft)",
  email_draft: "Email newsletter",
};

// From topics.csv. The product link is our own mapping, used for product facts + guardrails.
export const SEED_TOPICS: { title: string; pillar: string; sku: string | null }[] = [
  { title: "What exactly is a millet and why did our grandparents eat it", pillar: "Millet 101", sku: null },
  { title: "Ragi vs jowar vs bajra: a quick guide to telling them apart", pillar: "Millet 101", sku: null },
  { title: "How millets are grown with less water than rice", pillar: "Millet 101", sku: null },
  { title: "Myth or fact: millets taste bland", pillar: "Millet 101", sku: "MM-JPF-02" },
  { title: "Three easy ways to add millets to breakfast", pillar: "Millet 101", sku: "MM-FMX-04" },
  { title: "Reading a snack label in 30 seconds", pillar: "Millet 101", sku: null },
  { title: "The 4pm desk slump and what to keep in your drawer", pillar: "Snack moments", sku: "MM-RCH-01" },
  { title: "Tiffin ideas kids actually finish", pillar: "Snack moments", sku: "MM-KDS-07" },
  { title: "Road trip snack box checklist", pillar: "Snack moments", sku: "MM-MXN-06" },
  { title: "Movie night without the greasy fingers", pillar: "Snack moments", sku: "MM-JPF-02" },
  { title: "Monsoon chai and something crunchy", pillar: "Snack moments", sku: "MM-MXN-06" },
  { title: "Exam season snacking for students", pillar: "Snack moments", sku: "MM-RCH-01" },
  { title: "A day in our Pune kitchen", pillar: "Behind the scenes", sku: null },
  { title: "The batch we threw away and what we learned", pillar: "Behind the scenes", sku: null },
  { title: "Meet the person who packs your order", pillar: "Behind the scenes", sku: null },
  { title: "Why our packaging changed", pillar: "Behind the scenes", sku: null },
  { title: "How we test a new flavour", pillar: "Behind the scenes", sku: "MM-RCC-05" },
  { title: "Why I left my dietitian job to sell snacks", pillar: "Founder journey", sku: null },
  { title: "Our first 100 orders came from one WhatsApp group", pillar: "Founder journey", sku: null },
  { title: "The pricing mistake that almost sank us", pillar: "Founder journey", sku: null },
  { title: "Running a 6-person company with no marketing team", pillar: "Founder journey", sku: null },
  { title: "What quick-commerce taught us about demand", pillar: "Founder journey", sku: null },
  { title: "Saying no to a big retail deal", pillar: "Founder journey", sku: null },
  { title: "Launching Ragi Choco Cookies on 15 January", pillar: "Offers and launches", sku: "MM-RCC-05" },
  { title: "Weekend combo: chips plus cookies", pillar: "Offers and launches", sku: "MM-BCK-03" },
  { title: "Restock alert: Masala Jowar Puffs are back", pillar: "Offers and launches", sku: "MM-JPF-02" },
  { title: "Free shipping week for repeat customers", pillar: "Offers and launches", sku: null },
  { title: "Gift box for Makar Sankranti", pillar: "Offers and launches", sku: "MM-GFT-08" },
  { title: "Office snack box for teams", pillar: "Snack moments", sku: "MM-MXN-06" },
  { title: "Why we bake instead of fry", pillar: "Millet 101", sku: "MM-RCH-01" },
];
