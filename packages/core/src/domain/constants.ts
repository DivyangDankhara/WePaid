export const ITEM_CATEGORIES = ["vehicle", "appliance", "space", "other"] as const;
export type ItemCategory = (typeof ITEM_CATEGORIES)[number];

export const ITEM_CATEGORY_META: Record<
  ItemCategory,
  { label: string; description: string; defaultEmoji: string; labels: string[] }
> = {
  vehicle: {
    label: "Vehicle",
    description: "Car, bike, scooter",
    defaultEmoji: "🚗",
    labels: ["Fuel", "Service", "Repair", "Insurance", "Parking", "Toll", "Accessories", "Cleaning"],
  },
  appliance: {
    label: "Appliance",
    description: "Washing machine, geyser, fridge",
    defaultEmoji: "🔌",
    labels: ["Repair", "Service", "Parts", "Consumables", "Warranty"],
  },
  space: {
    label: "Space",
    description: "Kitchen, bathroom, garden",
    defaultEmoji: "🏠",
    labels: ["Groceries", "Gas", "Utensils", "Cleaning", "Repair", "Decor"],
  },
  other: {
    label: "Other",
    description: "Anything else the household shares",
    defaultEmoji: "📦",
    labels: ["Purchase", "Repair", "Maintenance", "Subscription"],
  },
};

/** Curated emoji picker for items — anything else can be typed in. */
export const ITEM_EMOJIS = [
  "🚗", "🏍️", "🛵", "🚲", "🚙",
  "🍳", "🚿", "🫧", "🧊", "📺", "❄️", "🔌", "💡", "🔥",
  "🏠", "🛋️", "🛏️", "🌿", "🧹", "🚽",
  "💻", "📱", "🎮", "🐕", "🐈", "📦",
] as const;

export const MEMBER_ROLES = ["owner", "member"] as const;
export type MemberRole = (typeof MEMBER_ROLES)[number];

/**
 * Member identity colours. This is a validated categorical palette (adjacent-pair
 * CVD-safe, light surface) — keep the order, do not "improve" individual hues.
 * The one deliberate change: the orange was #eb6834, almost the brand orange (#ef6c22, ΔE 4), so it
 * became a burnt orange (ΔE 15 from both the brand and the red). Migration 0010 moved existing members.
 */
export const MEMBER_COLORS = [
  "#2a78d6", // blue
  "#b9480f", // burnt orange
  "#1baf7a", // aqua
  "#eda100", // yellow
  "#e87ba4", // magenta
  "#008300", // green
  "#4a3aa7", // violet
  "#e34948", // red
] as const;

export const CURRENCIES = [
  { code: "INR", label: "Indian Rupee (₹)", locale: "en-IN" },
  { code: "USD", label: "US Dollar ($)", locale: "en-US" },
  { code: "EUR", label: "Euro (€)", locale: "de-DE" },
  { code: "GBP", label: "British Pound (£)", locale: "en-GB" },
  { code: "AED", label: "UAE Dirham", locale: "en-AE" },
  { code: "AUD", label: "Australian Dollar", locale: "en-AU" },
  { code: "CAD", label: "Canadian Dollar", locale: "en-CA" },
  { code: "SGD", label: "Singapore Dollar", locale: "en-SG" },
  { code: "JPY", label: "Japanese Yen (¥)", locale: "en-JP" }, // en-JP: "¥1,500" with the half-width sign; ja-JP prints the full-width "￥"
] as const;

/**
 * Time zones offered in Settings — where these currencies are used. Any valid IANA zone is
 * accepted (a household created elsewhere keeps its browser's zone); pickers add the saved
 * one when it is not listed here.
 */
export const TIME_ZONES = [
  { id: "Asia/Kolkata", label: "India (IST)" },
  { id: "Asia/Dubai", label: "UAE (Dubai)" },
  { id: "Asia/Singapore", label: "Singapore" },
  { id: "Asia/Tokyo", label: "Japan (Tokyo)" },
  { id: "Europe/London", label: "UK (London)" },
  { id: "Europe/Berlin", label: "Central Europe (Berlin)" },
  { id: "America/New_York", label: "US Eastern (New York)" },
  { id: "America/Chicago", label: "US Central (Chicago)" },
  { id: "America/Los_Angeles", label: "US Pacific (Los Angeles)" },
  { id: "America/Toronto", label: "Canada Eastern (Toronto)" },
  { id: "Australia/Sydney", label: "Australia Eastern (Sydney)" },
  { id: "UTC", label: "UTC" },
] as const;

export const INVITE_CODE_LENGTH = 8;

/**
 * Earliest dates the app accepts. Expenses, settlements and "member since" start
 * in 2000 (anything older is a typo that would skew every all-time figure);
 * purchase dates go back further for the family heirloom or the old house.
 * The latest is always tomorrow — see `latestEntryDateISO`.
 */
export const EARLIEST_ENTRY_DATE = "2000-01-01";
export const EARLIEST_PURCHASE_DATE = "1950-01-01";

// --- Personal spending -----------------------------------------------------------

/** Starter categories created for each person on first visit to their personal ledger. */
export const DEFAULT_PERSONAL_CATEGORIES: { name: string; emoji: string }[] = [
  { name: "Food & dining", emoji: "🍽️" },
  { name: "Groceries", emoji: "🛒" },
  { name: "Transport", emoji: "🚕" },
  { name: "Shopping", emoji: "🛍️" },
  { name: "Bills & utilities", emoji: "🧾" },
  { name: "Health", emoji: "💊" },
  { name: "Entertainment", emoji: "🎬" },
  { name: "Subscriptions", emoji: "📱" },
  { name: "Travel", emoji: "✈️" },
  { name: "Gifts", emoji: "🎁" },
  { name: "Other", emoji: "📦" },
];

export const CATEGORY_EMOJIS = [
  "🍽️", "☕", "🛒", "🚕", "⛽", "🛍️", "👕", "🧾", "💡", "📱", "💊", "🏋️",
  "🎬", "🎮", "📚", "✈️", "🏨", "🎁", "🐕", "💇", "🏠", "💳", "🎓", "📦",
] as const;

// --- Friends & shared expenses ---------------------------------------------------

export const FRIENDSHIP_STATUSES = ["pending", "accepted"] as const;
export type FriendshipStatus = (typeof FRIENDSHIP_STATUSES)[number];

/** How a shared expense divides: evenly, or by hand-entered amounts. */
export const SPLIT_MODES = ["equal", "exact"] as const;
export type SplitMode = (typeof SPLIT_MODES)[number];

/** Starter emoji for groups — trips, flatmates, the regular dinner crowd. */
export const GROUP_EMOJI = ["🏖️", "🏠", "🍽️", "✈️", "🎉", "⛰️", "🎬", "🏏", "💑", "👨‍👩‍👧", "🍻", "🚙"] as const;
