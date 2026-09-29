import { CURRENCIES, DEFAULT_PERSONAL_CATEGORIES, ITEM_CATEGORY_META, ITEM_EMOJIS, MEMBER_COLORS, TIME_ZONES } from "@wepaid/core/domain/constants";
import { json } from "@/interface/http/handlers";

/** GET /meta — static reference data for client pickers. No auth needed. */
export async function meta(req: Request) {
  return json(req, {
    apiVersion: 1,
    currencies: CURRENCIES,
    timeZones: TIME_ZONES,
    itemCategories: ITEM_CATEGORY_META,
    itemEmojis: ITEM_EMOJIS,
    memberColors: MEMBER_COLORS,
    defaultPersonalCategories: DEFAULT_PERSONAL_CATEGORIES,
  });
}
