import { useInfiniteQuery, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import type { ExpenseInput, ItemInput } from '@wepaid/core/application/dto';

import { api } from '@/lib/api';

export const EXPENSE_PAGE = 50;

/** Server data, one hook per read. Keys are prefixes: invalidating ['expenses'] refreshes every list and detail. */
export const keys = {
  dashboard: ['dashboard'] as const,
  expenses: ['expenses'] as const,
  recent: ['expenses', 'recent'] as const,
  expenseList: ['expenses', 'list'] as const,
  expense: (id: string) => ['expenses', 'one', id] as const,
  items: ['items'] as const,
  itemList: (includeArchived: boolean) => ['items', includeArchived ? 'all' : 'active'] as const,
  memberList: (includeFormer: boolean) => ['members', includeFormer ? 'all' : 'active'] as const,
  labels: ['labels'] as const,
};

export const useDashboard = () => useQuery({ queryKey: keys.dashboard, queryFn: () => api.summaries.dashboard() });

export const useRecentExpenses = () =>
  useQuery({ queryKey: keys.recent, queryFn: async () => (await api.expenses.list({ limit: 5 })).data });

export const useExpensePages = () =>
  useInfiniteQuery({
    queryKey: keys.expenseList,
    queryFn: ({ pageParam }) => api.expenses.list({ limit: EXPENSE_PAGE, offset: pageParam }),
    initialPageParam: 0,
    getNextPageParam: (last, pages) => (last.hasMore ? pages.length * EXPENSE_PAGE : undefined),
  });

// No refetch on focus: the delete confirmation takes focus away (a browser dialog on the web), and
// the refetch would race the DELETE and ask for an expense that is gone.
export const useExpense = (id: string) =>
  useQuery({ queryKey: keys.expense(id), queryFn: () => api.expenses.get(id), refetchOnWindowFocus: false });

/** Archived items too when editing: an old expense keeps showing its own item. */
export const useItems = (includeArchived = false) =>
  useQuery({ queryKey: keys.itemList(includeArchived), queryFn: () => api.items.list(includeArchived) });

/** Former members too when editing: an old expense keeps showing who paid. */
export const useMembers = (includeFormer = false) =>
  useQuery({ queryKey: keys.memberList(includeFormer), queryFn: () => api.household.members(includeFormer) });

export const useLabels = () => useQuery({ queryKey: keys.labels, queryFn: () => api.expenses.labels() });

/**
 * Anything that changes an expense changes the lists, the totals and the label suggestions.
 * The refresh runs in the background (not awaited): the screen closes at once, and the form that
 * saved is never re-rendered by its own data coming back, which would drop its "saved" callback.
 * `deletedId`: leave that expense's own query alone. Its screen is still open during the delete,
 * and refreshing it would only ask the server for something that is gone (404).
 */
function useInvalidateLedger() {
  const client = useQueryClient();
  return (deletedId?: string) => {
    void client.invalidateQueries({ queryKey: keys.expenses, predicate: (q) => !deletedId || q.queryKey[2] !== deletedId });
    void client.invalidateQueries({ queryKey: keys.dashboard });
    void client.invalidateQueries({ queryKey: keys.labels });
  };
}

export function useSaveExpense(id?: string) {
  const invalidate = useInvalidateLedger();
  return useMutation({
    mutationFn: (input: ExpenseInput) => (id ? api.expenses.update(id, input) : api.expenses.create(input)),
    onSuccess: () => invalidate(),
  });
}

export function useDeleteExpense() {
  const invalidate = useInvalidateLedger();
  return useMutation({ mutationFn: (id: string) => api.expenses.delete(id), onSuccess: (_, id) => invalidate(id) });
}

export function useCreateItem() {
  const client = useQueryClient();
  return useMutation({
    mutationFn: (input: ItemInput) => api.items.create(input),
    onSuccess: () => {
      void client.invalidateQueries({ queryKey: keys.items });
      void client.invalidateQueries({ queryKey: keys.dashboard });
    },
  });
}
