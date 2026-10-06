import { Hono } from "hono"
import { getDatabase } from "../../db/index.js"

export const ordersAdminRoutes = new Hono()

// GET /api/admin/gorobo/orders?status=&search=
ordersAdminRoutes.get("/", async (c) => {
  try {
    const db = getDatabase()
    const status = c.req.query("status")
    const search = c.req.query("search")

    const orders = await db.getOrders({ status, search })
    return c.json({
      success: true,
      count: orders.length,
      orders,
    })
  } catch (err: any) {
    return c.json({ success: false, error: err.message }, 500)
  }
})

// GET /api/admin/gorobo/orders/:id
ordersAdminRoutes.get("/:id", async (c) => {
  try {
    const id = c.req.param("id")
    const db = getDatabase()
    const result = await db.getOrderById(id)

    if (!result) {
      return c.json({ success: false, error: "Order not found" }, 404)
    }

    return c.json({
      success: true,
      order: result.order,
      walletEntries: result.walletEntries,
    })
  } catch (err: any) {
    return c.json({ success: false, error: err.message }, 500)
  }
})

// PUT /api/admin/gorobo/orders/:id (Bill Processor: edit quote & lines)
ordersAdminRoutes.put("/:id", async (c) => {
  try {
    const id = c.req.param("id")
    const body = await c.req.json().catch(() => null)
    if (!body) return c.json({ success: false, error: "Invalid JSON" }, 400)

    const { items, discountPct, gstPct, shipmentCost, notes } = body

    if (!Array.isArray(items) || items.length === 0) {
      return c.json({ success: false, error: "Items array is required and cannot be empty" }, 400)
    }

    if (discountPct !== undefined && (Number(discountPct) < 0 || Number(discountPct) > 10)) {
      return c.json(
        { success: false, error: "Discount percentage cannot exceed 10% (allowed range 0-10%)" },
        400
      )
    }

    const db = getDatabase()
    const updated = await db.updateOrderQuote(id, {
      items,
      discountPct: discountPct !== undefined ? Number(discountPct) : undefined,
      gstPct: gstPct !== undefined ? Number(gstPct) : undefined,
      shipmentCost: shipmentCost !== undefined ? Number(shipmentCost) : undefined,
      notes,
    })

    if (!updated) {
      return c.json({ success: false, error: "Order not found" }, 404)
    }

    return c.json({ success: true, order: updated })
  } catch (err: any) {
    const status = err.message?.includes("Cannot modify a completed") ? 409 : 500
    return c.json({ success: false, error: err.message }, status)
  }
})

// POST /api/admin/gorobo/orders/:id/confirm
ordersAdminRoutes.post("/:id/confirm", async (c) => {
  try {
    const id = c.req.param("id")
    const db = getDatabase()
    const confirmed = await db.confirmOrder(id)

    if (!confirmed) {
      return c.json({ success: false, error: "Order not found" }, 404)
    }

    return c.json({
      success: true,
      message: "Order confirmed successfully",
      order: confirmed,
    })
  } catch (err: any) {
    const status = err.message?.includes("cannot be confirmed from status") ? 409 : 500
    return c.json({ success: false, error: err.message }, status)
  }
})

// POST /api/admin/gorobo/orders/:id/complete
ordersAdminRoutes.post("/:id/complete", async (c) => {
  try {
    const id = c.req.param("id")
    const db = getDatabase()
    const result = await db.completeOrder(id)

    if (!result) {
      return c.json({ success: false, error: "Order not found" }, 404)
    }

    return c.json({
      success: true,
      message: "Order completed successfully and wallet ledger entries created",
      order: result.order,
      walletEntries: result.walletEntries,
    })
  } catch (err: any) {
    const status = err.message?.includes("cannot be completed from status") ? 409 : 500
    return c.json({ success: false, error: err.message }, status)
  }
})
