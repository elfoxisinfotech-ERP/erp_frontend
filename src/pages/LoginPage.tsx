import { useRef, useState, type FormEvent, type PointerEvent as ReactPointerEvent } from "react"
import { Link, useNavigate } from "react-router-dom"
import { Eye } from "lucide-react"

import { useAuth } from "@/auth/AuthContext"
import { markAccessNoticeAfterLogin } from "@/components/AccessNoticeDialog"
import { AuthCard } from "@/components/AuthCard"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { api, errorMessage, type UserProfile } from "@/lib/api"
import { acceptsDemoLogin, enterDemo } from "@/lib/demo"

export function LoginPage() {
  const navigate = useNavigate()
  const { setUser, refreshUser } = useAuth()
  const [email, setEmail] = useState("")
  const [password, setPassword] = useState("")
  const [error, setError] = useState("")
  const [pending, setPending] = useState(false)
  const [showPassword, setShowPassword] = useState(false)
  const lock = useRef(false)

  function reveal(event: ReactPointerEvent<HTMLButtonElement>) {
    event.preventDefault()
    setShowPassword(true)
  }

  async function onSubmit(event: FormEvent) {
    event.preventDefault()
    if (lock.current) return
    lock.current = true
    setPending(true)
    setError("")
    try {
      const user = acceptsDemoLogin(email, password)
        ? enterDemo()
        : await api<UserProfile>("/api/auth/login", {
            method: "POST",
            body: JSON.stringify({ email, password }),
          })
      markAccessNoticeAfterLogin()
      setUser(user)
      await refreshUser().catch(() => undefined)
      navigate("/dashboard")
    } catch (caught) {
      setError(errorMessage(caught))
    } finally {
      lock.current = false
      setPending(false)
    }
  }

  return (
    <AuthCard
      title="Sign in"
      description="Use the email and password for your ERP account."
      footer={
        <Link className="font-medium text-[var(--scheme)] underline-offset-4 hover:underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--scheme)]" to="/forgot-password">
          Forgot password?
        </Link>
      }
    >
      <form className="grid gap-4" onSubmit={(event) => void onSubmit(event)}>
        <div className="grid gap-1.5">
          <Label htmlFor="email" className="text-xs font-semibold text-gray-700">Work Email Address</Label>
          <Input
            id="email"
            type="email"
            autoComplete="username"
            value={email}
            onChange={(event) => setEmail(event.target.value)}
            required
          />
        </div>
        <div className="grid gap-1.5">
          <Label htmlFor="password" className="text-xs font-semibold text-gray-700">Password</Label>
          <div className="relative">
            <Input
              id="password"
              type={showPassword ? "text" : "password"}
              autoComplete="current-password"
              value={password}
              onChange={(event) => setPassword(event.target.value)}
              className="pr-11"
              required
            />
            <button
              type="button"
              aria-label={showPassword ? "Hide password" : "Show password while held"}
              className="absolute top-1/2 right-1.5 grid size-8 -translate-y-1/2 place-items-center rounded-md text-[var(--ink-soft)] hover:text-[var(--ink)]"
              onPointerDown={reveal}
              onPointerUp={() => setShowPassword(false)}
              onPointerLeave={() => setShowPassword(false)}
              onPointerCancel={() => setShowPassword(false)}
              onKeyDown={(event) => {
                if (event.key === " " || event.key === "Enter") {
                  event.preventDefault()
                  setShowPassword(true)
                }
              }}
              onKeyUp={() => setShowPassword(false)}
              onBlur={() => setShowPassword(false)}
            >
              <Eye className="size-4" />
            </button>
          </div>
        </div>
        {error ? <p className="rounded-lg border border-[var(--destructive)]/40 bg-[color-mix(in_srgb,var(--destructive)_16%,transparent)] px-3 py-2 text-sm text-[#fda4af]">{error}</p> : null}
        <Button type="submit" disabled={pending} className="h-11 w-full" aria-busy={pending}>
          {pending ? (
            <span className="inline-flex items-center gap-2">
              <span className="relative grid size-6 place-items-center rounded-md bg-[var(--scheme-fg)] text-[var(--scheme)] text-xs font-bold">
                S
                <span className="absolute -bottom-0.5 -right-0.5 size-2.5 grid place-items-center rounded-full border border-[var(--scheme)] bg-[var(--surface)]">
                  <span className="size-1.5 rounded-full bg-[var(--money-up)] animate-[pulse-dot_1.5s_ease-in-out_infinite]" />
                </span>
              </span>
              Signing in
            </span>
          ) : "Sign in"}
        </Button>
      </form>
    </AuthCard>
  )
}
