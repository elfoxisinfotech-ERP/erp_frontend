import {
  createContext,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from "react"

import { api, type UserProfile } from "@/lib/api"
import { demoUser, isDemo } from "@/lib/demo"
import { roleCan } from "@/lib/access"
import { canEditTab, canViewTab, type TabKey } from "@/lib/tabPermissions"

type AuthState = {
  user: UserProfile | null
  ready: boolean
  setUser: (user: UserProfile | null) => void
  canAccessAdmin: boolean
  can: (capability: string) => boolean
  canViewTab: (tab: TabKey) => boolean
  canEditTab: (tab: TabKey) => boolean
  refreshUser: () => Promise<void>
}

const AuthContext = createContext<AuthState | null>(null)

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<UserProfile | null>(null)
  const [ready, setReady] = useState(false)

  useEffect(() => {
    if (isDemo()) {
      setUser(demoUser())
      setReady(true)
      return
    }
    let active = true
    api<UserProfile>("/api/users/me")
      .then((profile) => {
        if (active) setUser(profile)
      })
      .catch(() => {
        if (active) setUser(null)
      })
      .finally(() => {
        if (active) setReady(true)
      })
    return () => {
      active = false
    }
  }, [])

  async function refreshUser() {
    if (isDemo()) {
      setUser(demoUser())
      return
    }
    const profile = await api<UserProfile>("/api/users/me")
    setUser(profile)
  }

  const value = useMemo<AuthState>(
    () => ({
      user,
      ready,
      setUser,
      canAccessAdmin: canViewTab(user, "users"),
      can: (capability: string) => roleCan(user?.role_name, capability),
      canViewTab: (tab: TabKey) => canViewTab(user, tab),
      canEditTab: (tab: TabKey) => canEditTab(user, tab),
      refreshUser,
    }),
    [user, ready],
  )

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>
}

export function useAuth(): AuthState {
  const value = useContext(AuthContext)
  if (!value) throw new Error("useAuth must be used inside AuthProvider")
  return value
}
