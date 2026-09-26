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
  cadence: "daily" | "weekly" | "monthly"
  limitIdr: number
  category?: string
}

export interface FinanceFilters {
  search?: string
  type?: FinancialType
  category?: string
  offset?: number
}

export interface FinancePage {
  items: FinancialTransaction[]
  total: number
  offset: number
  limit: number
  nextOffset: number | null
}

export type UpdateFinancialBudgetInput = Partial<CreateFinancialBudgetInput>

export const financeApi = {
  categories: () => api.get<string[]>("/finance/categories"),
  transactions: (from?: string, to?: string, filters: FinanceFilters = {}) =>
    api.get<FinancePage>("/finance/transactions", {
      params: { from, to, ...filters },
    }),
  exportTransactions: (
    from: string,
    to: string,
    filters: FinanceFilters = {}
  ) =>
    api.get<FinancialTransaction[]>("/finance/transactions/export", {
      params: { from, to, ...filters, offset: undefined },
    }),
  reportPdf: (from: string, to: string, transactions: boolean) =>
    api.download("/finance/report.pdf", {
      params: { from, to, transactions },
    }),
  createTransaction: (input: CreateFinancialTransactionInput) =>
    api.post<FinancialTransaction>("/finance/transactions", input),
  updateTransaction: (
    id: string,
    input: Partial<CreateFinancialTransactionInput>
  ) => api.patch<FinancialTransaction>(`/finance/transactions/${id}`, input),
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
