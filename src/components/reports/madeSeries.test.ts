import assert from "node:assert/strict"
import test from "node:test"

import { periodBounds, sumMade } from "./madeSeries.ts"

test("this week starts on Monday", () => {
  assert.deepEqual(periodBounds("week", "2026-12-18"), { from: "2026-12-14", to: "2026-12-18" })
})

test("two departments on one day add", () => {
  const series = sumMade([
    { made: { points: [{ date: "2026-12-18", quantity: "2" }] } },
    { made: { points: [{ date: "2026-12-18", quantity: "3" }] } },
  ])
  assert.deepEqual(series.points, [{ date: "2026-12-18", value: 5 }])
})

test("a missing made series adds nothing", () => {
  const series = sumMade([
    { made: null },
    { made: { points: [{ date: "2026-12-17", quantity: "4" }] } },
  ])
  assert.deepEqual(series.points, [{ date: "2026-12-17", value: 4 }])
})

test("kilograms and pieces stay apart", () => {
  const series = sumMade([
    { made: { unit: "kg", points: [{ date: "2026-12-01", quantity: "10" }] } },
    { made: { unit: "piece", points: [{ date: "2026-12-01", quantity: "3" }] } },
  ])
  assert.deepEqual(series, { unit: "kg", points: [{ date: "2026-12-01", value: 10 }] })
})
