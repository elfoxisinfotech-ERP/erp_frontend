import { useRef, useState, type FormEvent } from "react"
import { Link, useNavigate } from "react-router-dom"

import { useAuth } from "@/auth/AuthContext"
import { AuthCard } from "@/components/AuthCard"
import { FormBusy } from "@/components/PlantLoader"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { api, errorMessage, type UserProfile } from "@/lib/api"
import { acceptsDemoLogin, enterDemo } from "@/lib/demo"

export function LoginPage() {
  const navigate = useNavigate()
  const { setUser } = useAuth()
  const [email, setEmail] = useState("")
  const [password, setPassword] = useState("")
  const [error, setError] = useState("")
  const [pending, setPending] = useState(false)
  const lock = useRef(false)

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
      setUser(user)
      navigate(acceptsDemoLogin(email, password) ? "/dashboard" : "/")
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
      <form className="relative grid gap-4" onSubmit={(event) => void onSubmit(event)}>
        <FormBusy show={pending} label="Signing in" />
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
          <Input
            id="password"
            type="password"
            autoComplete="current-password"
            value={password}
            onChange={(event) => setPassword(event.target.value)}
            required
          />
        </div>
        {error ? <p className="rounded-lg border border-[var(--destructive)]/40 bg-[color-mix(in_srgb,var(--destructive)_16%,transparent)] px-3 py-2 text-sm text-[#fda4af]">{error}</p> : null}
        <Button type="submit" disabled={pending} className="h-11 w-full">
          {pending ? "Signing in…" : "Sign in"}
        </Button>
      </form>
    </AuthCard>
  )
}
