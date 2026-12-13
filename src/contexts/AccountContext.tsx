import { createContext, useContext, useEffect, useState, type ReactNode } from 'react'
import { supabase } from '../lib/supabase'
import { useAuth } from './AuthContext'
import type { Account, AccountMember, Category, Feature } from '../types'

interface AccountContextValue {
  accounts: Account[]
  currentAccount: Account | null
  currentMember: AccountMember | null
  members: AccountMember[]
  categories: Category[]
  loading: boolean
  /** Gmail y el dictado con IA se habilitan por persona; el resto no los ve. */
  tieneAcceso: (feature: Feature) => boolean
  switchAccount: (accountId: string) => void
  refresh: () => Promise<void>
}

const AccountContext = createContext<AccountContextValue>({
  accounts: [],
  currentAccount: null,
  currentMember: null,
  members: [],
  categories: [],
  loading: true,
  tieneAcceso: () => false,
  switchAccount: () => {},
  refresh: async () => {},
})

function storageKey(userId: string) {
  return `currentAccountId:${userId}`
}

export function AccountProvider({ children }: { children: ReactNode }) {
  const { session } = useAuth()
  const [myMemberships, setMyMemberships] = useState<AccountMember[]>([])
  const [accounts, setAccounts] = useState<Account[]>([])
  const [currentAccountId, setCurrentAccountId] = useState<string | null>(null)
  const [members, setMembers] = useState<AccountMember[]>([])
  const [categories, setCategories] = useState<Category[]>([])
  const [features, setFeatures] = useState<Feature[]>([])
  const [loading, setLoading] = useState(true)

  const loadAccounts = async () => {
    if (!session) {
      setMyMemberships([])
      setFeatures([])
      setAccounts([])
      setCurrentAccountId(null)
      setMembers([])
      setCategories([])
      setLoading(false)
      return
    }

    setLoading(true)

    const { data: memberships } = await supabase
      .from('household_members')
      .select('*')
      .eq('user_id', session.user.id)

    setMyMemberships(memberships ?? [])

    const { data: accesos } = await supabase.from('feature_access').select('feature')
    setFeatures((accesos ?? []).map((a) => a.feature as Feature))

    if (!memberships || memberships.length === 0) {
      setAccounts([])
      setCurrentAccountId(null)
      setMembers([])
      setCategories([])
      setLoading(false)
      return
    }

    const accountIds = memberships.map((m) => m.household_id)
    const { data: accs } = await supabase.from('households').select('*').in('id', accountIds)
    // Compartidas primero y, dentro de cada grupo, por nombre: con varias cuentas el orden
    // tiene que ser el mismo en cada carga.
    const sorted = (accs ?? []).sort((a, b) =>
      a.type === b.type ? a.name.localeCompare(b.name) : a.type === 'shared' ? -1 : 1,
    )
    setAccounts(sorted)

    const stored = localStorage.getItem(storageKey(session.user.id))
    const validStored = sorted.find((a) => a.id === stored)
    const nextId = validStored?.id ?? sorted[0]?.id ?? null
    setCurrentAccountId(nextId)
    setLoading(false)
  }

  useEffect(() => {
    loadAccounts()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [session?.user.id])

  const loadAccountDetails = async (accountId: string) => {
    const [{ data: allMembers }, { data: cats }] = await Promise.all([
      supabase.from('household_members').select('*').eq('household_id', accountId),
      supabase.from('categories').select('*').eq('household_id', accountId).order('name'),
    ])
    setMembers(allMembers ?? [])
    setCategories(cats ?? [])
  }

  useEffect(() => {
    if (currentAccountId) loadAccountDetails(currentAccountId)
    else {
      setMembers([])
      setCategories([])
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [currentAccountId])

  const switchAccount = (accountId: string) => {
    if (session) localStorage.setItem(storageKey(session.user.id), accountId)
    setCurrentAccountId(accountId)
  }

  // Recarga cuentas y también miembros y categorías: al crear una categoría la cuenta
  // activa no cambia, así que el efecto de arriba no se dispara por sí solo.
  const refresh = async () => {
    await loadAccounts()
    if (currentAccountId) await loadAccountDetails(currentAccountId)
  }

  const currentAccount = accounts.find((a) => a.id === currentAccountId) ?? null
  const currentMember = myMemberships.find((m) => m.household_id === currentAccountId) ?? null

  return (
    <AccountContext.Provider
      value={{
        accounts,
        currentAccount,
        currentMember,
        members,
        categories,
        loading,
        tieneAcceso: (feature) => features.includes(feature),
        switchAccount,
        refresh,
      }}
    >
      {children}
    </AccountContext.Provider>
  )
}

export function useAccount() {
  return useContext(AccountContext)
}
