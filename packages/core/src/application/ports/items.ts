/** Port: The shared things a household spends on. Implemented in src/infrastructure/repositories. */
import type { Item } from "@wepaid/core/domain/entities";

export interface ItemRepository {
  list(householdId: string, opts?: { includeArchived?: boolean }): Promise<Item[]>;
  findById(id: string, householdId: string): Promise<Item | null>;
  create(data: Omit<Item, "id" | "createdAt" | "isArchived">): Promise<Item>;
  update(id: string, patch: Partial<Omit<Item, "id" | "householdId" | "createdAt">>): Promise<Item>;
  delete(id: string, householdId: string): Promise<void>;
  countExpenses(itemId: string, householdId: string): Promise<number>;
  /** itemId → last time an expense was added (ms), for chip ordering. */
  recency(householdId: string): Promise<Map<string, number>>;
}
