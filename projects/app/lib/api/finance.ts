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

export const financeApi = {
  transactions: () => api.get<FinancialTransaction[]>("/finance/transactions"),
  createTransaction: (input: CreateFinancialTransactionInput) =>
    api.post<FinancialTransaction>("/finance/transactions", input),
  deleteTransaction: (id: string) =>
    api.delete<void>(`/finance/transactions/${id}`),
  budgets: () => api.get<FinancialBudget[]>("/finance/budgets"),
  createBudget: (input: CreateFinancialBudgetInput) =>
    api.post<FinancialBudget>("/finance/budgets", input),
  deleteBudget: (id: string) => api.delete<void>(`/finance/budgets/${id}`),
  summary: (from: string, to: string) =>
    api.get<FinanceSummary>("/finance/summary", { params: { from, to } }),
}
