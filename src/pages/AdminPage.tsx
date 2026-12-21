import { useEffect, useState, type FormEvent } from "react"
import { Navigate } from "react-router-dom"
import {
  ChevronLeft,
  ChevronRight,
  KeyRound,
  Loader2,
  Mail,
  Search,
  Shield,
  UserCheck,
  UserPlus,
  Users,
} from "lucide-react"

import { useAuth } from "@/auth/AuthContext"
import { TabWrite } from "@/components/TabWrite"
import { FloorPay } from "@/components/FloorPay"
import { IdentityForm, type IdentityValues } from "@/components/IdentityForm"
import { TabAccessGrid } from "@/components/TabAccessGrid"
import { FormBusy, PageLoading } from "@/components/PlantLoader"
import { Notice, PageTitle } from "@/components/plant-ui"
import { Button } from "@/components/ui/button"
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table"
import { api, errorMessage, type AttendanceRow, type Page, type RoleRecord, type UserProfile } from "@/lib/api"
import { holidayName } from "@/lib/holidays"
import { useFormBusy } from "@/lib/busy"
import { ROLE_NOTES, ROLE_ORDER, ROLE_THEME, canEditIdentity, roleLabel } from "@/lib/roles"
import { normalizeTabMap, roleTabDefaults, type TabPermissionMap } from "@/lib/tabPermissions"

const KEEPER_SUPER_ADMIN = "elfoxisinfotech.team@gmail.com"
import { cn } from "@/lib/utils"

export function AdminPage() {
  const { user, canAccessAdmin, canEditTab, refreshUser } = useAuth()
  const [members, setMembers] = useState<UserProfile[]>([])
  const [roles, setRoles] = useState<RoleRecord[]>([])
  const [inviteOpen, setInviteOpen] = useState(false)
  const [editing, setEditing] = useState<UserProfile | null>(null)
  const [accessMember, setAccessMember] = useState<UserProfile | null>(null)
  const [accessMap, setAccessMap] = useState<TabPermissionMap>(roleTabDefaults("staff"))
  const [error, setError] = useState("")
  const [editError, setEditError] = useState("")
  const [notice, setNotice] = useState("")
  const [pending, setPending] = useState(false)
  const [loading, setLoading] = useState(true)
  const [tab, setTab] = useState(user?.role_name ?? "staff")
  const [query, setQuery] = useState("")
  const [month, setMonth] = useState(() => indiaMonth())
  const [selectedDay, setSelectedDay] = useState(() => indiaDayKey())
  const [sessions, setSessions] = useState<AttendanceRow[]>([])
  const [peopleLog, setPeopleLog] = useState<PersonEvent[]>([])
  const [attendanceLoading, setAttendanceLoading] = useState(true)
  const [roleId, setRoleId] = useState("")
  const [removeReason, setRemoveReason] = useState("")
  const [conflictReason, setConflictReason] = useState("")
  const { busy, guard } = useFormBusy()
  const [form, setForm] = useState({
    email: "",
    first_name: "",
    last_name: "",
    role_id: "",
  })
  const [inviteTabs, setInviteTabs] = useState<TabPermissionMap>(roleTabDefaults("staff"))

  async function load() {
    try {
    const [userPage, rolePage] = await Promise.all([
      api<Page<UserProfile>>("/api/users?page=1&page_size=100"),
      api<Page<RoleRecord>>("/api/roles?page=1&page_size=100"),
    ])
    const visible = rolePage.items.filter((role) => {
      if (user?.role_name === "super_admin") return true
      return role.role_name === "accountant" || role.role_name === "staff"
    })
    setMembers(userPage.items)
    setRoles(visible)
    setForm((current) => ({
      ...current,
      role_id: current.role_id || visible.find((role) => role.role_name === "staff")?.id || visible[0]?.id || "",
    }))
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    if (!canAccessAdmin) return
    void load().catch((caught) => setError(errorMessage(caught)))
  }, [canAccessAdmin, user?.role_name])

  useEffect(() => {
    if (!canAccessAdmin) return
    let alive = true
    setAttendanceLoading(true)
    const from = `${month.year}-${String(month.month).padStart(2, "0")}-01`
    const last = new Date(month.year, month.month, 0).getDate()
    const to = `${month.year}-${String(month.month).padStart(2, "0")}-${String(last).padStart(2, "0")}`
    Promise.all([
      api<AttendanceRow[]>(`/api/attendance?year=${month.year}&month=${month.month}`),
      api<PersonEvent[]>(`/api/activity?from=${from}&to=${to}&kind=personnel`),
    ])
      .then(([att, ppl]) => {
        if (!alive) return
        setSessions(att)
        setPeopleLog(ppl)
      })
      .catch((caught) => {
        if (alive) setError(errorMessage(caught))
      })
      .finally(() => {
        if (alive) setAttendanceLoading(false)
      })
    return () => {
      alive = false
    }
  }, [canAccessAdmin, month.year, month.month])

  async function invite(event: FormEvent) {
    event.preventDefault()
    setError("")
    setNotice("")
    await guard(async () => {
    try {
      const inviteRole = inviteRoles.some((role) => role.id === form.role_id)
        ? form.role_id
        : inviteRoles.find((role) => role.role_name === "staff")?.id ?? inviteRoles[0]?.id ?? ""
      const result = await api<{ message: string }>("/api/auth/invites", {
        method: "POST",
        body: JSON.stringify({
          ...form,
          role_id: inviteRole,
          last_name: form.last_name || null,
          tab_permissions: inviteTabs,
        }),
      })
      setNotice(result.message)
      setPeopleLog(await peopleThisMonth(month))
      setInviteOpen(false)
      setForm({
        email: "",
        first_name: "",
        last_name: "",
        role_id: roles.find((role) => role.role_name === "staff")?.id ?? roles[0]?.id ?? "",
      })
      setInviteTabs(roleTabDefaults("staff"))
    } catch (caught) {
      setError(errorMessage(caught))
    }
    })
  }

  async function saveIdentity(values: IdentityValues) {
    if (!editing || !user) return
    setEditError("")
    await guard(async () => {
    setPending(true)
    try {
      const updated = await api<UserProfile>(`/api/users/${editing.id}`, {
        method: "PATCH",
        body: JSON.stringify({
          first_name: values.first_name,
          last_name: values.last_name || null,
          email: values.email,
          ...(user.role_name === "super_admin"
            ? { identity_overridden: values.identity_overridden ?? true }
            : {}),
          ...(roleId ? { role_id: roleId } : {}),
        }),
      })
      setMembers((current) => current.map((member) => (member.id === updated.id ? updated : member)))
      setEditing(null)
      setNotice("Profile updated successfully.")
    } catch (caught) {
      setEditError(errorMessage(caught))
    } finally {
      setPending(false)
    }
    })
  }

  async function saveAccess(event: FormEvent) {
    event.preventDefault()
    if (!accessMember) return
    setEditError("")
    await guard(async () => {
      setPending(true)
      try {
        const updated = await api<UserProfile>(`/api/users/${accessMember.id}`, {
          method: "PATCH",
          body: JSON.stringify({ tab_permissions: accessMap }),
        })
        setMembers((current) => current.map((member) => (member.id === updated.id ? updated : member)))
        setAccessMember(null)
        setNotice("Tab access updated.")
        await refreshUser().catch(() => undefined)
      } catch (caught) {
        setEditError(errorMessage(caught))
      } finally {
        setPending(false)
      }
    })
  }

  async function removeAccount(member: UserProfile, reason: string, onError: (message: string) => void) {
    const note = reason.trim()
    if (!note) {
      onError("Write why this member is being removed.")
      return
    }
    onError("")
    await guard(async () => {
      setPending(true)
      try {
        const result = await api<{ emailed: boolean }>(`/api/users/${member.id}/remove`, {
          method: "POST",
          body: JSON.stringify({ reason: note }),
        })
        setMembers((current) => current.filter((row) => row.id !== member.id))
        if (editing?.id === member.id) setEditing(null)
        setRemoveReason("")
        setConflictReason("")
        setNotice(
          result.emailed
            ? "Member removed. A short note was emailed to them."
            : "Member removed. The reason is in the log. The email could not be sent.",
        )
        setPeopleLog(await peopleThisMonth(month))
      } catch (caught) {
        onError(errorMessage(caught))
      } finally {
        setPending(false)
      }
    })
  }

  async function removeMember(event: FormEvent) {
    event.preventDefault()
    if (!editing) return
    await removeAccount(editing, removeReason, setEditError)
  }

  if (!canAccessAdmin || !user) {
    return <Navigate to="/" replace />
  }

  const orderedRoles = [...roles].sort(
    (left, right) => ROLE_ORDER.indexOf(left.role_name as (typeof ROLE_ORDER)[number]) -
      ROLE_ORDER.indexOf(right.role_name as (typeof ROLE_ORDER)[number]),
  )
  const inviteRoles = orderedRoles.filter((role) => role.role_name !== "super_admin")
  const superAdmins = members.filter((member) => member.role_name === "super_admin")
  const extraSuperAdmins = superAdmins.filter(
    (member) => member.email.trim().toLowerCase() !== KEEPER_SUPER_ADMIN,
  )

  const ownRole = user.role_name ?? "staff"
  const ownTheme = ROLE_THEME[ownRole] ?? ROLE_THEME.staff
  const visibleMembers = members.filter((member) => {
    if (member.role_name !== tab) return false
    const haystack = `${member.first_name} ${member.last_name ?? ""} ${member.email}`.toLowerCase()
    return haystack.includes(query.trim().toLowerCase())
  })

  return (
    <div className="space-y-6">
      <PageTitle
        title="Plant Personnel & Access Control"
        hint="Only super admins and admins see this page. The calendar shows sign-in and sign-out for every role."
        icon={Users}
        badge={`${members.length} Members`}
        action={
          <TabWrite tab="users">
          <Dialog open={inviteOpen} onOpenChange={setInviteOpen}>
            <DialogTrigger asChild>
              <Button className="rounded-xl bg-green-600 hover:bg-green-700 font-semibold text-white shadow-xs transition-all active:scale-[0.98]">
                <UserPlus className="mr-1.5 size-4" />
                Invite New Member
              </Button>
            </DialogTrigger>
            <DialogContent className="sm:max-w-lg bg-white border-gray-200/90 shadow-xl">
              <FormBusy show={busy} label="Sending invite" />
              <DialogHeader>
                <div className="flex items-center gap-3">
                  <div className="tone tone-emerald grid size-10 place-items-center rounded-xl">
                    <UserPlus className="size-5" />
                  </div>
                  <div>
                    <DialogTitle className="text-lg font-bold text-gray-900">Invite Plant Member</DialogTitle>
                    <DialogDescription className="text-xs text-gray-500">
                      An email invitation will be dispatched with single-click setup.
                    </DialogDescription>
                  </div>
                </div>
              </DialogHeader>
              <form className="mt-4 grid gap-4" onSubmit={(event) => void invite(event)}>
                <div className="grid gap-3 sm:grid-cols-2">
                  <div className="grid gap-1.5 text-sm">
                    <Label htmlFor="first_name" className="text-xs font-semibold text-gray-700">First Name</Label>
                    <Input
                      id="first_name"
                      placeholder="e.g. Vikram"
                      value={form.first_name}
                      onChange={(event) => setForm({ ...form, first_name: event.target.value })}
                      required
                    />
                  </div>
                  <div className="grid gap-1.5 text-sm">
                    <Label htmlFor="last_name" className="text-xs font-semibold text-gray-700">Last Name</Label>
                    <Input
                      id="last_name"
                      placeholder="e.g. Patil"
                      value={form.last_name}
                      onChange={(event) => setForm({ ...form, last_name: event.target.value })}
                    />
                  </div>
                </div>
                <div className="grid gap-1.5 text-sm">
                  <Label htmlFor="invite_email" className="text-xs font-semibold text-gray-700">Work Email Address</Label>
                  <Input
                    id="invite_email"
                    type="email"
                    placeholder="vikram@saidayasteel.com"
                    value={form.email}
                    onChange={(event) => setForm({ ...form, email: event.target.value })}
                    required
                  />
                </div>
                <div className="grid gap-1.5 text-sm">
                  <Label htmlFor="role_id" className="text-xs font-semibold text-gray-700">Assigned Plant Role</Label>
                  <select
                    id="role_id"
                    className="h-10 rounded-xl border border-gray-200 bg-white px-3 text-sm font-medium text-gray-900 shadow-2xs focus:border-green-600 focus:ring-2 focus:ring-green-500/20 focus:outline-none"
                    value={inviteRoles.some((role) => role.id === form.role_id) ? form.role_id : inviteRoles.find((role) => role.role_name === "staff")?.id ?? ""}
                    onChange={(event) => {
                      const nextRole = inviteRoles.find((role) => role.id === event.target.value)
                      setForm({ ...form, role_id: event.target.value })
                      setInviteTabs(roleTabDefaults(nextRole?.role_name))
                    }}
                    required
                  >
                    {inviteRoles.map((role) => (
                      <option key={role.id} value={role.id}>
                        {roleLabel(role.role_name)}
                      </option>
                    ))}
                  </select>
                </div>
                <TabAccessGrid
                  roleName={inviteRoles.find((role) => role.id === form.role_id)?.role_name ?? "staff"}
                  value={inviteTabs}
                  onChange={setInviteTabs}
                />
                {error ? <p className="text-xs font-semibold text-rose-600">{error}</p> : null}
                <DialogFooter className="mt-2 border-t border-gray-100 pt-3">
                  <Button
                    type="button"
                    variant="outline"
                    className="border-gray-200 text-gray-700 hover:bg-gray-50"
                    onClick={() => setInviteOpen(false)}
                  >
                    Cancel
                  </Button>
                  <TabWrite tab="users">
                  <Button
                    type="submit"
                    disabled={busy}
                    className="rounded-xl bg-green-600 hover:bg-green-700 font-semibold text-white shadow-xs"
                  >
                    Send Invitation
                  </Button>
                  </TabWrite>
                </DialogFooter>
              </form>
            </DialogContent>
          </Dialog>
          </TabWrite>
        }
      />

      <div className="flex flex-wrap items-center gap-2" role="tablist" aria-label="Roles">
        {ROLE_ORDER.map((roleName) => {
          const style = ROLE_THEME[roleName]
          const selected = tab === roleName
          const count = members.filter((member) => member.role_name === roleName).length
          return (
            <button
              key={roleName}
              type="button"
              role="tab"
              aria-selected={selected}
              className={cn(
                "inline-flex items-center gap-2 rounded-none border px-3.5 py-2 text-sm font-semibold text-white transition-colors",
                selected ? style.tab : style.idle,
              )}
              onClick={() => {
                setQuery("")
                setTab(roleName)
              }}
            >
              {roleLabel(roleName)}
              <span className="bg-white/20 px-1.5 text-[11px] font-mono text-white">
                {count}
              </span>
            </button>
          )
        })}
      </div>

      <article className="max-w-2xl border border-[var(--line)] bg-[var(--canvas)] p-5">
        <p className="font-mono text-[10px] font-bold uppercase tracking-wider text-gray-500">Your role</p>
        <div className="mt-1 flex items-center gap-2">
          <Shield className={cn("size-5", ownTheme.title)} />
          <h2 className={cn("text-lg font-bold tracking-tight", ownTheme.title)}>{roleLabel(ownRole)}</h2>
        </div>
        <p className="mt-2 text-sm leading-relaxed text-gray-700">{ROLE_NOTES[ownRole]}</p>
      </article>

      {notice ? <Notice variant="success">{notice}</Notice> : null}
      {error && !inviteOpen ? <Notice variant="error">{error}</Notice> : null}
      {superAdmins.length > 1 ? (
        <article className="max-w-2xl border border-[var(--line)] bg-[var(--canvas)] p-5">
          <p className="font-mono text-[10px] font-bold uppercase tracking-wider text-gray-500">Super admin conflict</p>
          <p className="mt-2 text-sm leading-relaxed text-gray-700">
            {superAdmins.length} super admin accounts are on this plant. Only {KEEPER_SUPER_ADMIN} should keep that role.
            Remove the other account. The reason is required and is written on the calendar and in the daily log.
          </p>
          <ul className="mt-4 grid gap-3">
            {superAdmins.map((member) => {
              const keeper = member.email.trim().toLowerCase() === KEEPER_SUPER_ADMIN
              return (
                <li key={member.id} className="border border-[var(--line)] px-3 py-3">
                  <p className="text-sm font-semibold text-gray-900">
                    {member.first_name} {member.last_name ?? ""}
                    {member.id === user.id ? " · You" : ""}
                  </p>
                  <p className="mt-1 text-xs text-gray-500">{member.email}</p>
                  <p className="mt-1 text-xs font-semibold text-gray-700">
                    {keeper ? "Keep this account." : "This account should be removed."}
                  </p>
                </li>
              )
            })}
          </ul>
          {extraSuperAdmins.some((member) => member.id !== user.id) ? (
            <div className="mt-4 grid gap-2">
              <Label htmlFor="conflict_reason" className="text-xs font-semibold text-gray-700">Reason for removal</Label>
              <textarea
                id="conflict_reason"
                required
                value={conflictReason}
                onChange={(event) => setConflictReason(event.target.value)}
                placeholder="Why the extra super admin is being removed"
                className="min-h-20 rounded-xl border border-gray-200 bg-white px-3 py-2 text-sm text-gray-900"
              />
              {extraSuperAdmins.filter((member) => member.id !== user.id).map((member) => (
                <TabWrite tab="users">
                <Button
                  key={member.id}
                  type="button"
                  variant="outline"
                  disabled={pending || conflictReason.trim().length === 0}
                  className="justify-self-start rounded-xl border-rose-200 bg-white text-xs font-semibold text-rose-700 hover:bg-rose-50"
                  onClick={() => void removeAccount(member, conflictReason, setError)}
                >
                  Remove {member.email}
                </Button>
                </TabWrite>
              ))}
            </div>
          ) : (
            <p className="mt-4 text-xs text-gray-500">
              Sign in as {KEEPER_SUPER_ADMIN} to remove the other super admin.
            </p>
          )}
        </article>
      ) : null}

      {loading ? (
        <PageLoading label="Loading people" variant="table" cols={5} count={5} />
      ) : (
        <div className="overflow-hidden border border-black bg-white shadow-xs">
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-gray-200 bg-gray-50 px-5 py-3.5">
              <span className="text-xs font-bold uppercase tracking-wider text-gray-700">
                {roleLabel(tab)} directory
              </span>
              <label className="relative block">
                <Search className="pointer-events-none absolute top-2.5 left-2.5 size-3.5 text-gray-400" />
                <input
                  value={query}
                  onChange={(event) => setQuery(event.target.value)}
                  placeholder="Search name or email"
                  className="h-9 w-56 border border-black bg-white pr-3 pl-8 text-xs text-gray-900 outline-none"
                />
              </label>
            </div>
            <div className="overflow-x-auto">
              <Table className="min-w-[760px]">
                <TableHeader className="bg-gray-50/50">
                  <TableRow className="border-gray-100">
                    <TableHead className="text-xs font-bold text-gray-700">Member</TableHead>
                    <TableHead className="text-xs font-bold text-gray-700">Email</TableHead>
                    <TableHead className="text-xs font-bold text-gray-700">Identity</TableHead>
                    <TableHead className="w-24 text-right text-xs font-bold text-gray-700">Actions</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {visibleMembers.length === 0 ? (
                    <TableRow>
                      <TableCell colSpan={4} className="py-8 text-center text-xs text-gray-500">
                        No one in this role matches that search.
                      </TableCell>
                    </TableRow>
                  ) : visibleMembers.map((member) => {
                    const editable = canEditIdentity(user, member)
                    const initials = [member.first_name?.[0], member.last_name?.[0]].filter(Boolean).join("").toUpperCase() || "U"
                    const chip = ROLE_THEME[member.role_name || ""] ?? ROLE_THEME.staff
                    return (
                      <TableRow key={member.id} className="border-gray-100 hover:bg-gray-50/80">
                        <TableCell>
                          <div className="flex items-center gap-3">
                            <div className={cn("grid size-9 shrink-0 place-items-center border text-xs font-bold", chip.chip)}>
                              {initials}
                            </div>
                            <div>
                              <p className="font-semibold text-gray-900">
                                {member.first_name} {member.last_name ?? ""}
                                {member.id === user.id ? (
                                  <span className="ml-2 border border-black bg-gray-900 px-1.5 py-0.5 text-[10px] font-bold text-white">You</span>
                                ) : null}
                              </p>
                            </div>
                          </div>
                        </TableCell>
                        <TableCell className="text-xs font-medium text-gray-600">
                          <div className="flex items-center gap-1.5">
                            <Mail className="size-3 text-gray-400" />
                            <span>{member.email}</span>
                          </div>
                        </TableCell>
                        <TableCell>
                          {member.identity_overridden ? (
                            <span className="tone tone-violet inline-flex items-center gap-1.5 px-2.5 py-0.5 text-xs font-medium">
                              <KeyRound className="size-3" />
                              Locked
                            </span>
                          ) : (
                            <span className="inline-flex items-center gap-1.5 text-xs text-gray-500">
                              <UserCheck className="size-3 text-green-700" />
                              Self-managed
                            </span>
                          )}
                        </TableCell>
                        <TableCell className="text-right">
                          <div className="flex justify-end gap-2">
                          {editable ? (
                            <Button
                              variant="outline"
                              size="sm"
                              className="rounded-none border-black bg-white text-xs font-semibold text-gray-800 hover:bg-gray-50"
                              onClick={() => {
                                setRoleId(member.role_id)
                                setRemoveReason("")
                                setEditError("")
                                setEditing(member)
                              }}
                            >
                              Edit
                            </Button>
                          ) : null}
                          <TabWrite tab="users">
                          <Button
                            variant="outline"
                            size="sm"
                            className="rounded-none border-black bg-white text-xs font-semibold text-gray-800 hover:bg-gray-50"
                            onClick={() => {
                              setAccessMember(member)
                              setAccessMap(normalizeTabMap(member.effective_tab_permissions ?? member.tab_permissions, member.role_name))
                            }}
                          >
                            Edit Access
                          </Button>
                          </TabWrite>
                          </div>
                        </TableCell>
                      </TableRow>
                    )
                  })}
                </TableBody>
              </Table>
            </div>
          </div>
      )}

      <AttendanceCalendar
        month={month}
        selectedDay={selectedDay}
        sessions={sessions}
        loading={attendanceLoading}
        onMonth={(next) => {
          setMonth(next)
          setSelectedDay(`${next.year}-${String(next.month).padStart(2, "0")}-01`)
        }}
        people={peopleLog}
        onSelectDay={setSelectedDay}
      />
      <FloorPay />

      {/* Edit Profile Modal */}
      <Dialog open={editing !== null} onOpenChange={(open) => { if (!open) { setEditing(null); setRemoveReason("") } }}>
        <DialogContent className="sm:max-w-lg bg-white border-gray-200/90 shadow-xl">
          <DialogHeader>
            <DialogTitle className="text-lg font-bold text-gray-900">Edit Member Account</DialogTitle>
            <DialogDescription className="text-xs text-gray-500">
              {editing ? `${editing.first_name} ${editing.last_name ?? ""} · ${roleLabel(editing.role_name)}` : ""}
            </DialogDescription>
          </DialogHeader>
          {editing ? (
            <div className="mt-4">
              <IdentityForm
                key={editing.id}
                initial={{
                  first_name: editing.first_name,
                  last_name: editing.last_name ?? "",
                  email: editing.email,
                  identity_overridden: user.role_name === "super_admin" ? true : editing.identity_overridden,
                }}
                disabled={!canEditTab("users")}
                pending={pending}
                error={editError}
                showOverride={user.role_name === "super_admin"}
                onSubmit={saveIdentity}
                saveWrap={(save) => <TabWrite tab="users">{save}</TabWrite>}
              />
              <div className="mt-4 grid gap-2 border-t border-gray-100 pt-4">
                <Label htmlFor="member_role" className="text-xs font-semibold text-gray-700">Designation</Label>
                <select
                  id="member_role"
                  className="h-10 rounded-xl border border-gray-200 bg-white px-3 text-sm font-medium text-gray-900 disabled:opacity-50"
                  value={roleId}
                  disabled={!canEditTab("users")}
                  onChange={(event) => setRoleId(event.target.value)}
                >
                  {orderedRoles
                    .filter((role) => role.role_name !== "super_admin" || editing.role_name === "super_admin")
                    .map((role) => (
                      <option key={role.id} value={role.id}>
                        {roleLabel(role.role_name)}
                      </option>
                    ))}
                </select>
                <p className="text-[11px] text-gray-500">Save Profile stores this designation with the name and email.</p>
              </div>
              {editing.id !== user.id && !(
                editing.email.trim().toLowerCase() === KEEPER_SUPER_ADMIN && superAdmins.length > 1
              ) ? (
                <form className="mt-4 grid gap-2 border-t border-gray-100 pt-4" onSubmit={(event) => void removeMember(event)}>
                  <Label htmlFor="remove_reason" className="text-xs font-semibold text-gray-700">Reason for removal</Label>
                  <textarea
                    id="remove_reason"
                    required
                    value={removeReason}
                    onChange={(event) => setRemoveReason(event.target.value)}
                    placeholder="Why this member is leaving"
                    className="min-h-20 rounded-xl border border-gray-200 bg-white px-3 py-2 text-sm text-gray-900"
                  />
                  <TabWrite tab="users">
                  <Button
                    type="submit"
                    variant="outline"
                    disabled={pending || removeReason.trim().length === 0}
                    className="justify-self-start rounded-xl border-rose-200 bg-white text-xs font-semibold text-rose-700 hover:bg-rose-50"
                  >
                    Remove member
                  </Button>
                  </TabWrite>
                </form>
              ) : editing.email.trim().toLowerCase() === KEEPER_SUPER_ADMIN && superAdmins.length > 1 ? (
                <p className="mt-4 border-t border-gray-100 pt-4 text-xs text-gray-500">
                  This is the super admin account that stays. Remove the other one from the conflict notice.
                </p>
              ) : null}
            </div>
          ) : null}
        </DialogContent>
      </Dialog>

      <Dialog open={accessMember !== null} onOpenChange={(open) => !open && setAccessMember(null)}>
        <DialogContent className="sm:max-w-lg border-gray-200 bg-white">
          <DialogHeader>
            <DialogTitle className="text-lg font-bold text-gray-900">Edit Access</DialogTitle>
            <DialogDescription>
              {accessMember ? `${accessMember.first_name} ${accessMember.last_name ?? ""}`.trim() : "Member"} · {roleLabel(accessMember?.role_name)}
            </DialogDescription>
          </DialogHeader>
          <form className="grid gap-4" onSubmit={(event) => void saveAccess(event)}>
            <TabAccessGrid
              roleName={accessMember?.role_name ?? "staff"}
              value={accessMap}
              onChange={setAccessMap}
              lockUsers={accessMember?.role_name === "super_admin"}
            />
            {editError ? <p className="text-xs font-semibold text-rose-600">{editError}</p> : null}
            <DialogFooter>
              <Button type="button" variant="outline" onClick={() => setAccessMember(null)}>Cancel</Button>
              <TabWrite tab="users">
              <Button type="submit" disabled={pending || busy}>Save access</Button>
              </TabWrite>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  )
}

type PersonEvent = { id: string; occurred_at: string; summary: string }

type MonthCursor = { year: number; month: number }

async function peopleThisMonth(month: MonthCursor) {
  const from = `${month.year}-${String(month.month).padStart(2, "0")}-01`
  const last = new Date(month.year, month.month, 0).getDate()
  const to = `${month.year}-${String(month.month).padStart(2, "0")}-${String(last).padStart(2, "0")}`
  return api<PersonEvent[]>(`/api/activity?from=${from}&to=${to}&kind=personnel`)
}

function AttendanceCalendar({
  month,
  selectedDay,
  sessions,
  loading,
  people,
  onMonth,
  onSelectDay,
}: {
  month: MonthCursor
  selectedDay: string
  sessions: AttendanceRow[]
  loading?: boolean
  people: PersonEvent[]
  onMonth: (next: MonthCursor) => void
  onSelectDay: (day: string) => void
}) {
  const cells = monthCells(month.year, month.month)
  const marked = new Set([
    ...sessions.map((row) => indiaDayKey(new Date(row.signed_in_at))),
    ...people.map((row) => indiaDayKey(new Date(row.occurred_at))),
  ])
  const dayRows = sessions
    .filter((row) => indiaDayKey(new Date(row.signed_in_at)) === selectedDay)
    .sort((left, right) => left.signed_in_at.localeCompare(right.signed_in_at))
  const dayPeople = people
    .filter((row) => indiaDayKey(new Date(row.occurred_at)) === selectedDay)
    .sort((left, right) => left.occurred_at.localeCompare(right.occurred_at))
  const label = new Date(month.year, month.month - 1, 1).toLocaleDateString("en-IN", {
    month: "long",
    year: "numeric",
  })

  function shift(delta: number) {
    const date = new Date(month.year, month.month - 1 + delta, 1)
    onMonth({ year: date.getFullYear(), month: date.getMonth() + 1 })
  }

  return (
    <section className="overflow-hidden border-2 border-black bg-white shadow-md">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b-2 border-black px-5 py-3.5">
        <div>
          <h2 className="text-xs font-bold uppercase tracking-wider text-gray-700 flex items-center gap-2">
            Attendance
            {loading ? <Loader2 className="size-3.5 animate-spin text-[var(--scheme)]" /> : null}
          </h2>
          <p className="mt-1 text-xs text-gray-500">Sign-in, sign-out, and member changes. India time. Amber days are gazetted public holidays.</p>
        </div>
        <div className="flex items-center gap-2">
          <button type="button" className="grid size-8 place-items-center border border-black" onClick={() => shift(-1)} aria-label="Previous month">
            <ChevronLeft className="size-4" />
          </button>
          <span className="min-w-36 text-center text-sm font-semibold text-gray-900">{label}</span>
          <button type="button" className="grid size-8 place-items-center border border-black" onClick={() => shift(1)} aria-label="Next month">
            <ChevronRight className="size-4" />
          </button>
        </div>
      </div>
      <div className="grid grid-cols-7 border-b-2 border-black text-center text-[11px] font-bold uppercase tracking-wider text-gray-500">
        {["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"].map((name) => (
          <div key={name} className="px-1 py-2">{name}</div>
        ))}
      </div>
      <div className="grid grid-cols-7">
        {cells.map((day, index) => {
          const key = day ? dayKey(month.year, month.month, day) : `empty-${index}`
          const selected = day !== null && key === selectedDay
          const holiday = day !== null ? holidayName(key) : null
          return (
            <button
              key={key}
              type="button"
              disabled={day === null}
              title={holiday ?? undefined}
              onClick={() => day !== null && onSelectDay(key)}
              className={cn(
                "flex min-h-14 flex-col items-center justify-center border-r border-b border-gray-400 px-0.5 py-1 text-sm disabled:bg-transparent",
                selected
                  ? "bg-gray-900 font-bold text-white"
                  : holiday
                    ? "bg-amber-50 text-gray-900 hover:bg-amber-100"
                    : "text-gray-800 hover:bg-gray-100",
              )}
            >
              <span>{day ?? ""}</span>
              {holiday ? (
                <span className={cn("max-w-full truncate text-[9px] font-medium leading-tight", selected ? "text-amber-200" : "text-amber-800")}>
                  {holiday}
                </span>
              ) : null}
              {day !== null && marked.has(key) && !selected ? (
                <span className="mt-0.5 block size-1.5 bg-gray-900" />
              ) : null}
            </button>
          )
        })}
      </div>
      <ul className="divide-y divide-gray-100">
        {dayPeople.map((row) => (
          <li key={row.id} className="px-5 py-3 text-sm text-gray-900">
            <span className="font-semibold">{clockTime(row.occurred_at)}</span>
            <span className="ml-2">{row.summary}</span>
          </li>
        ))}
        {dayRows.length === 0 && dayPeople.length === 0 ? (
          <li className="px-5 py-4 text-xs text-gray-500">No sign-in on this day.</li>
        ) : dayRows.map((row) => (
          <li key={row.id} className="flex flex-wrap items-baseline justify-between gap-2 px-5 py-3">
            <p className="text-sm font-semibold text-gray-900">
              {row.person}
              <span className="ml-2 text-xs font-medium text-gray-500">{roleLabel(row.role_name)}</span>
            </p>
            <p className="text-xs text-gray-600">
              In {clockTime(row.signed_in_at)}
              <span className="mx-1.5 text-gray-300">/</span>
              {row.signed_out_at ? `Out ${clockTime(row.signed_out_at)}` : "Still signed in"}
            </p>
          </li>
        ))}
      </ul>
    </section>
  )
}

function indiaMonth(): MonthCursor {
  const key = indiaDayKey()
  const [year, month] = key.split("-").map(Number)
  return { year, month }
}

function indiaDayKey(date = new Date()): string {
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Kolkata",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(date)
}

function dayKey(year: number, month: number, day: number): string {
  return `${year}-${String(month).padStart(2, "0")}-${String(day).padStart(2, "0")}`
}

function monthCells(year: number, month: number): Array<number | null> {
  const first = new Date(`${dayKey(year, month, 1)}T12:00:00+05:30`)
  const lead = (first.getUTCDay() + 6) % 7
  const count = new Date(year, month, 0).getDate()
  return [...Array<number | null>(lead).fill(null), ...Array.from({ length: count }, (_, index) => index + 1)]
}

function clockTime(value: string): string {
  return new Date(value).toLocaleTimeString("en-IN", {
    timeZone: "Asia/Kolkata",
    hour: "2-digit",
    minute: "2-digit",
  })
}
