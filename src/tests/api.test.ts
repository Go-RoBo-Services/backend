import { randomUUID } from "node:crypto"
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest"
import type { createApp } from "../app.js"
import { SqliteAdapter } from "../db/sqlite.js"

let app: ReturnType<typeof createApp>
let sqlite: SqliteAdapter

describe("Go RoBo API Integration Tests", () => {
  const testAdminApiKey = randomUUID()

  beforeAll(async () => {
    vi.stubEnv("ADMIN_API_KEY", testAdminApiKey)
    // In-memory SQLite for superfast isolated tests
    sqlite = new SqliteAdapter(":memory:")
    await sqlite.init()

    // Seed test item
    await sqlite.upsertItem({
      id: "1",
      name: "60W soldering iron with temperature control",
      category: "Accesories & Cables",
      description: "Soldering iron for assembling electronics",
      basePrice: 280,
      margin: 35,
      price: 315,
      inStock: true,
      image: "/images/products/60w-soldering-iron.png",
    })

    const { setDatabaseInstance } = await import("../db/index.js")
    setDatabaseInstance(sqlite)

    const { createApp } = await import("../app.js")
    app = createApp()
  })

  afterAll(() => {
    vi.unstubAllEnvs()
  })

  it("GET /health returns healthy status", async () => {
    const res = await app.request("/health")
    expect(res.status).toBe(200)
    const json = await res.json()
    expect(json.status).toBe("ok")
    expect(json.service).toBe("gorobo-backend")
  })

  it("GET /api/gorobo/version returns version and count", async () => {
    const res = await app.request("/api/gorobo/version")
    expect(res.status).toBe(200)
    const json = await res.json()
    expect(json.success).toBe(true)
    expect(json.version).toBe("0.2.0")
    expect(json.count).toBe(1)
  })

  it("GET /api/gorobo/items returns items list", async () => {
    const res = await app.request("/api/gorobo/items")
    expect(res.status).toBe(200)
    const json = await res.json()
    expect(json.success).toBe(true)
    expect(json.items.length).toBe(1)
    expect(json.items[0].name).toContain("60W soldering iron")
  })

  it("POST /api/gorobo/orders creates an order inquiry from storefront", async () => {
    const res = await app.request("/api/gorobo/orders", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        name: "Priya Kumar",
        phone: "9876543210",
        deliveryMode: "buzz",
        mapsUrl: "https://maps.app.goo.gl/xyz",
        items: [{ itemId: "1", quantity: 2 }],
      }),
    })

    expect(res.status).toBe(201)
    const json = await res.json()
    expect(json.success).toBe(true)
    expect(json.order.user_name).toBe("Priya Kumar")
    expect(json.order.delivery_mode).toBe("buzz")
    expect(json.order.subtotal).toBe(630)
  })

  it("Rejects admin routes without API key", async () => {
    const res = await app.request("/api/admin/gorobo/items")
    expect(res.status).toBe(401)
    const json = await res.json()
    expect(json.success).toBe(false)
  })

  it("Accepts admin routes with valid API key", async () => {
    const res = await app.request("/api/admin/gorobo/items", {
      headers: {
        Authorization: `Bearer ${testAdminApiKey}`,
      },
    })
    expect(res.status).toBe(200)
    const json = await res.json()
    expect(json.success).toBe(true)
    expect(json.items.length).toBe(1)
  })

  it("Completes full order workflow: Create -> Edit Quote -> Confirm -> Complete -> Settle", async () => {
    const adminHeaders = {
      Authorization: `Bearer ${testAdminApiKey}`,
      "Content-Type": "application/json",
    }

    // 1. Create order
    const orderRes = await app.request("/api/gorobo/orders", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        name: "Dev Admin Order",
        phone: "9123456789",
        items: [{ itemId: "1", quantity: 3 }],
      }),
    })
    const { order } = await orderRes.json()
    const orderId = order.id

    // 2. Edit quote (add discount and shipment)
    const quoteRes = await app.request(`/api/admin/gorobo/orders/${orderId}`, {
      method: "PUT",
      headers: adminHeaders,
      body: JSON.stringify({
        items: [
          { itemId: "1", quantity: 3, unitPrice: 315, basePrice: 280, margin: 35 },
          { custom: true, name: "Extra Soldering Wire", quantity: 1, unitPrice: 50 },
        ],
        discountPct: 5,
        gstPct: 18,
        shipmentCost: 60,
      }),
    })
    expect(quoteRes.status).toBe(200)
    const quoteJson = await quoteRes.json()
    expect(quoteJson.order.discountPct).toBe(5)

    // 3. Confirm order
    const confirmRes = await app.request(`/api/admin/gorobo/orders/${orderId}/confirm`, {
      method: "POST",
      headers: adminHeaders,
    })
    expect(confirmRes.status).toBe(200)

    // 4. Complete order
    const completeRes = await app.request(`/api/admin/gorobo/orders/${orderId}/complete`, {
      method: "POST",
      headers: adminHeaders,
    })
    expect(completeRes.status).toBe(200)
    const completeJson = await completeRes.json()
    expect(completeJson.order.status).toBe("completed")
    expect(completeJson.walletEntries.length).toBe(3)

    // 5. Check wallet summary
    const walletRes = await app.request("/api/admin/gorobo/wallet", {
      headers: adminHeaders,
    })
    expect(walletRes.status).toBe(200)
    const walletJson = await walletRes.json()
    expect(walletJson.summary.profitTotal).toBeGreaterThan(0)
    expect(walletJson.summary.gstTotal).toBeGreaterThan(0)

    // 6. Settle customer payment
    const settleRes = await app.request(`/api/admin/gorobo/wallet/orders/${orderId}/settle`, {
      method: "POST",
      headers: adminHeaders,
      body: JSON.stringify({ party: "customer" }),
    })
    expect(settleRes.status).toBe(200)
    const settleJson = await settleRes.json()
    expect(settleJson.settledEntriesCount).toBe(2) // customer profit + gst
  })
})
