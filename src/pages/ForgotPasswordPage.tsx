import { useRef, useState, type FormEvent } from "react"
import { Link } from "react-router-dom"

import { AuthCard } from "@/components/AuthCard"
import { FormBusy } from "@/components/PlantLoader"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { api, errorMessage } from "@/lib/api"

export function ForgotPasswordPage() {
  const [email, setEmail] = useState("")
  const [message, setMessage] = useState("")
  const [error, setError] = useState("")
  const [pending, setPending] = useState(false)
  const [sent, setSent] = useState(false)
  const lock = useRef(false)

  async function send(path: string) {
    if (lock.current) return
    lock.current = true
    setPending(true)
    setError("")
    try {
      const result = await api<{ message: string }>(path, {
        method: "POST",
        body: JSON.stringify({ email }),
      })
      setMessage(result.message)
      setSent(true)
    } catch (caught) {
      setError(errorMessage(caught))
    } finally {
      lock.current = false
      setPending(false)
    }
  }

  function onSubmit(event: FormEvent) {
    event.preventDefault()
    void send("/api/auth/forgot-password")
  }

  return (
    <AuthCard
      title="Reset password"
      description="We will email a link if this address has an account."
      footer={
        <Link className="font-medium text-[var(--scheme)] underline-offset-4 hover:underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--scheme)]" to="/login">
          Back to sign in
        </Link>
      }
    >
      <form className="relative grid gap-4" onSubmit={onSubmit}>
        <FormBusy show={pending} label="Sending" />
        <div className="grid gap-1.5">
          <Label htmlFor="email" className="text-xs font-semibold text-gray-700">Registered Work Email</Label>
          <Input
            id="email"
            type="email"
            value={email}
            onChange={(event) => setEmail(event.target.value)}
            required
            className="border-gray-200 bg-white"
          />
        </div>
        {message ? <p className="rounded-lg border border-[var(--scheme)]/40 bg-[var(--scheme-soft)] px-3 py-2 text-sm text-[var(--ink)]">{message}</p> : null}
        {error ? <p className="rounded-lg border border-[var(--destructive)]/40 bg-[color-mix(in_srgb,var(--destructive)_16%,transparent)] px-3 py-2 text-sm text-[#fda4af]">{error}</p> : null}
        <Button type="submit" disabled={pending} className="h-11 w-full">
          {pending ? "Sending..." : "Send reset link"}
        </Button>
        {sent ? (
          <Button
            type="button"
            variant="outline"
            className="h-11 w-full border-[var(--line-strong)] bg-transparent text-[var(--ink)] hover:bg-[var(--hover)]"
            disabled={pending}
            onClick={() => void send("/api/auth/resend-reset")}
          >
            Resend email
          </Button>
        ) : null}
      </form>
    </AuthCard>
  )
}
