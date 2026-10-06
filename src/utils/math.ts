import type { OrderLineItem } from "../db/types.js"

export function round2(num: number): number {
  return Math.round((num + Number.EPSILON) * 100) / 100
}

export interface QuoteCalculation {
  subtotal: number
  discountPct: number
  discountAmount: number
  taxable: number
  gstPct: number
  gstAmount: number
  shipmentCost: number
  total: number
  baseCost: number
}

export function calculateQuote(params: {
  items: OrderLineItem[]
  discountPct?: number
  gstPct?: number
  shipmentCost?: number
}): QuoteCalculation {
  const discountPct = Math.min(10, Math.max(0, Number(params.discountPct) || 0))
  const gstPct = Math.max(0, params.gstPct !== undefined ? Number(params.gstPct) : 18)
  const shipmentCost = Math.max(0, Number(params.shipmentCost) || 0)

  let subtotal = 0
  let baseCost = 0

  for (const line of params.items) {
    const qty = Math.max(1, Math.floor(Number(line.quantity) || 1))
    const unitPrice = Math.max(0, Number(line.unitPrice) || 0)
    const basePrice = Math.max(0, Number(line.basePrice) || 0)

    subtotal += unitPrice * qty
    if (!line.custom) {
      baseCost += basePrice * qty
    }
  }

  subtotal = round2(subtotal)
  baseCost = round2(baseCost)

  const discountAmount = round2((subtotal * discountPct) / 100)
  const taxable = round2(subtotal - discountAmount)
  const gstAmount = round2((taxable * gstPct) / 100)
  const total = round2(taxable + gstAmount + shipmentCost)

  return {
    subtotal,
    discountPct,
    discountAmount,
    taxable,
    gstPct,
    gstAmount,
    shipmentCost,
    total,
    baseCost,
  }
}

export function calculateWalletAmounts(quote: QuoteCalculation): {
  customerProfit: number
  customerGst: number
  vendorCost: number
} {
  // profit = taxable - baseCost + shipment_cost
  const customerProfit = round2(quote.taxable - quote.baseCost + quote.shipmentCost)
  const customerGst = quote.gstAmount
  const vendorCost = quote.baseCost

  return {
    customerProfit,
    customerGst,
    vendorCost,
  }
}

export function applyMarginTier(basePrice: number): number {
  let margin = 0
  if (basePrice >= 3000) margin = 150
  else if (basePrice >= 999) margin = 70
  else if (basePrice >= 400) margin = 50
  else if (basePrice >= 230) margin = 35
  else if (basePrice >= 150) margin = 20
  else if (basePrice >= 70) margin = 15
  else if (basePrice >= 30) margin = 7
  else if (basePrice >= 10) margin = 3
  else margin = 1
  return margin
}
