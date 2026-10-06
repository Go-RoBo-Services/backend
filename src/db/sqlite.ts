import { DatabaseSync } from "node:sqlite"
import { randomUUID } from "node:crypto"
import fs from "node:fs"
import path from "node:path"
import { SQLITE_SCHEMA } from "./schema.js"
import type {
  CreateOrderInput,
  Item,
  Order,
  OrderLineItem,
  QuoteUpdateInput,
  WalletEntry,
  WalletSummary,
} from "./types.js"
import {
  applyMarginTier,
  calculateQuote,
  calculateWalletAmounts,
  round2,
} from "../utils/math.js"

export class SqliteAdapter {
  private db: DatabaseSync

  constructor(filePath: string = "./data/gorobo.sqlite") {
    if (filePath !== ":memory:") {
      const dir = path.dirname(filePath)
      if (!fs.existsSync(dir)) {
        fs.mkdirSync(dir, { recursive: true })
      }
    }
    this.db = new DatabaseSync(filePath)
  }

  async init(): Promise<void> {
    this.db.exec(SQLITE_SCHEMA)
  }

  async getItems(options?: {
    category?: string
    search?: string
    inStock?: boolean
  }): Promise<Item[]> {
    let sql = `SELECT * FROM gorobo_items WHERE 1=1`
    const params: (string | number)[] = []

    if (options?.category) {
      sql += ` AND category = ?`
      params.push(options.category)
    }

    if (options?.inStock !== undefined) {
      sql += ` AND in_stock = ?`
      params.push(options.inStock ? 1 : 0)
    }

    if (options?.search) {
      sql += ` AND (name LIKE ? OR description LIKE ?)`
      const term = `%${options.search}%`
      params.push(term, term)
    }

    sql += ` ORDER BY name ASC`
    const stmt = this.db.prepare(sql)
    const rows = stmt.all(...params) as any[]

    return rows.map(this.mapItemRow)
  }

  async getItemById(id: string): Promise<Item | null> {
    const stmt = this.db.prepare(`SELECT * FROM gorobo_items WHERE id = ?`)
    const row = stmt.get(id) as any
    return row ? this.mapItemRow(row) : null
  }

  async upsertItem(item: {
    id: string
    name: string
    description?: string
    basePrice?: number
    margin?: number
    price?: number
    category: string
    inStock?: boolean
    image?: string
  }): Promise<Item> {
    const basePrice = item.basePrice !== undefined ? round2(item.basePrice) : 0
    const margin =
      item.margin !== undefined
        ? round2(item.margin)
        : round2(applyMarginTier(basePrice))
    const price =
      item.price !== undefined ? round2(item.price) : round2(basePrice + margin)
    const inStock = item.inStock !== false ? 1 : 0
    const description = item.description || ""
    const image = item.image || "/images/products/_placeholder.svg"

    const stmt = this.db.prepare(`
      INSERT INTO gorobo_items (id, name, description, base_price, margin, price, category, in_stock, image, updated_at)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, datetime('now'))
      ON CONFLICT(id) DO UPDATE SET
        name = excluded.name,
        description = excluded.description,
        base_price = excluded.base_price,
        margin = excluded.margin,
        price = excluded.price,
        category = excluded.category,
        in_stock = excluded.in_stock,
        image = excluded.image,
        updated_at = datetime('now')
    `)

    stmt.run(
      item.id,
      item.name,
      description,
      basePrice,
      margin,
      price,
      item.category,
      inStock,
      image
    )

    const saved = await this.getItemById(item.id)
    return saved!
  }

  async updateItem(id: string, updates: Partial<Item>): Promise<Item | null> {
    const existing = await this.getItemById(id)
    if (!existing) return null

    const basePrice =
      updates.basePrice !== undefined ? round2(updates.basePrice) : existing.basePrice
    const margin =
      updates.margin !== undefined ? round2(updates.margin) : existing.margin
    const price = round2(basePrice + margin)
    const name = updates.name ?? existing.name
    const description = updates.description ?? existing.description
    const category = updates.category ?? existing.category
    const inStock = updates.inStock !== undefined ? (updates.inStock ? 1 : 0) : existing.inStock ? 1 : 0
    const image = updates.image ?? existing.image

    const stmt = this.db.prepare(`
      UPDATE gorobo_items
      SET name = ?, description = ?, base_price = ?, margin = ?, price = ?, category = ?, in_stock = ?, image = ?, updated_at = datetime('now')
      WHERE id = ?
    `)

    stmt.run(name, description, basePrice, margin, price, category, inStock, image, id)
    return this.getItemById(id)
  }

  async deleteItem(id: string): Promise<boolean> {
    const stmt = this.db.prepare(`DELETE FROM gorobo_items WHERE id = ?`)
    const res = stmt.run(id)
    return Number(res.changes) > 0
  }

  async countItems(): Promise<number> {
    const stmt = this.db.prepare(`SELECT COUNT(*) as count FROM gorobo_items`)
    const res = stmt.get() as any
    return Number(res?.count || 0)
  }

  async getLastCatalogUpdate(): Promise<string> {
    const stmt = this.db.prepare(`SELECT MAX(updated_at) as last_update FROM gorobo_items`)
    const res = stmt.get() as any
    return res?.last_update || new Date().toISOString()
  }

  async createOrder(input: CreateOrderInput): Promise<Order> {
    const orderId = randomUUID()
    const enrichedLines: OrderLineItem[] = []

    for (const inputLine of input.items) {
      const item = await this.getItemById(inputLine.itemId)
      if (item) {
        enrichedLines.push({
          itemId: item.id,
          name: item.name,
          quantity: inputLine.quantity,
          unitPrice: item.price,
          basePrice: item.basePrice,
          margin: item.margin,
        })
      } else {
        enrichedLines.push({
          itemId: inputLine.itemId,
          name: `Item #${inputLine.itemId}`,
          quantity: inputLine.quantity,
          unitPrice: 0,
          basePrice: 0,
          margin: 0,
        })
      }
    }

    const quote = calculateQuote({
      items: enrichedLines,
      discountPct: 0,
      gstPct: 18,
      shipmentCost: 0,
    })

    const deliveryMode = input.deliveryMode || "normal"
    const stmt = this.db.prepare(`
      INSERT INTO gorobo_orders (
        id, user_name, phone_number, items, delivery_mode, maps_url,
        status, subtotal, discount_pct, discount_amount, gst_pct,
        gst_amount, shipment_cost, total, notes, created_at, updated_at
      ) VALUES (?, ?, ?, ?, ?, ?, 'pending', ?, 0, 0, 18, ?, 0, ?, '', datetime('now'), datetime('now'))
    `)

    stmt.run(
      orderId,
      input.name.trim(),
      input.phone.trim(),
      JSON.stringify(enrichedLines),
      deliveryMode,
      input.mapsUrl?.trim() || null,
      quote.subtotal,
      quote.gstAmount,
      quote.total
    )

    const saved = await this.getOrderById(orderId)
    return saved!.order
  }

  async getOrders(options?: {
    status?: string
    search?: string
  }): Promise<Order[]> {
    let sql = `SELECT * FROM gorobo_orders WHERE 1=1`
    const params: (string | number)[] = []

    if (options?.status) {
      sql += ` AND status = ?`
      params.push(options.status)
    }

    if (options?.search) {
      sql += ` AND (user_name LIKE ? OR phone_number LIKE ?)`
      const term = `%${options.search}%`
      params.push(term, term)
    }

    sql += ` ORDER BY created_at DESC`
    const stmt = this.db.prepare(sql)
    const rows = stmt.all(...params) as any[]

    return rows.map(this.mapOrderRow)
  }

  async getOrderById(id: string): Promise<{ order: Order; walletEntries: WalletEntry[] } | null> {
    const orderStmt = this.db.prepare(`SELECT * FROM gorobo_orders WHERE id = ?`)
    const row = orderStmt.get(id) as any
    if (!row) return null

    const order = this.mapOrderRow(row)

    const walletStmt = this.db.prepare(
      `SELECT * FROM gorobo_wallet_entries WHERE order_id = ? ORDER BY created_at ASC`
    )
    const walletRows = walletStmt.all(id) as any[]
    const walletEntries = walletRows.map(this.mapWalletRow)

    return { order, walletEntries }
  }

  async updateOrderQuote(id: string, quoteInput: QuoteUpdateInput): Promise<Order | null> {
    const existing = await this.getOrderById(id)
    if (!existing) return null
    if (existing.order.status === "completed") {
      throw new Error("Cannot modify a completed order quote")
    }

    const quote = calculateQuote({
      items: quoteInput.items,
      discountPct: quoteInput.discountPct ?? existing.order.discountPct,
      gstPct: quoteInput.gstPct ?? existing.order.gstPct,
      shipmentCost: quoteInput.shipmentCost ?? existing.order.shipmentCost,
    })

    const notes = quoteInput.notes !== undefined ? quoteInput.notes : existing.order.notes

    const stmt = this.db.prepare(`
      UPDATE gorobo_orders
      SET items = ?, subtotal = ?, discount_pct = ?, discount_amount = ?,
          gst_pct = ?, gst_amount = ?, shipment_cost = ?, total = ?, notes = ?, updated_at = datetime('now')
      WHERE id = ?
    `)

    stmt.run(
      JSON.stringify(quoteInput.items),
      quote.subtotal,
      quote.discountPct,
      quote.discountAmount,
      quote.gstPct,
      quote.gstAmount,
      quote.shipmentCost,
      quote.total,
      notes,
      id
    )

    const updated = await this.getOrderById(id)
    return updated!.order
  }

  async confirmOrder(id: string): Promise<Order | null> {
    const existing = await this.getOrderById(id)
    if (!existing) return null
    if (existing.order.status !== "pending") {
      throw new Error(`Order cannot be confirmed from status '${existing.order.status}'`)
    }

    const stmt = this.db.prepare(`
      UPDATE gorobo_orders SET status = 'confirmed', updated_at = datetime('now') WHERE id = ?
    `)
    stmt.run(id)

    const updated = await this.getOrderById(id)
    return updated!.order
  }

  async completeOrder(id: string): Promise<{ order: Order; walletEntries: WalletEntry[] } | null> {
    const existing = await this.getOrderById(id)
    if (!existing) return null
    if (existing.order.status !== "confirmed") {
      throw new Error(`Order cannot be completed from status '${existing.order.status}'. Confirm it first.`)
    }

    const quote = calculateQuote({
      items: existing.order.items,
      discountPct: existing.order.discountPct,
      gstPct: existing.order.gstPct,
      shipmentCost: existing.order.shipmentCost,
    })
    const amounts = calculateWalletAmounts(quote)

    this.db.exec("BEGIN TRANSACTION")
    try {
      this.db
        .prepare(`UPDATE gorobo_orders SET status = 'completed', updated_at = datetime('now') WHERE id = ?`)
        .run(id)

      const insertWallet = this.db.prepare(`
        INSERT INTO gorobo_wallet_entries (id, order_id, party, kind, amount, status, created_at)
        VALUES (?, ?, ?, ?, ?, 'pending', datetime('now'))
      `)

      insertWallet.run(randomUUID(), id, "customer", "profit", amounts.customerProfit)
      insertWallet.run(randomUUID(), id, "customer", "gst", amounts.customerGst)
      insertWallet.run(randomUUID(), id, "vendor", "cost", amounts.vendorCost)

      this.db.exec("COMMIT")
    } catch (err) {
      this.db.exec("ROLLBACK")
      throw err
    }

    return this.getOrderById(id)
  }

  async getWalletSummary(): Promise<WalletSummary> {
    const summaryStmt = this.db.prepare(`
      SELECT party, kind, status, SUM(amount) as total
      FROM gorobo_wallet_entries
      GROUP BY party, kind, status
    `)
    const rows = summaryStmt.all() as any[]

    let profitTotal = 0
    let profitSettled = 0
    let gstTotal = 0
    let gstSettled = 0
    let vendorPayable = 0
    let vendorPaid = 0

    for (const row of rows) {
      const amount = Number(row.total) || 0
      if (row.kind === "profit") {
        profitTotal += amount
        if (row.status === "settled") profitSettled += amount
      } else if (row.kind === "gst") {
        gstTotal += amount
        if (row.status === "settled") gstSettled += amount
      } else if (row.kind === "cost") {
        vendorPayable += amount
        if (row.status === "settled") vendorPaid += amount
      }
    }

    const customerReceivable = round2(profitTotal + gstTotal)
    const customerReceived = round2(profitSettled + gstSettled)

    const txStmt = this.db.prepare(`
      SELECT o.id as order_id, o.user_name, o.phone_number, o.created_at,
             w.party, w.kind, w.amount, w.status
      FROM gorobo_wallet_entries w
      JOIN gorobo_orders o ON w.order_id = o.id
      ORDER BY w.created_at DESC
    `)
    const txRows = txStmt.all() as any[]

    const txMap = new Map<string, any>()
    for (const r of txRows) {
      if (!txMap.has(r.order_id)) {
        txMap.set(r.order_id, {
          orderId: r.order_id,
          userName: r.user_name,
          phoneNumber: r.phone_number,
          createdAt: r.created_at,
          customer: {
            profit: { amount: 0, status: "pending" },
            gst: { amount: 0, status: "pending" },
          },
          vendor: {
            cost: { amount: 0, status: "pending" },
          },
        })
      }
      const item = txMap.get(r.order_id)
      if (r.party === "customer" && r.kind === "profit") {
        item.customer.profit = { amount: Number(r.amount), status: r.status }
      } else if (r.party === "customer" && r.kind === "gst") {
        item.customer.gst = { amount: Number(r.amount), status: r.status }
      } else if (r.party === "vendor" && r.kind === "cost") {
        item.vendor.cost = { amount: Number(r.amount), status: r.status }
      }
    }

    return {
      profitTotal: round2(profitTotal),
      profitSettled: round2(profitSettled),
      gstTotal: round2(gstTotal),
      gstSettled: round2(gstSettled),
      vendorPayable: round2(vendorPayable),
      vendorPaid: round2(vendorPaid),
      customerReceivable,
      customerReceived,
      transactions: Array.from(txMap.values()),
    }
  }

  async settleWallet(orderId: string, party: "customer" | "vendor"): Promise<{ count: number }> {
    const stmt = this.db.prepare(`
      UPDATE gorobo_wallet_entries
      SET status = 'settled', settled_at = datetime('now')
      WHERE order_id = ? AND party = ? AND status != 'settled'
    `)
    const res = stmt.run(orderId, party)
    return { count: Number(res.changes) }
  }

  private mapItemRow(row: any): Item {
    return {
      id: String(row.id),
      name: String(row.name),
      description: String(row.description || ""),
      price: Number(row.price),
      basePrice: Number(row.base_price || 0),
      margin: Number(row.margin || 0),
      category: String(row.category),
      inStock: Boolean(row.in_stock),
      image: String(row.image || ""),
      createdAt: row.created_at,
      updatedAt: row.updated_at,
    }
  }

  private mapOrderRow(row: any): Order {
    let items: OrderLineItem[] = []
    try {
      items = JSON.parse(row.items)
    } catch {
      items = []
    }

    return {
      id: String(row.id),
      userName: String(row.user_name),
      phoneNumber: String(row.phone_number),
      items,
      deliveryMode: row.delivery_mode,
      mapsUrl: row.maps_url || undefined,
      status: row.status,
      subtotal: Number(row.subtotal),
      discountPct: Number(row.discount_pct),
      discountAmount: Number(row.discount_amount),
      gstPct: Number(row.gst_pct),
      gstAmount: Number(row.gst_amount),
      shipmentCost: Number(row.shipment_cost),
      total: Number(row.total),
      notes: String(row.notes || ""),
      createdAt: row.created_at,
    }
  }

  private mapWalletRow(row: any): WalletEntry {
    return {
      id: String(row.id),
      orderId: String(row.order_id),
      party: row.party,
      kind: row.kind,
      amount: Number(row.amount),
      status: row.status,
      settledAt: row.settled_at,
      createdAt: row.created_at,
    }
  }
}
