import { Hono } from "hono"
import { getDatabase } from "../../db/index.js"

export const ordersPublicRoutes = new Hono()

// POST /api/gorobo/orders
ordersPublicRoutes.post("/", async (c) => {
  try {
    const body = await c.req.json().catch(() => null)
    if (!body) {
      return c.json({ success: false, error: "Invalid JSON body" }, 400)
    }

    const { name, phone, items, deliveryMode, mapsUrl } = body

    if (!name || typeof name !== "string" || !name.trim()) {
      return c.json({ success: false, error: "Customer name is required" }, 400)
    }

    if (!phone || typeof phone !== "string") {
      return c.json({ success: false, error: "Phone number is required" }, 400)
    }

    const cleanPhone = phone.replace(/[\s\-()]/g, "").replace(/^\+?91(?=\d{10}$)/, "")
    if (!/^[6-9]\d{9}$/.test(cleanPhone)) {
      return c.json({ success: false, error: "Valid 10-digit Indian mobile number is required" }, 400)
    }

    if (!Array.isArray(items) || items.length === 0) {
      return c.json({ success: false, error: "Cart cannot be empty. Please include at least one item." }, 400)
    }

    const validItems: { itemId: string; quantity: number }[] = []
    for (const line of items) {
      if (!line || !line.itemId) continue
      const quantity = Math.max(1, Math.floor(Number(line.quantity) || 1))
      validItems.push({ itemId: String(line.itemId), quantity })
    }

    if (validItems.length === 0) {
      return c.json({ success: false, error: "Valid line items are required" }, 400)
    }

    const db = getDatabase()
    const order = await db.createOrder({
      name: name.trim(),
      phone: cleanPhone,
      items: validItems,
      deliveryMode: deliveryMode === "buzz" ? "buzz" : "normal",
      mapsUrl: typeof mapsUrl === "string" ? mapsUrl.trim() : undefined,
    })

    // Return format compatible with both the storefront and admin
    return c.json(
      {
        success: true,
        order: {
          id: order.id,
          user_name: order.userName,
          userName: order.userName,
          phone_number: order.phoneNumber,
          phoneNumber: order.phoneNumber,
          items: order.items,
          subtotal: order.subtotal,
          total: order.total,
          delivery_mode: order.deliveryMode,
          deliveryMode: order.deliveryMode,
          maps_url: order.mapsUrl,
          mapsUrl: order.mapsUrl,
          status: order.status,
          created_at: order.createdAt,
          createdAt: order.createdAt,
        },
      },
      201
    )
  } catch (err: any) {
    return c.json({ success: false, error: err.message || "Failed to place order" }, 500)
  }
})
