import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { api } from '../api';
import type { ExpensePaymentsResponse, PaymentItem, PaymentMethod } from '../doc-status';
import { expenseKeys } from './useExpenses';
import { supplierKeys } from './useSuppliers';

export interface CreatePaymentPayload {
  method: PaymentMethod;
  amount: string;
  paidAt: string;
  mpesaReceipt?: string;
  note?: string;
}

export const paymentKeys = {
  all: ['payments'] as const,
  forExpense: (expenseId: string) => [...paymentKeys.all, 'expense', expenseId] as const,
};

export function useExpensePayments(expenseId: string | undefined) {
  return useQuery({
    queryKey: paymentKeys.forExpense(expenseId ?? ''),
    queryFn: () => api<ExpensePaymentsResponse>(`/expenses/${expenseId}/payments`),
    enabled: Boolean(expenseId),
  });
}

export function useCreatePayment(expenseId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (payload: CreatePaymentPayload) =>
      api<PaymentItem>(`/expenses/${expenseId}/payments`, {
        method: 'POST',
        body: JSON.stringify(payload),
      }),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: paymentKeys.forExpense(expenseId) });
      void qc.invalidateQueries({ queryKey: expenseKeys.all });
      void qc.invalidateQueries({ queryKey: supplierKeys.all });
      void qc.invalidateQueries({ queryKey: ['vouchers'] });
    },
  });
}

export function useVoidPayment(expenseId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (paymentId: string) =>
      api<PaymentItem>(`/payments/${paymentId}`, { method: 'DELETE' }),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: paymentKeys.forExpense(expenseId) });
      void qc.invalidateQueries({ queryKey: expenseKeys.all });
      void qc.invalidateQueries({ queryKey: supplierKeys.all });
      void qc.invalidateQueries({ queryKey: ['vouchers'] });
    },
  });
}
