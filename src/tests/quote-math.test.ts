import { describe, expect, it } from "vitest"
import {
  applyMarginTier,
  calculateQuote,
  calculateWalletAmounts,
  round2,
} from "../utils/math.js"

describe("Quote Math & Accounting", () => {
  it("computes margin tiers correctly", () => {
    expect(applyMarginTier(3500)).toBe(150)
    expect(applyMarginTier(1200)).toBe(70)
    expect(applyMarginTier(500)).toBe(50)
    expect(applyMarginTier(250)).toBe(35)
    expect(applyMarginTier(180)).toBe(20)
    expect(applyMarginTier(80)).toBe(15)
    expect(applyMarginTier(40)).toBe(7)
    expect(applyMarginTier(15)).toBe(3)
    expect(applyMarginTier(5)).toBe(1)
  })

  it("calculates standard quote with 18% GST and 0% discount", () => {
    const quote = calculateQuote({
      items: [
        { itemId: "1", quantity: 2, unitPrice: 315, basePrice: 280, margin: 35 },
      ],
      discountPct: 0,
      gstPct: 18,
      shipmentCost: 50,
    })

    expect(quote.subtotal).toBe(630)
    expect(quote.discountAmount).toBe(0)
    expect(quote.taxable).toBe(630)
    expect(quote.gstAmount).toBe(round2((630 * 18) / 100)) // 113.4
    expect(quote.total).toBe(round2(630 + 113.4 + 50)) // 793.4
    expect(quote.baseCost).toBe(560)
  })

  it("caps discount at 10%", () => {
    const quote = calculateQuote({
      items: [
        { itemId: "1", quantity: 1, unitPrice: 1000, basePrice: 900, margin: 100 },
      ],
      discountPct: 25, // Should be capped at 10
      gstPct: 18,
      shipmentCost: 0,
    })

    expect(quote.discountPct).toBe(10)
    expect(quote.discountAmount).toBe(100)
    expect(quote.taxable).toBe(900)
    expect(quote.gstAmount).toBe(round2((900 * 18) / 100)) // 162
    expect(quote.total).toBe(1062)
  })

  it("satisfies money conservation invariant: total - baseCost = profit + gst", () => {
    const quote = calculateQuote({
      items: [
        { itemId: "1", quantity: 3, unitPrice: 450, basePrice: 400, margin: 50 },
        { custom: true, name: "Custom Sensor Cable", quantity: 2, unitPrice: 60 },
      ],
      discountPct: 5,
      gstPct: 18,
      shipmentCost: 80,
    })

    const wallet = calculateWalletAmounts(quote)

    // Invariant: total - baseCost = customerProfit + customerGst
    const totalMinusBaseCost = round2(quote.total - quote.baseCost)
    const profitPlusGst = round2(wallet.customerProfit + wallet.customerGst)

    expect(totalMinusBaseCost).toBe(profitPlusGst)
  })
})
