import assert from "node:assert/strict"
import test from "node:test"
import { attendanceRate, laborCostPerUnit, tenureDays } from "./personFigures.ts"

test("tenure counts from the first start through an open stay", () => {
  assert.equal(tenureDays("2026-12-01", "2026-12-11", null), 10)
})

test("attendance rate treats a half day as half", () => {
  assert.equal(attendanceRate(1, 1, 0), 75)
  assert.equal(attendanceRate(0, 0, 0), null)
})

test("labor cost per unit needs one unit and a quantity", () => {
  assert.equal(laborCostPerUnit(100, [{ unit: "piece", quantity: 4 }]), 25)
  assert.equal(laborCostPerUnit(100, [{ unit: "piece", quantity: 2 }, { unit: "kg", quantity: 1 }]), null)
  assert.equal(laborCostPerUnit(100, [{ unit: "piece", quantity: 0 }]), null)
})
