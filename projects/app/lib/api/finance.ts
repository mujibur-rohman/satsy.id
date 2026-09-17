import { api } from "./client"
import type {
  FinanceSummary,
  FinancialBudget,
  FinancialTransaction,
  FinancialType,
} from "./types"

export interface CreateFinancialTransactionInput {
  type: FinancialType
  amountIdr: number
  occurredAt: string
  merchant?: string
  description?: string
  category?: string
  paymentSource?: string
}

export interface CreateFinancialBudgetInput {
  periodStart: string
  periodEnd: string
  limitIdr: number
  category?: string
}

export type UpdateFinancialBudgetInput = Partial<CreateFinancialBudgetInput>

export const financeApi = {
  transactions: (from?: string, to?: string) => api.get<FinancialTransaction[]>("/finance/transactions", { params: { from, to } }),
  createTransaction: (input: CreateFinancialTransactionInput) =>
    api.post<FinancialTransaction>("/finance/transactions", input),
  updateTransaction: (id: string, input: CreateFinancialTransactionInput) =>
    api.patch<FinancialTransaction>(`/finance/transactions/${id}`, input),
  deleteTransaction: (id: string) =>
    api.delete<void>(`/finance/transactions/${id}`),
  budgets: () => api.get<FinancialBudget[]>("/finance/budgets"),
  createBudget: (input: CreateFinancialBudgetInput) =>
    api.post<FinancialBudget>("/finance/budgets", input),
  updateBudget: (id: string, input: UpdateFinancialBudgetInput) =>
    api.patch<FinancialBudget>(`/finance/budgets/${id}`, input),
  deleteBudget: (id: string) => api.delete<void>(`/finance/budgets/${id}`),
  summary: (from: string, to: string) =>
    api.get<FinanceSummary>("/finance/summary", { params: { from, to } }),
}
