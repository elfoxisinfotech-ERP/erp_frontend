import { useEffect, useState } from "react"
import { useParams } from "react-router-dom"

import { PageLoading } from "@/components/PlantLoader"
import { Notice, PageTitle } from "@/components/plant-ui"
import { api, errorMessage } from "@/lib/api"
import { ItemRecordView, type ItemRecord } from "@/pages/ItemRecord"

export function ProductRecordPage() {
  const { productId = "" } = useParams()
  const [metrics, setMetrics] = useState<ItemRecord | null>(null)
  const [error, setError] = useState("")

  useEffect(() => {
    let stop = false
    api<ItemRecord>(`/api/products/${productId}/metrics`)
      .then((row) => {
        if (!stop) setMetrics(row)
      })
      .catch((caught) => {
        if (!stop) setError(errorMessage(caught))
      })
    return () => {
      stop = true
    }
  }, [productId])

  if (error) {
    return (
      <div className="space-y-6">
        <PageTitle title="Product record" hint="This product could not be loaded." />
        <Notice variant="error">{error}</Notice>
      </div>
    )
  }
  if (!metrics) return <PageLoading label="Loading the product record" />

  return (
    <div className="space-y-6">
      <PageTitle
        title={metrics.name}
        hint="Stock, cover, customers, and what the last 90 days suggest."
        crumbs={[{ label: "Products", to: "/products" }, { label: metrics.name }]}
      />
      <ItemRecordView record={metrics} />
    </div>
  )
}
