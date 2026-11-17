"use client"

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query"
import { toast } from "@/components/mantine/notifications"
import { messageForUser } from "@/lib/api/error"
import {
  financeApi,
  type CreateFinancialBudgetInput,
  type CreateFinancialTransactionInput,
  type UpdateFinancialBudgetInput,
  type FinanceFilters,
} from "@/lib/api/finance"
import { queryKeys } from "@/lib/query/keys"

export function useFinance(
  from: string,
  to: string,
  filters: FinanceFilters = {}
) {
  const queryClient = useQueryClient()
  const summary = useQuery({
    queryKey: queryKeys.finance.summary(from, to),
    queryFn: () => financeApi.summary(from, to),
  })
  const transactions = useQuery({
    queryKey: [...queryKeys.finance.transactions(), from, to, filters],
    queryFn: () => financeApi.transactions(from, to, filters),
  })
  const categories = useQuery({
    queryKey: [...queryKeys.finance.all, "categories"],
    queryFn: financeApi.categories,
    staleTime: Infinity,
  })
  const budgets = useQuery({
    queryKey: queryKeys.finance.budgets(),
    queryFn: financeApi.budgets,
    refetchInterval: 30_000,
    refetchOnWindowFocus: "always",
  })
  const invalidate = () => {
    void queryClient.invalidateQueries({ queryKey: queryKeys.finance.all })
  }
  const createTransaction = useMutation({
    mutationFn: (input: CreateFinancialTransactionInput) =>
      financeApi.createTransaction(input),
    onSuccess: invalidate,
    onError: (error) => toast.error(messageForUser(error)),
  })
  const createBudget = useMutation({
    mutationFn: (input: CreateFinancialBudgetInput) =>
      financeApi.createBudget(input),
    onSuccess: invalidate,
    onError: (error) => toast.error(messageForUser(error)),
  })
  const updateBudget = useMutation({
    mutationFn: ({
      id,
      input,
    }: {
      id: string
      input: UpdateFinancialBudgetInput
    }) => financeApi.updateBudget(id, input),
    onSuccess: invalidate,
    onError: (error) => toast.error(messageForUser(error)),
  })
  const deleteTransaction = useMutation({
    mutationFn: financeApi.deleteTransaction,
    onSuccess: invalidate,
    onError: (error) => toast.error(messageForUser(error)),
  })
  const deleteBudget = useMutation({
    mutationFn: financeApi.deleteBudget,
    onSuccess: invalidate,
    onError: (error) => toast.error(messageForUser(error)),
  })
  const updateTransaction = useMutation({
    mutationFn: ({
      id,
      input,
    }: {
      id: string
      input: Partial<CreateFinancialTransactionInput>
    }) => financeApi.updateTransaction(id, input),
    onSuccess: invalidate,
    onError: (error) => toast.error(messageForUser(error)),
  })
  return {
    categories,
    summary,
    transactions,
    budgets,
    createTransaction,
    updateTransaction,
    createBudget,
    updateBudget,
    deleteTransaction,
    deleteBudget,
  }
}
