export type AccountType = 'personal' | 'shared'

/** Funcionalidades que se habilitan por persona: cuestan plata o dependen de permisos externos. */
export type Feature = 'gmail' | 'dictado-ia'

export interface AccountMember {
  id: string
  household_id: string
  user_id: string
  display_name: string
  created_at: string
}

export interface Account {
  id: string
  name: string
  invite_code: string
  type: AccountType
  created_at: string
}

export interface Category {
  id: string
  household_id: string
  name: string
  icon: string | null
  color: string | null
  is_default: boolean
  created_at: string
}

/** Cómo se cobra un gasto individual: mitad y mitad, entero a quien pagó, o entero al otro. */
export type ExpenseSplit = 'equal' | 'payer' | 'other'

export type ExpenseSource = 'manual' | 'bank_email'
export type ExpenseStatus = 'pending' | 'categorized'

export interface Expense {
  id: string
  household_id: string
  created_by: string
  paid_by: string | null
  is_shared: boolean
  split: ExpenseSplit
  category_id: string | null
  suggested_category_id: string | null
  amount: number
  currency: string
  merchant: string | null
  description: string | null
  expense_date: string
  source: ExpenseSource
  status: ExpenseStatus
  created_at: string
}

export interface Income {
  id: string
  household_id: string
  user_id: string
  amount: number
  currency: string
  description: string | null
  income_date: string
  created_at: string
}

export interface Budget {
  id: string
  household_id: string
  category_id: string
  month: string
  amount: number
  created_at: string
}

export interface Settlement {
  id: string
  household_id: string
  from_user_id: string
  to_user_id: string
  amount: number
  note: string | null
  settled_date: string
  month: string
  created_by: string
  created_at: string
}

/** Un mes cerrado queda congelado: la base rechaza agregar, editar o borrar sus gastos. */
export interface MonthClosure {
  id: string
  household_id: string
  month: string
  closed_by: string
  closed_at: string
}

export interface RecurringExpense {
  id: string
  household_id: string
  created_by: string
  paid_by: string | null
  is_shared: boolean
  split: ExpenseSplit
  category_id: string | null
  name: string
  amount: number
  currency: string
  day_of_month: number
  /** null = indefinido (una membresía); un número = cuotas que terminan. */
  installments_total: number | null
  installments_done: number
  next_month: string
  is_active: boolean
  created_at: string
}
