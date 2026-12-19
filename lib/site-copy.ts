// Words on the brand site (/site). Kept here so a test can run every line through the brand guardrails.
import { PRODUCTS } from "./brand.ts";

export const SITE_COPY = {
  hero: [
    "Crunchy millet snacks, tiffin-ready.",
    "Ragi, jowar, bajra and foxtail millet snacks from our Pune kitchen. No maida, honest ingredients, from Rs 89.",
    "Shop the snacks",
    "Meet the millets",
  ],
  ribbon: ["crunchy", "tiffin-ready", "no maida", "grandma-approved", "desk snack", "honest ingredients", "made in Pune"],
  inside: [
    "Inside the pack",
    "Open a pack of Ragi Chips.",
    "Step into the millet village, where the grains do the cooking.",
    "Ragi, jowar, bajra and foxtail roll, spice and cook every batch.",
    "Out comes one crunchy chip, and the whole gang cheers.",
  ],
  shelf: ["The snack shelf", "Eight snacks, four millets, zero maida. Pick a pack for the desk drawer or the tiffin box."],
  millets: [
    "Meet the millets",
    "Four old grains your grandparents knew by name. Here is how to tell them apart.",
  ],
  numbers: ["Snack-time in numbers", "orders a month", "friends on Instagram", "in our WhatsApp community", "people in the kitchen"],
  launch: [
    "Ragi Choco Cookies land on 15 January",
    "Ragi flour, dark chocolate, no maida. 150 g for Rs 199. The countdown is on.",
    "days",
    "hours",
    "minutes",
    "seconds",
  ],
  gift: [
    "The Sankranti Gift Box",
    "Six millet treats in one box, sweetened with jaggery, ready for kite day. Rs 599, and stock is limited.",
    "Shop the gift box",
  ],
  community: [
    "Offers land on Telegram first",
    "Restocks, combos and launch days go out on our Telegram channel and Discord server before anywhere else.",
  ],
  newsletter: [
    "Get the snack letter",
    "One email a month: restocks, new flavours and launch days. No spam, unsubscribe any time.",
    "Join the snack letter",
    "We only store your email address.",
  ],
  shop: [
    "Add to cart",
    "Added",
    "Your cart",
    "Place order",
    "No payment is taken on this site.",
    "Your cart is empty. The snack shelf is waiting.",
    "Thanks for wanting to order!",
    "Remind me on launch day",
    "We are not shipping just yet. Do not worry: keep supporting us and we will come through, one day or some day. Till then, subscribe to our newsletter.",
  ],
  footer: ["Made with millets in Pune.", "Millet Mama is a fictional brand created for the Pilgrim AI build challenge."],
  // Visible FAQ on /site, mirrored into FAQPage JSON-LD. Prices are built from PRODUCTS so they never drift.
  faqHead: ["Questions, answered"],
  faq: [
    {
      q: "Which millets does Millet Mama use?",
      a: "Millet Mama uses four millets: ragi (finger millet), jowar (sorghum), bajra (pearl millet) and foxtail millet (kangni). Ragi goes into the chips and choco cookies, jowar into the masala puffs, bajra into the cookies and foxtail into the breakfast mix.",
    },
    {
      q: "How much do Millet Mama snacks cost?",
      a: `Packs cost Rs ${Math.min(...PRODUCTS.map((p) => p.price))} to Rs ${Math.max(...PRODUCTS.map((p) => p.price))}. ${PRODUCTS.map((p) => `${p.name}: Rs ${p.price}`).join("; ")}.`,
    },
    {
      q: "Are Ragi Chips baked?",
      a: "Yes. Ragi Chips Classic Salted are baked, and they are the only baked snack on the shelf. Masala Jowar Puffs are puffed and the Millet Namkeen Mix is roasted.",
    },
    {
      q: "What are the Bajra cookies sweetened with?",
      a: "Bajra Jaggery Cookies are sweetened with jaggery and have no refined sugar. The upcoming Ragi Choco Cookies are sweetened with cane sugar.",
    },
    {
      q: "When do Ragi Choco Cookies launch?",
      a: `Ragi Choco Cookies launch on 15 January 2027. They are made with ragi flour and dark chocolate, with no maida, and a 150 g pack will cost Rs ${PRODUCTS.find((p) => p.sku === "MM-RCC-05")!.price}. They are not on sale yet.`,
    },
    {
      q: "Can I order Millet Mama snacks now?",
      a: "Not yet. You can add snacks to your cart and place an order to tell us what you want, but nothing ships and no payment is taken. Join the snack letter to hear about launch days first.",
    },
    {
      q: "Where is Millet Mama made?",
      a: "Millet Mama snacks are made in a kitchen in Pune, India. Millet Mama is a fictional brand created for the Pilgrim AI build challenge.",
    },
  ],
};

export const MILLETS = [
  { name: "Ragi", other: "finger millet", colour: "#9b3b22", fact: "Small reddish-brown grains, ground into the flour behind our chips and cookies." },
  { name: "Jowar", other: "sorghum", colour: "#e9c46a", fact: "Pale, round grains that puff up light. That is the crunch in our masala puffs." },
  { name: "Bajra", other: "pearl millet", colour: "#7d8b5a", fact: "Grey-green grains with a nutty taste. Winter food in many Indian homes." },
  { name: "Foxtail", other: "kangni", colour: "#f2b33d", fact: "Tiny golden grains that cook fast. Our breakfast mix is ready in 5 minutes." },
];

// Facts are from data/products.csv; display extras (pouch colour, short label) are ours.
// photo: a product shot in public/ (from ASSESTS/); products without one show a drawn pouch.
const EXTRA: Record<string, { label: string; colour: string; ink: string; blurb: string; tags: string[]; photo?: string }> = {
  "MM-RCH-01": { photo: "/brand/products/ragi-chips.jpg", label: "Ragi Chips", colour: "#c8552b", ink: "#fff6e8", blurb: "Thin, salty and crunchy. The desk drawer classic.", tags: ["Baked not fried", "No maida", "5 g protein a pack"] },
  "MM-JPF-02": { photo: "/brand/products/jowar-puffs.jpg", label: "Jowar Puffs", colour: "#2f7d3b", ink: "#fff6e8", blurb: "Light puffs with a mild masala kick.", tags: ["Puffed not fried", "Mild spice"] },
  "MM-BCK-03": { photo: "/brand/products/bajra-cookies.jpg", label: "Bajra Cookies", colour: "#efe0b8", ink: "#1f4d2b", blurb: "Crumbly, nutty and very chai-friendly.", tags: ["Sweetened with jaggery", "No refined sugar"] },
  "MM-FMX-04": { label: "Breakfast Mix", colour: "#e9a93a", ink: "#3b2410", blurb: "Add milk or curd and breakfast is sorted.", tags: ["Ready in 5 minutes", "Foxtail millet"] },
  "MM-RCC-05": { label: "Choco Cookies", colour: "#4a2418", ink: "#ffd9a8", blurb: "Ragi flour meets dark chocolate.", tags: ["Launching 15 Jan", "Sweetened with cane sugar", "No maida"] },
  "MM-MXN-06": { label: "Namkeen Mix", colour: "#e07a2c", ink: "#fff6e8", blurb: "Roasted crunch in tiffin-size packs.", tags: ["Roasted", "Tiffin-size packs inside"] },
  "MM-KDS-07": { label: "Tiffin Pack", colour: "#8dbf4e", ink: "#1f3d16", blurb: "Five mini packs of chips and puffs for school days.", tags: ["5 x 25 g", "Tiffin-ready"] },
  "MM-GFT-08": { label: "Gift Box", colour: "#9b2d3a", ink: "#ffe3a3", blurb: "Six millet treats for Makar Sankranti.", tags: ["Seasonal", "Sweetened with jaggery", "Limited stock"] },
};

export const siteProducts = () => PRODUCTS.map((p) => ({ ...p, ...EXTRA[p.sku] }));
