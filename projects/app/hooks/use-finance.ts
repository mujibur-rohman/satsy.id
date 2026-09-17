"use client"

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query"
import { toast } from "sonner"
import { messageForUser } from "@/lib/api/error"
import { financeApi, type CreateFinancialBudgetInput, type CreateFinancialTransactionInput } from "@/lib/api/finance"
import { queryKeys } from "@/lib/query/keys"

export function useFinance(from: string, to: string) {
  const queryClient = useQueryClient()
  const summary = useQuery({ queryKey: queryKeys.finance.summary(from, to), queryFn: () => financeApi.summary(from, to) })
  const transactions = useQuery({ queryKey: queryKeys.finance.transactions(), queryFn: financeApi.transactions })
  const budgets = useQuery({ queryKey: queryKeys.finance.budgets(), queryFn: financeApi.budgets })
  const invalidate = () => {
    void queryClient.invalidateQueries({ queryKey: queryKeys.finance.all })
  }
  const createTransaction = useMutation({
    mutationFn: (input: CreateFinancialTransactionInput) => financeApi.createTransaction(input),
    onSuccess: invalidate,
    onError: (error) => toast.error(messageForUser(error)),
  })
  const createBudget = useMutation({
    mutationFn: (input: CreateFinancialBudgetInput) => financeApi.createBudget(input),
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
  return { summary, transactions, budgets, createTransaction, createBudget, deleteTransaction, deleteBudget }
}
