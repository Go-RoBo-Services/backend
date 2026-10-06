import { Hono } from "hono"
import { getDatabase } from "../../db/index.js"

export const itemsPublicRoutes = new Hono()

// GET /api/gorobo/items?category=&search=&inStock=
itemsPublicRoutes.get("/", async (c) => {
  try {
    const db = getDatabase()
    const category = c.req.query("category")
    const search = c.req.query("search")
    const inStockParam = c.req.query("inStock")
    const inStock = inStockParam !== undefined ? inStockParam === "true" || inStockParam === "1" : undefined

    const items = await db.getItems({ category, search, inStock })

    return c.json({
      success: true,
      count: items.length,
      items,
    })
  } catch (err: any) {
    return c.json({ success: false, error: err.message || "Failed to fetch items" }, 500)
  }
})

// GET /api/gorobo/items/:id
itemsPublicRoutes.get("/:id", async (c) => {
  try {
    const db = getDatabase()
    const id = c.req.param("id")
    const item = await db.getItemById(id)

    if (!item) {
      return c.json({ success: false, error: "Item not found" }, 404)
    }

    return c.json({ success: true, item })
  } catch (err: any) {
    return c.json({ success: false, error: err.message || "Failed to fetch item" }, 500)
  }
})
