import { Pool } from "pg"
import { POSTGRES_SCHEMA } from "./schema.js"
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

export class PostgresAdapter {
  private pool: Pool

  constructor(connectionString: string) {
    this.pool = new Pool({
      connectionString,
      ssl:
        connectionString.includes("localhost") || connectionString.includes("127.0.0.1")
          ? false
          : { rejectUnauthorized: false },
    })
  }

  async init(): Promise<void> {
    await this.pool.query(POSTGRES_SCHEMA)
  }

  async getItems(options?: {
    category?: string
    search?: string
    inStock?: boolean
  }): Promise<Item[]> {
    let sql = `SELECT * FROM gorobo_items WHERE 1=1`
    const params: (string | number | boolean)[] = []
    let idx = 1

    if (options?.category) {
      sql += ` AND category = $${idx++}`
      params.push(options.category)
    }

    if (options?.inStock !== undefined) {
      sql += ` AND in_stock = $${idx++}`
      params.push(options.inStock)
    }

    if (options?.search) {
      sql += ` AND (name ILIKE $${idx} OR description ILIKE $${idx})`
      params.push(`%${options.search}%`)
      idx++
    }

    sql += ` ORDER BY name ASC`
    const res = await this.pool.query(sql, params)
    return res.rows.map(this.mapItemRow)
  }

  async getItemById(id: string): Promise<Item | null> {
    const res = await this.pool.query(`SELECT * FROM gorobo_items WHERE id = $1`, [id])
    return res.rows[0] ? this.mapItemRow(res.rows[0]) : null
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
    const inStock = item.inStock !== false
    const description = item.description || ""
    const image = item.image || "/images/products/_placeholder.svg"

    const query = `
      INSERT INTO gorobo_items (id, name, description, base_price, margin, price, category, in_stock, image, updated_at)
      VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, now())
      ON CONFLICT(id) DO UPDATE SET
        name = EXCLUDED.name,
        description = EXCLUDED.description,
        base_price = EXCLUDED.base_price,
        margin = EXCLUDED.margin,
        price = EXCLUDED.price,
        category = EXCLUDED.category,
        in_stock = EXCLUDED.in_stock,
        image = EXCLUDED.image,
        updated_at = now()
      RETURNING *
    `
    const res = await this.pool.query(query, [
      item.id,
      item.name,
      description,
      basePrice,
      margin,
      price,
      item.category,
      inStock,
      image,
    ])

    return this.mapItemRow(res.rows[0])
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
    const inStock = updates.inStock !== undefined ? updates.inStock : existing.inStock
    const image = updates.image ?? existing.image

    const query = `
      UPDATE gorobo_items
      SET name = $1, description = $2, base_price = $3, margin = $4, price = $5,
          category = $6, in_stock = $7, image = $8, updated_at = now()
      WHERE id = $9
      RETURNING *
    `
    const res = await this.pool.query(query, [
      name,
      description,
      basePrice,
      margin,
      price,
      category,
      inStock,
      image,
      id,
    ])
    return res.rows[0] ? this.mapItemRow(res.rows[0]) : null
  }

  async deleteItem(id: string): Promise<boolean> {
    const res = await this.pool.query(`DELETE FROM gorobo_items WHERE id = $1`, [id])
    return (res.rowCount ?? 0) > 0
  }

  async countItems(): Promise<number> {
    const res = await this.pool.query(`SELECT COUNT(*) as count FROM gorobo_items`)
    return Number(res.rows[0]?.count || 0)
  }

  async getLastCatalogUpdate(): Promise<string> {
    const res = await this.pool.query(`SELECT MAX(updated_at) as last_update FROM gorobo_items`)
    return res.rows[0]?.last_update ? new Date(res.rows[0].last_update).toISOString() : new Date().toISOString()
  }

  async createOrder(input: CreateOrderInput): Promise<Order> {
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
    const query = `
      INSERT INTO gorobo_orders (
        user_name, phone_number, items, delivery_mode, maps_url,
        status, subtotal, discount_pct, discount_amount, gst_pct,
        gst_amount, shipment_cost, total, notes, created_at, updated_at
      ) VALUES ($1, $2, $3, $4, $5, 'pending', $6, 0, 0, 18, $7, 0, $8, '', now(), now())
      RETURNING *
    `
    const res = await this.pool.query(query, [
      input.name.trim(),
      input.phone.trim(),
      JSON.stringify(enrichedLines),
      deliveryMode,
      input.mapsUrl?.trim() || null,
      quote.subtotal,
      quote.gstAmount,
      quote.total,
    ])

    return this.mapOrderRow(res.rows[0])
  }

  async getOrders(options?: {
    status?: string
    search?: string
  }): Promise<Order[]> {
    let sql = `SELECT * FROM gorobo_orders WHERE 1=1`
    const params: (string | number)[] = []
    let idx = 1

    if (options?.status) {
      sql += ` AND status = $${idx++}`
      params.push(options.status)
    }

    if (options?.search) {
      sql += ` AND (user_name ILIKE $${idx} OR phone_number ILIKE $${idx})`
      params.push(`%${options.search}%`)
      idx++
    }

    sql += ` ORDER BY created_at DESC`
    const res = await this.pool.query(sql, params)
    return res.rows.map(this.mapOrderRow)
  }

  async getOrderById(id: string): Promise<{ order: Order; walletEntries: WalletEntry[] } | null> {
    const orderRes = await this.pool.query(`SELECT * FROM gorobo_orders WHERE id = $1`, [id])
    if (!orderRes.rows[0]) return null

    const order = this.mapOrderRow(orderRes.rows[0])

    const walletRes = await this.pool.query(
      `SELECT * FROM gorobo_wallet_entries WHERE order_id = $1 ORDER BY created_at ASC`,
      [id]
    )
    const walletEntries = walletRes.rows.map(this.mapWalletRow)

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

    const query = `
      UPDATE gorobo_orders
      SET items = $1, subtotal = $2, discount_pct = $3, discount_amount = $4,
          gst_pct = $5, gst_amount = $6, shipment_cost = $7, total = $8, notes = $9, updated_at = now()
      WHERE id = $10
      RETURNING *
    `
    const res = await this.pool.query(query, [
      JSON.stringify(quoteInput.items),
      quote.subtotal,
      quote.discountPct,
      quote.discountAmount,
      quote.gstPct,
      quote.gstAmount,
      quote.shipmentCost,
      quote.total,
      notes,
      id,
    ])

    return res.rows[0] ? this.mapOrderRow(res.rows[0]) : null
  }

  async confirmOrder(id: string): Promise<Order | null> {
    const existing = await this.getOrderById(id)
    if (!existing) return null
    if (existing.order.status !== "pending") {
      throw new Error(`Order cannot be confirmed from status '${existing.order.status}'`)
    }

    const res = await this.pool.query(
      `UPDATE gorobo_orders SET status = 'confirmed', updated_at = now() WHERE id = $1 RETURNING *`,
      [id]
    )
    return res.rows[0] ? this.mapOrderRow(res.rows[0]) : null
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

    const client = await this.pool.connect()
    try {
      await client.query("BEGIN")

      await client.query(
        `UPDATE gorobo_orders SET status = 'completed', updated_at = now() WHERE id = $1`,
        [id]
      )

      await client.query(
        `INSERT INTO gorobo_wallet_entries (order_id, party, kind, amount, status, created_at)
         VALUES ($1, 'customer', 'profit', $2, 'pending', now()),
                ($1, 'customer', 'gst', $3, 'pending', now()),
                ($1, 'vendor', 'cost', $4, 'pending', now())`,
        [id, amounts.customerProfit, amounts.customerGst, amounts.vendorCost]
      )

      await client.query("COMMIT")
    } catch (err) {
      await client.query("ROLLBACK")
      throw err
    } finally {
      client.release()
    }

    return this.getOrderById(id)
  }

  async getWalletSummary(): Promise<WalletSummary> {
    const summaryRes = await this.pool.query(`
      SELECT party, kind, status, SUM(amount) as total
      FROM gorobo_wallet_entries
      GROUP BY party, kind, status
    `)

    let profitTotal = 0
    let profitSettled = 0
    let gstTotal = 0
    let gstSettled = 0
    let vendorPayable = 0
    let vendorPaid = 0

    for (const row of summaryRes.rows) {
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

    const txRes = await this.pool.query(`
      SELECT o.id as order_id, o.user_name, o.phone_number, o.created_at,
             w.party, w.kind, w.amount, w.status
      FROM gorobo_wallet_entries w
      JOIN gorobo_orders o ON w.order_id = o.id
      ORDER BY w.created_at DESC
    `)

    const txMap = new Map<string, any>()
    for (const r of txRes.rows) {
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
    const res = await this.pool.query(
      `UPDATE gorobo_wallet_entries
       SET status = 'settled', settled_at = now()
       WHERE order_id = $1 AND party = $2 AND status != 'settled'`,
      [orderId, party]
    )
    return { count: res.rowCount ?? 0 }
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
      createdAt: row.created_at ? new Date(row.created_at).toISOString() : undefined,
      updatedAt: row.updated_at ? new Date(row.updated_at).toISOString() : undefined,
    }
  }

  private mapOrderRow(row: any): Order {
    let items: OrderLineItem[] = []
    if (typeof row.items === "string") {
      try {
        items = JSON.parse(row.items)
      } catch {
        items = []
      }
    } else if (Array.isArray(row.items)) {
      items = row.items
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
      createdAt: row.created_at ? new Date(row.created_at).toISOString() : new Date().toISOString(),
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
      settledAt: row.settled_at ? new Date(row.settled_at).toISOString() : null,
      createdAt: row.created_at ? new Date(row.created_at).toISOString() : new Date().toISOString(),
    }
  }
}
