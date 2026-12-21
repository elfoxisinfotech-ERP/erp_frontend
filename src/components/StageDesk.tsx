import { useEffect, useState } from "react"
import { ChevronDown, Lock, Unlock } from "lucide-react"

import { WorkerPicker, type WorkerChoice } from "@/components/WorkerPicker"
import { TabWrite } from "@/components/TabWrite"
import { AccordionReveal, BlurIconSwap, ConfirmButton } from "@/components/ui/motion"
import { useConfirmPulse } from "@/lib/confirm-pulse"
import { Input } from "@/components/ui/input"
import { api } from "@/lib/api"
import type { TabKey } from "@/lib/tabPermissions"
import { cn } from "@/lib/utils"

const PROBLEM_REASONS = [
  "machine down",
  "no material",
  "waiting for previous stage",
  "people short",
  "outside, not back",
  "other",
] as const

const SCRAP_REASONS = [
  "cut wrong",
  "bend crack",
  "wrong angle",
  "weld defect",
  "scratch",
  "color reject",
  "pack damage",
  "other",
] as const

type InputLine = {
  input_id?: string
  item_name: string
  planned_quantity: string
  kind?: string | null
  taken_quantity?: string
}

type DeskMachine = { id: string; name: string; status: string }

type DeskSend = {
  id: string
  supplier_id: string
  supplier_name: string
  quantity: string
  sent_on: string
  still_out: string
  weight_kg?: string | null
  returned_weight_kg?: string | null
}

type DeskStage = {
  id: string
  operation_id: string
  operation_name: string | null
  started_at?: string | null
  good_quantity?: string
  scrap_quantity?: string
  problem_reason?: string | null
  problem_note?: string | null
  problem_machine_name?: string | null
  allows_send_out?: boolean
  standard_scrap_percent?: string | null
  sends?: DeskSend[]
}

type SheetDraft = { used: string; remnant: string; size: string }
type PulseTarget = "start" | "complete" | "scrap" | "problem" | "clear" | "send" | "return"

const selectClass =
  "h-10 w-full rounded-md border border-[var(--line)] bg-[var(--surface-2)] px-3 text-sm text-[var(--ink)] outline-none focus:border-[var(--scheme)]"

export function StageDesk({
  tab,
  jobId,
  jobStatus,
  quantity,
  remaining,
  stage,
  inputs,
  machines,
  bundleSize,
  busy,
  post,
}: {
  tab: TabKey
  jobId: string
  jobStatus: string
  quantity: string
  remaining: string
  stage: DeskStage
  inputs: InputLine[]
  machines?: DeskMachine[]
  bundleSize?: string | null
  busy?: boolean
  post: (path: string, body?: unknown) => Promise<boolean | void>
}) {
  const [choice, setChoice] = useState<WorkerChoice | null>(null)
  const [editedGood, setEditedGood] = useState<{ forRemaining: string; value: string } | null>(null)
  const [vendors, setVendors] = useState<{ id: string; name: string }[]>([])
  const [vendorsStageId, setVendorsStageId] = useState<string | null>(null)
  const [vendorId, setVendorId] = useState("")
  const [sendQty, setSendQty] = useState("")
  const [sendKg, setSendKg] = useState("")
  const [backKg, setBackKg] = useState("")
  const [sentOn, setSentOn] = useState(() =>
    new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Kolkata", year: "numeric", month: "2-digit", day: "2-digit" }).format(new Date()),
  )
  const [sendId, setSendId] = useState("")
  const [backGood, setBackGood] = useState("")
  const [backRejected, setBackRejected] = useState("")
  const [polish, setPolish] = useState("")
  const [firstPiece, setFirstPiece] = useState<boolean | null>(null)
  const [scrapQty, setScrapQty] = useState("")
  const [scrapReason, setScrapReason] = useState<string>(SCRAP_REASONS[0])
  const [problem, setProblem] = useState<string>(PROBLEM_REASONS[0])
  const [problemNote, setProblemNote] = useState("")
  const [machineId, setMachineId] = useState("")
  const [sheetDraft, setSheetDraft] = useState<Record<string, SheetDraft>>({})
  const [loadedMachinesForOp, setLoadedMachinesForOp] = useState<{ opId: string; rows: DeskMachine[] } | null>(null)
  const [exceptionsOpen, setExceptionsOpen] = useState(Boolean(stage.problem_reason || Number(stage.scrap_quantity || 0) > 0))
  const [vendorOpen, setVendorOpen] = useState(Boolean((stage.sends ?? []).some((row) => Number(row.still_out) > 0)))
  const [lastPulse, setLastPulse] = useState<PulseTarget | null>(null)
  const confirmPulse = useConfirmPulse(1300)

  const good = editedGood?.forRemaining === remaining ? editedGood.value : remaining
  const exceptionsShown = exceptionsOpen || Boolean(stage.problem_reason)
  const vendorsLoading = Boolean(stage.allows_send_out) && vendorsStageId !== stage.id
  const machinesLoading = !machines && loadedMachinesForOp?.opId !== stage.operation_id
  const name = (stage.operation_name || "").toLowerCase()
  const roster = machines ?? (loadedMachinesForOp?.opId === stage.operation_id ? loadedMachinesForOp.rows : [])
  const sheets = inputs.filter((row) => row.kind === "sheet" && row.input_id)
  const openSends = (stage.sends ?? []).filter((row) => Number(row.still_out) > 0)

  useEffect(() => {
    if (!stage.allows_send_out) return
    let alive = true
    api<{ id: string; name: string }[]>("/api/production-jobs/vendors")
      .then((rows) => {
        if (alive) setVendors(rows)
      })
      .catch(() => {
        if (alive) setVendors([])
      })
      .finally(() => {
        if (alive) setVendorsStageId(stage.id)
      })
    return () => {
      alive = false
    }
  }, [stage.allows_send_out, stage.id])

  useEffect(() => {
    if (machines) return
    let cancel = false
    api<DeskMachine[]>(`/api/machines?operation_id=${stage.operation_id}`)
      .then((rows) => {
        if (!cancel) setLoadedMachinesForOp({ opId: stage.operation_id, rows })
      })
      .catch(() => {
        if (!cancel) setLoadedMachinesForOp({ opId: stage.operation_id, rows: [] })
      })
    return () => {
      cancel = true
    }
  }, [machines, stage.operation_id])

  const open = jobStatus === "in_progress"
  const pending = jobStatus === "pending"
  const totalQty = Math.max(0, Number(quantity) || 0)
  const goodSoFar = Math.max(0, Number(stage.good_quantity || 0))
  const pct = totalQty > 0 ? Math.min(100, Math.round((goodSoFar / totalQty) * 100)) : 0

  async function send(target: PulseTarget, path: string, body?: unknown) {
    const ok = await post(`/api/production-jobs/${jobId}${path}`, body)
    if (ok !== false) {
      setLastPulse(target)
      confirmPulse.trigger()
      setScrapQty("")
      setProblemNote("")
    }
  }

  return (
    <div className="space-y-4">
      {/* Stage progress summary */}
      <div className="rounded-xl border border-[var(--line)] bg-[var(--surface-2)] p-4">
        <div className="flex flex-wrap items-center justify-between gap-3 text-xs text-[var(--ink-muted)]">
          <div className="flex flex-wrap items-center gap-4">
            <span>
              Good so far{" "}
              <strong className="font-medium tabular-nums text-[var(--ink)]">{stage.good_quantity || "0"}</strong> of {quantity}
            </span>
            <span>
              Scrap{" "}
              <strong className="font-medium tabular-nums text-[var(--ink)]">{stage.scrap_quantity || "0"}</strong>
            </span>
            <span>
              Remaining{" "}
              <strong className="font-medium tabular-nums text-[var(--scheme)]">{remaining}</strong>
            </span>
            {name === "packaging" && bundleSize ? <span>Bundle {bundleSize}</span> : null}
          </div>
          <span className="font-mono text-[11px] text-[var(--ink-soft)]">{pct}%</span>
        </div>
        <div className="mt-2.5 h-1.5 w-full overflow-hidden rounded-full bg-[var(--surface-3)]">
          <div
            className="h-full rounded-full bg-[var(--scheme)] transition-all duration-500 ease-out"
            style={{ width: `${pct}%` }}
          />
        </div>
      </div>

      {stage.problem_reason ? (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-amber-500/35 bg-amber-500/10 px-4 py-3 text-sm text-[var(--ink)]">
          <p>
            <span className="tone tone-amber mr-2 inline-block rounded px-1.5 py-0.5 text-[11px] font-medium">Problem</span>
            <strong>{stage.problem_reason}</strong>
            {stage.problem_machine_name ? ` — ${stage.problem_machine_name}` : ""}
            {stage.problem_note ? ` — ${stage.problem_note}` : ""}
          </p>
          <TabWrite tab={tab}>
          <ConfirmButton
            type="button"
            variant="outline"
            className="h-10"
            confirmed={confirmPulse.confirmed && lastPulse === "clear"}
            confirmedLabel="Cleared"
            disabled={busy || !open}
            onClick={() => void send("clear", `/stages/${stage.id}/problem/clear`)}
          >
            Clear problem
          </ConfirmButton>
          </TabWrite>
        </div>
      ) : null}

      {/* Step 1: Assign Worker + Start Gate */}
      <div className="rounded-xl border border-[var(--line)] bg-[var(--surface-2)]/60 p-4 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <p className="text-[11px] font-medium uppercase tracking-[0.4px] text-[var(--ink-soft)]">
            1. Worker Assignment
          </p>
          <span className="inline-flex items-center gap-1.5 text-[11px] text-[var(--ink-soft)]">
            <BlurIconSwap swapKey={open ? "unlocked" : "locked"}>
              {open ? <Unlock className="size-3.5 text-[var(--scheme)]" /> : <Lock className="size-3.5" />}
            </BlurIconSwap>
            {open ? "Material held · output unlocked" : "Start stage to unlock output"}
          </span>
        </div>
        <WorkerPicker operationId={stage.operation_id} value={choice} onChange={(next) => setChoice(next)} />
        <div className="pt-1">
          <TabWrite tab={tab}>
          <ConfirmButton
            type="button"
            variant={open ? "outline" : "default"}
            confirmed={confirmPulse.confirmed && lastPulse === "start"}
            confirmedLabel="Started"
            disabled={busy || !choice || (!pending && !open)}
            className="h-11 w-full sm:w-auto sm:min-w-44"
            onClick={() => void send("start", `/stages/${stage.id}/start`, choice)}
          >
            {open ? "Assign Worker & Restart" : "Start Stage & Hold Stock"}
          </ConfirmButton>
          </TabWrite>
        </div>
      </div>

      {/* Step 2: Operational Unlock Output Area */}
      {pending ? (
        <div className="flex items-center justify-between gap-3 rounded-xl border border-dashed border-[var(--line-strong)] bg-[var(--surface-2)]/30 px-4 py-3 text-xs text-[var(--ink-soft)]">
          <span>Select a worker and click <strong className="text-[var(--ink)]">Start Stage & Hold Stock</strong> to unlock output, scrap, and problem logging.</span>
          <Lock className="size-4 shrink-0 text-[var(--ink-soft)]" />
        </div>
      ) : null}

      <AccordionReveal open={open} flashKey={open ? "stage-unlocked" : ""}>
        <div className="space-y-4 pt-0.5">
          {/* Primary lane: Record Output */}
          <div className="rounded-xl border border-[var(--line)] bg-[var(--surface-2)]/60 p-4 space-y-3">
            <p className="text-[11px] font-medium uppercase tracking-[0.4px] text-[var(--ink-soft)]">
              2. Record Output
            </p>
            <div className="grid gap-3 sm:grid-cols-2">
              <label className="grid gap-1.5 text-xs font-medium text-[var(--ink-muted)]">
                Good quantity produced
                <Input type="number" min="0" step="any" className="h-10" value={good} onChange={(event) => setEditedGood({ forRemaining: remaining, value: event.target.value })} />
              </label>
              {name === "polishing" ? (
                <label className="grid gap-1.5 text-xs font-medium text-[var(--ink-muted)]">
                  Polish type
                  <select className={selectClass} value={polish} onChange={(event) => setPolish(event.target.value)}>
                    <option value="">Select dry or wet</option>
                    <option value="dry">Dry polish</option>
                    <option value="wet">Wet polish</option>
                  </select>
                </label>
              ) : null}
              {name === "shaping" ? (
                <label className="grid gap-1.5 text-xs font-medium text-[var(--ink-muted)]">
                  First piece inspection
                  <select
                    className={selectClass}
                    value={firstPiece === null ? "" : firstPiece ? "yes" : "no"}
                    onChange={(event) => setFirstPiece(event.target.value === "" ? null : event.target.value === "yes")}
                  >
                    <option value="">Did first piece pass?</option>
                    <option value="yes">Yes — first piece OK</option>
                    <option value="no">No — rework / hold</option>
                  </select>
                </label>
              ) : null}
            </div>

            {name === "cutting" && sheets.length > 0 ? (
              <div className="space-y-2.5 pt-1">
                <p className="text-[11px] font-medium uppercase tracking-[0.4px] text-[var(--ink-soft)]">Sheet usage & remnants</p>
                {sheets.map((row) => {
                  const draft = sheetDraft[row.input_id || ""] ?? { used: "", remnant: "", size: "" }
                  return (
                    <div key={row.input_id} className="grid gap-2 sm:grid-cols-4">
                      <div className="flex items-center text-xs font-medium text-[var(--ink)]">{row.item_name}</div>
                      <Input
                        type="number"
                        min="0"
                        step="any"
                        placeholder="Sheets used"
                        value={draft.used}
                        onChange={(event) =>
                          setSheetDraft({ ...sheetDraft, [row.input_id || ""]: { ...draft, used: event.target.value } })
                        }
                      />
                      <Input
                        type="number"
                        min="0"
                        step="any"
                        placeholder="Remnant returned"
                        value={draft.remnant}
                        onChange={(event) =>
                          setSheetDraft({ ...sheetDraft, [row.input_id || ""]: { ...draft, remnant: event.target.value } })
                        }
                      />
                      <Input
                        placeholder="Remnant size"
                        value={draft.size}
                        onChange={(event) =>
                          setSheetDraft({ ...sheetDraft, [row.input_id || ""]: { ...draft, size: event.target.value } })
                        }
                      />
                    </div>
                  )
                })}
              </div>
            ) : null}

            <div className="pt-1">
              <TabWrite tab={tab}>
              <ConfirmButton
                type="button"
                confirmed={confirmPulse.confirmed && lastPulse === "complete"}
                confirmedLabel="Output Saved"
                disabled={busy || !open || !choice || !good || (name === "polishing" && !polish) || (name === "shaping" && firstPiece === null)}
                className="h-11 w-full sm:w-auto sm:min-w-48"
                onClick={() =>
                  void send("complete", `/stages/${stage.id}/complete`, {
                    ...choice,
                    quantity: good,
                    polish_type: name === "polishing" ? polish : null,
                    first_piece_ok: name === "shaping" ? firstPiece : null,
                    sheets:
                      name === "cutting"
                        ? sheets
                            .map((row) => {
                              const draft = sheetDraft[row.input_id || ""] ?? { used: "", remnant: "", size: "" }
                              return {
                                input_id: row.input_id,
                                sheets_used: draft.used || "0",
                                remnant_quantity: draft.remnant || "0",
                                remnant_size: draft.size.trim() || null,
                              }
                            })
                            .filter((line) => Number(line.sheets_used) > 0 || Number(line.remnant_quantity) > 0)
                        : [],
                  })
                }
              >
                Complete Output
              </ConfirmButton>
              </TabWrite>
            </div>
          </div>

          {/* Progressive Disclosure (Hick's Law): Scrap & Problem Logging */}
          <div className="rounded-xl border border-[var(--line)] bg-[var(--surface-2)]/40">
            <button
              type="button"
              className="flex min-h-11 w-full items-center justify-between gap-3 px-4 py-2.5 text-left"
              aria-expanded={exceptionsShown}
              onClick={() => setExceptionsOpen((curr) => !curr)}
            >
              <span className="flex items-center gap-2 text-xs font-medium text-[var(--ink)]">
                Log Scrap & Report Problem
                {Number(stage.scrap_quantity || 0) > 0 ? (
                  <span className="tone tone-amber rounded px-1.5 py-0.5 text-[10px]">
                    {stage.scrap_quantity} scrap
                  </span>
                ) : null}
                {stage.problem_reason ? (
                  <span className="tone tone-rose rounded px-1.5 py-0.5 text-[10px]">Issue open</span>
                ) : null}
              </span>
              <BlurIconSwap swapKey={exceptionsShown ? "open" : "closed"}>
                <ChevronDown className={cn("size-4 text-[var(--ink-soft)] transition-transform duration-150", exceptionsShown && "rotate-180")} />
              </BlurIconSwap>
            </button>
            <AccordionReveal open={exceptionsShown}>
              <div className="grid gap-4 border-t border-[var(--line)] p-4 sm:grid-cols-2">
                <div className="space-y-3">
                  <p className="text-[11px] font-medium uppercase tracking-[0.4px] text-[var(--ink-soft)]">Log Scrap</p>
                  <Input type="number" min="0" step="any" className="h-10" placeholder="Scrap quantity" value={scrapQty} onChange={(event) => setScrapQty(event.target.value)} />
                  <select className={selectClass} value={scrapReason} onChange={(event) => setScrapReason(event.target.value)}>
                    {SCRAP_REASONS.map((reason) => (
                      <option key={reason} value={reason}>{reason}</option>
                    ))}
                  </select>
                  <TabWrite tab={tab}>
                  <ConfirmButton
                    type="button"
                    variant="outline"
                    confirmed={confirmPulse.confirmed && lastPulse === "scrap"}
                    confirmedLabel="Scrap Logged"
                    disabled={busy || !open || !choice || !scrapQty}
                    className="h-10 w-full"
                    onClick={() => void send("scrap", `/stages/${stage.id}/scrap`, { ...choice, quantity: scrapQty, reason: scrapReason })}
                  >
                    Record Scrap
                  </ConfirmButton>
                  </TabWrite>
                </div>

                <div className="space-y-3">
                  <p className="text-[11px] font-medium uppercase tracking-[0.4px] text-[var(--ink-soft)]">Report Problem</p>
                  <select className={selectClass} value={problem} onChange={(event) => setProblem(event.target.value)}>
                    {PROBLEM_REASONS.map((reason) => (
                      <option key={reason} value={reason}>{reason}</option>
                    ))}
                  </select>
                  {problem === "machine down" && (machinesLoading || roster.length > 0) ? (
                    <select className={selectClass} disabled={machinesLoading} value={machineId} onChange={(event) => setMachineId(event.target.value)}>
                      <option value="">{machinesLoading ? "Loading machines…" : "Choose a machine"}</option>
                      {roster.map((machine) => (
                        <option key={machine.id} value={machine.id}>
                          {machine.name}{machine.status === "down" ? " (down)" : ""}
                        </option>
                      ))}
                    </select>
                  ) : null}
                  <Input className="h-10" placeholder="Optional note" value={problemNote} onChange={(event) => setProblemNote(event.target.value)} />
                  <TabWrite tab={tab}>
                  <ConfirmButton
                    type="button"
                    variant="outline"
                    confirmed={confirmPulse.confirmed && lastPulse === "problem"}
                    confirmedLabel="Problem Logged"
                    disabled={busy || !open || (problem === "machine down" && roster.length > 0 && !machineId)}
                    className="h-10 w-full"
                    onClick={() =>
                      void send("problem", `/stages/${stage.id}/problem`, {
                        reason: problem,
                        note: problemNote || null,
                        machine_id: problem === "machine down" && machineId ? machineId : null,
                      })
                    }
                  >
                    Log Problem
                  </ConfirmButton>
                  </TabWrite>
                </div>
              </div>
            </AccordionReveal>
          </div>

          {/* Step 4: Outsourcing / Send Out */}
          {stage.allows_send_out ? (
            <div className="rounded-xl border border-amber-500/30 bg-amber-500/8">
              <button
                type="button"
                className="flex min-h-11 w-full items-center justify-between gap-3 px-4 py-2.5 text-left"
                aria-expanded={vendorOpen}
                onClick={() => setVendorOpen((curr) => !curr)}
              >
                <span className="flex flex-wrap items-center gap-2 text-xs font-medium text-[var(--ink)]">
                  Outside Vendor Processing
                  {openSends.length > 0 ? (
                    <span className="tone tone-amber rounded px-1.5 py-0.5 text-[10px]">
                      {openSends.length} out
                    </span>
                  ) : null}
                  {stage.standard_scrap_percent != null && stage.standard_scrap_percent !== "" ? (
                    <span className="text-[11px] text-[var(--ink-soft)]">Usual scrap ~{stage.standard_scrap_percent}%</span>
                  ) : null}
                </span>
                <BlurIconSwap swapKey={vendorOpen ? "open" : "closed"}>
                  <ChevronDown className={cn("size-4 text-[var(--ink-soft)] transition-transform duration-150", vendorOpen && "rotate-180")} />
                </BlurIconSwap>
              </button>
              <AccordionReveal open={vendorOpen}>
                <div className="grid gap-4 border-t border-amber-500/20 p-4">
                  <div className="grid gap-2.5 sm:grid-cols-5">
                    <select className={selectClass} disabled={vendorsLoading} value={vendorId} onChange={(event) => setVendorId(event.target.value)}>
                      <option value="">{vendorsLoading ? "Loading vendors…" : "Vendor"}</option>
                      {vendors.map((vendor) => (
                        <option key={vendor.id} value={vendor.id}>{vendor.name}</option>
                      ))}
                    </select>
                    <Input type="number" min="0" step="any" className="h-10" placeholder="Pieces leaving" value={sendQty} onChange={(event) => setSendQty(event.target.value)} />
                    <Input type="number" min="0" step="any" className="h-10" placeholder="Kilograms leaving" value={sendKg} onChange={(event) => setSendKg(event.target.value)} />
                    <Input type="date" className="h-10" value={sentOn} onChange={(event) => setSentOn(event.target.value)} />
                    <TabWrite tab={tab}>
                    <ConfirmButton
                      type="button"
                      variant="outline"
                      confirmed={confirmPulse.confirmed && lastPulse === "send"}
                      confirmedLabel="Sent Out"
                      disabled={busy || !open || !vendorId || !(Number(sendQty) > 0) || !(Number(sendKg) > 0)}
                      className="h-10"
                      onClick={() =>
                        void send("send", `/stages/${stage.id}/send`, {
                          supplier_id: vendorId,
                          quantity: sendQty,
                          weight_kg: sendKg,
                          sent_on: sentOn || null,
                        })
                      }
                    >
                      Send out
                    </ConfirmButton>
                    </TabWrite>
                  </div>
                  {(stage.sends ?? []).length > 0 ? (
                    <ul className="space-y-1 text-[11px] text-[var(--ink-soft)]">
                      {(stage.sends ?? []).map((row) => {
                        const sent = row.weight_kg == null ? null : Number(row.weight_kg)
                        const back = Number(row.returned_weight_kg || 0)
                        const gap = sent == null ? null : sent - back
                        return (
                          <li key={row.id}>
                            {row.supplier_name}: {row.quantity} pieces, {sent == null ? "—" : sent} kg sent, {back} kg back
                            {gap != null ? ` · ${gap} kg difference` : ""}
                          </li>
                        )
                      })}
                    </ul>
                  ) : null}
                  <div className="grid gap-2.5 sm:grid-cols-5">
                    <select className={selectClass} value={sendId} onChange={(event) => setSendId(event.target.value)}>
                      <option value="">{openSends.length ? "Which send returned?" : "Nothing outside"}</option>
                      {openSends.map((row) => (
                        <option key={row.id} value={row.id}>
                          {row.still_out} at {row.supplier_name} · {row.sent_on}
                        </option>
                      ))}
                    </select>
                    <Input type="number" min="0" step="any" className="h-10" placeholder="Good pieces" value={backGood} onChange={(event) => setBackGood(event.target.value)} />
                    <Input type="number" min="0" step="any" className="h-10" placeholder="Rejected pieces" value={backRejected} onChange={(event) => setBackRejected(event.target.value)} />
                    <Input type="number" min="0" step="any" className="h-10" placeholder="Kilograms back" value={backKg} onChange={(event) => setBackKg(event.target.value)} />
                    <TabWrite tab={tab}>
                    <ConfirmButton
                      type="button"
                      variant="outline"
                      confirmed={confirmPulse.confirmed && lastPulse === "return"}
                      confirmedLabel="Received"
                      disabled={busy || !open || !sendId || !(Number(backGood) > 0 || Number(backRejected) > 0) || backKg.trim() === ""}
                      className="h-10"
                      onClick={() =>
                        void send("return", `/stages/${stage.id}/return`, {
                          send_id: sendId,
                          good_quantity: backGood || "0",
                          rejected_quantity: backRejected || "0",
                          returned_weight_kg: backKg || "0",
                        })
                      }
                    >
                      Came back
                    </ConfirmButton>
                    </TabWrite>
                  </div>
                </div>
              </AccordionReveal>
            </div>
          ) : null}
        </div>
      </AccordionReveal>
    </div>
  )
}
