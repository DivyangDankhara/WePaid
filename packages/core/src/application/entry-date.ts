import { badRequest } from "@wepaid/core/application/errors";
import { latestEntryDateISO } from "@wepaid/core/domain/dates";

/**
 * The schemas can only check a date loosely (they don't know whose ledger it is for). Here it is
 * checked against that ledger's own tomorrow, so "today" means the household's, not the server's.
 */
export function assertEntryDateInZone(date: string, timeZone: string, field = "date", now = new Date()) {
  if (date > latestEntryDateISO(now, timeZone)) throw badRequest("That date is in the future", { [field]: ["That date is in the future"] });
}
