import { useEffect, useState, type FormEvent } from "react"
import {
  Mail,
  MessageSquare,
  Pencil,
  Phone,
  PlusCircle,
  Trash2,
  UserRound,
} from "lucide-react"

import { CustomerFields, customerPayload, emptyCustomer } from "@/components/CustomerFields"
import { TabWrite } from "@/components/TabWrite"
import { PageLoading } from "@/components/PlantLoader"
import { Notice, PageTitle } from "@/components/plant-ui"
import { Button } from "@/components/ui/button"
import {
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog"
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table"
import { api, errorMessage, peek, plain, type Page } from "@/lib/api"
import { useRefreshWhenShown } from "@/lib/visible"

type Customer = {
  id: string
  name: string
  contact_person_name?: string | null
  is_company?: boolean
  alt_phone_number?: string | null
  state: string
  phone_number: string
  email: string
  gst_number: string | null
  whatsapp_mode: string
  whatsapp_number: string | null
  address: string
}

const emptyForm = emptyCustomer

export function CustomersPage() {
  const [rows, setRows] = useState<Customer[]>(
    () => peek<Page<Customer>>("/api/customers/?page=1&page_size=100")?.items ?? [],
  )
  const [error, setError] = useState("")
  const [loading, setLoading] = useState(
    () => peek<Page<Customer>>("/api/customers/?page=1&page_size=100") === undefined,
  )
  const [showCreate, setShowCreate] = useState(false)
  const [editing, setEditing] = useState<Customer | null>(null)
  const [form, setForm] = useState(emptyForm)
  const [focus, setFocus] = useState<string | null>(null)
  const [orders, setOrders] = useState<{ id: string; customer_id: string; status: string }[]>([])
  const [invoices, setInvoices] = useState<{ id: string; customer_id: string; number: string; status: string; total_amount: string; amount_paid: string }[]>([])

  async function load() {
    try {
      const page = await api<Page<Customer>>("/api/customers/?page=1&page_size=100")
      setRows(page.items)
      const [orderRows, invoiceRows] = await Promise.all([
        api<{ id: string; customer_id: string; status: string }[]>("/api/sales/orders"),
        api<{ id: string; customer_id: string; number: string; status: string; total_amount: string; amount_paid: string }[]>("/api/invoices"),
      ])
      setOrders(orderRows)
      setInvoices(invoiceRows)
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    void load().catch((caught) => setError(errorMessage(caught)))
  }, [])
  useRefreshWhenShown("/customers", load, (caught) => setError(errorMessage(caught)))

  function closeForm() {
    setShowCreate(false)
    setEditing(null)
    setForm(emptyForm)
  }

  function openCreate() {
    setEditing(null)
    setForm(emptyForm)
    setShowCreate(true)
  }

  function openEdit(row: Customer) {
    setEditing(row)
    setForm({
      name: row.name,
      contact_person_name: row.contact_person_name ?? "",
      alt_phone_number: row.alt_phone_number ?? "",
      is_company: Boolean(row.is_company),
      email: row.email,
      phone_number: row.phone_number,
      address: row.address,
      state: row.state,
      gst_number: row.gst_number ?? "",
      whatsapp_mode: row.whatsapp_mode || "main",
      whatsapp_number: row.whatsapp_number ?? "",
    })
    setShowCreate(true)
  }

  function payload() {
    return customerPayload(form)
  }

  async function save(event: FormEvent) {
    event.preventDefault()
    setError("")
    const body = payload()
    const currentEdit = editing
    try {
      const saved = currentEdit
        ? await api<Customer>(`/api/customers/${currentEdit.id}`, {
            method: "PATCH",
            body: JSON.stringify(body),
          })
        : await api<Customer>("/api/customers/", { method: "POST", body: JSON.stringify(body) })
      setRows((current) =>
        currentEdit ? current.map((row) => (row.id === saved.id ? saved : row)) : [saved, ...current],
      )
      closeForm()
    } catch (caught) {
      setError(errorMessage(caught))
    }
  }

  async function remove(row: Customer) {
    if (!window.confirm(`Delete ${row.name}?`)) return
    setError("")
    try {
      await api(`/api/customers/${row.id}`, { method: "DELETE" })
      setRows((current) => current.filter((item) => item.id !== row.id))
    } catch (caught) {
      setError(errorMessage(caught))
    }
  }

  return (
    <div className="space-y-6">
      <PageTitle
        title="Customer Client Accounts"
        hint="Client registry. Customer state governs automated CGST+SGST versus IGST taxation rules."
        icon={UserRound}
        badge={`${rows.length} Clients`}
        action={
          <Dialog open={showCreate} onOpenChange={(open) => (open ? setShowCreate(true) : closeForm())}>
            <TabWrite tab="customers">
            <Button
              type="button"
              className="rounded-xl bg-green-600 hover:bg-green-700 font-semibold text-white shadow-xs transition-all active:scale-[0.98]"
              onClick={openCreate}
            >
              <PlusCircle className="mr-1.5 size-4" />
              Add New Customer
            </Button>
            </TabWrite>
            <DialogContent className="sm:max-w-2xl bg-white border-gray-200/90 shadow-xl">
              <DialogHeader>
                <div className="flex items-center gap-2.5">
                  <div className="tone tone-emerald grid size-9 place-items-center rounded-xl">
                    <UserRound className="size-5" />
                  </div>
                  <DialogTitle className="text-lg font-bold text-gray-900">
                    {editing ? "Edit Customer Client" : "Register New Customer Client"}
                  </DialogTitle>
                </div>
              </DialogHeader>
              <form className="mt-2 grid gap-4 sm:grid-cols-2" onSubmit={(event) => void save(event)}>
                <CustomerFields form={form} onChange={setForm} />
                <DialogFooter className="mt-3 flex items-center justify-end gap-2 sm:col-span-2 border-t border-gray-100 pt-4">
                  <Button
                    type="button"
                    variant="outline"
                    className="border-gray-200 text-gray-700 hover:bg-gray-50"
                    onClick={closeForm}
                  >
                    Cancel
                  </Button>
                  <TabWrite tab="customers">
                  <Button
                    type="submit"
                    className="rounded-xl bg-green-600 hover:bg-green-700 font-semibold text-white shadow-xs"
                  >
                    {editing ? "Save changes" : "Save Customer Account"}
                  </Button>
                  </TabWrite>
                </DialogFooter>
              </form>
            </DialogContent>
          </Dialog>
        }
      />

      {error ? <Notice variant="error">{error}</Notice> : null}

      {/* Customers Table */}
      {loading ? (
        <PageLoading label="Loading customers" variant="table" cols={5} count={5} />
      ) : (
        <>
        <div className="overflow-hidden rounded-2xl border border-gray-200/90 bg-white shadow-xs">
        <div className="border-b border-gray-100 bg-gray-50/75 px-5 py-3.5">
          <span className="text-xs font-bold uppercase tracking-wider text-gray-700">
            Client Directory
          </span>
        </div>
        <div className="overflow-x-auto">
          <Table>
            <TableHeader className="bg-gray-50/50">
              <TableRow className="border-gray-100">
                <TableHead className="text-xs font-bold text-gray-700">Client Name</TableHead>
                <TableHead className="text-xs font-bold text-gray-700">State / Tax Type</TableHead>
                <TableHead className="text-xs font-bold text-gray-700">Contact</TableHead>
                <TableHead className="text-xs font-bold text-gray-700">GSTIN</TableHead>
                <TableHead className="text-xs font-bold text-gray-700">WhatsApp Alert</TableHead>
                <TableHead className="text-xs font-bold text-gray-700">Actions</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {rows.length === 0 ? (
                <TableRow>
                  <TableCell colSpan={6} className="py-8 text-center text-xs text-gray-500">
                    No customers registered yet.
                  </TableCell>
                </TableRow>
              ) : (
                rows.map((row) => (
                  <TableRow key={row.id} className="border-gray-100 hover:bg-gray-50/80">
                    <TableCell className="font-semibold text-gray-900">
                      <div>
                        <button type="button" className="text-left hover:underline" onClick={() => setFocus(row.id)}>{row.name}</button>
                        <p className="text-xs text-gray-500 font-normal">{row.address}</p>
                      </div>
                    </TableCell>
                    <TableCell>
                      <span className="tone tone-blue inline-block rounded-md px-2 py-0.5 text-xs font-semibold">
                        {row.state || "Home State (CGST+SGST)"}
                      </span>
                    </TableCell>
                    <TableCell>
                      <div className="flex flex-col gap-1 text-xs">
                        <a
                          href={`tel:${row.phone_number}`}
                          className="inline-flex items-center gap-1.5 text-green-700 font-medium hover:underline"
                        >
                          <Phone className="size-3" />
                          {row.phone_number}
                        </a>
                        <a
                          href={`mailto:${row.email}`}
                          className="inline-flex items-center gap-1.5 text-gray-500 hover:text-gray-900"
                        >
                          <Mail className="size-3" />
                          {row.email}
                        </a>
                      </div>
                    </TableCell>
                    <TableCell>
                      {row.gst_number ? (
                        <span className="tone tone-emerald inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1 text-xs font-mono font-bold">
                          <span className="size-1.5 rounded-full bg-white shadow-xs" />
                          {row.gst_number}
                        </span>
                      ) : (
                        <span className="text-xs text-gray-400">Unregistered / Retail</span>
                      )}
                    </TableCell>
                    <TableCell>
                      <span className="tone tone-emerald inline-flex items-center gap-1 rounded-md px-2 py-0.5 text-xs font-medium capitalize">
                        <MessageSquare className="size-3" />
                        {row.whatsapp_mode}
                      </span>
                    </TableCell>
                    <TableCell>
                      <div className="flex items-center gap-1.5">
                        <TabWrite tab="customers">
                        <Button
                          type="button"
                          variant="outline"
                          size="sm"
                          className="rounded-xl border-gray-200"
                          onClick={() => openEdit(row)}
                        >
                          <Pencil className="mr-1 size-3.5" />
                          Edit
                        </Button>
                        </TabWrite>
                        <TabWrite tab="customers">
                        <Button
                          type="button"
                          variant="outline"
                          size="sm"
                          className="rounded-xl border-red-200 text-red-700 hover:bg-red-50"
                          onClick={() => void remove(row)}
                        >
                          <Trash2 className="mr-1 size-3.5" />
                          Delete
                        </Button>
                        </TabWrite>
                      </div>
                    </TableCell>
                  </TableRow>
                ))
              )}
            </TableBody>
          </Table>
        </div>
      </div>
      <Dialog open={focus !== null} onOpenChange={(open) => { if (!open) setFocus(null) }}>
        <DialogContent className="border-gray-200 bg-white sm:max-w-md">
          <DialogHeader>
            <DialogTitle className="text-lg font-medium text-gray-900">{rows.find((row) => row.id === focus)?.name}</DialogTitle>
          </DialogHeader>
          <div className="space-y-4 text-sm">
            <div>
              <p className="text-[11px] font-medium uppercase tracking-[0.4px] text-gray-500">Open orders</p>
              <ul className="mt-2 space-y-1 text-gray-800">
                {orders.filter((order) => order.customer_id === focus && !["delivered", "cancelled"].includes(order.status)).length === 0
                  ? <li>None</li>
                  : orders.filter((order) => order.customer_id === focus && !["delivered", "cancelled"].includes(order.status)).map((order) => (
                    <li key={order.id}>{order.status} · {order.id.slice(0, 8)}</li>
                  ))}
              </ul>
            </div>
            <div>
              <p className="text-[11px] font-medium uppercase tracking-[0.4px] text-gray-500">Unpaid</p>
              <p className="mt-2 text-gray-900">
                ₹{plain(invoices.filter((invoice) => invoice.customer_id === focus && invoice.status !== "paid").reduce((sum, invoice) => sum + Number(invoice.total_amount) - Number(invoice.amount_paid), 0).toFixed(2))}
              </p>
            </div>
          </div>
          <DialogFooter>
            <Button type="button" variant="outline" className="rounded-md" onClick={() => setFocus(null)}>Close</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
      </>
      )}
    </div>
  )
}
