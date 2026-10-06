import { Hono } from "hono"
import { getDatabase } from "../../db/index.js"
import { slugify } from "../../utils/slug.js"

export const itemsAdminRoutes = new Hono()

// GET /api/admin/gorobo/items?search=&category=
itemsAdminRoutes.get("/", async (c) => {
  try {
    const db = getDatabase()
    const search = c.req.query("search")
    const category = c.req.query("category")

    const items = await db.getItems({ search, category })
    return c.json({
      success: true,
      count: items.length,
      items,
    })
  } catch (err: any) {
    return c.json({ success: false, error: err.message }, 500)
  }
})

// POST /api/admin/gorobo/items
itemsAdminRoutes.post("/", async (c) => {
  try {
    const body = await c.req.json().catch(() => null)
    if (!body) return c.json({ success: false, error: "Invalid JSON" }, 400)

    const { name, category, description, basePrice, margin, inStock, image, id } = body

    if (!name || typeof name !== "string" || !name.trim()) {
      return c.json({ success: false, error: "Item name is required (max 100 chars)" }, 400)
    }

    if (!category || typeof category !== "string" || !category.trim()) {
      return c.json({ success: false, error: "Item category is required (max 60 chars)" }, 400)
    }

    const itemId = id ? slugify(id) : slugify(name)
    const db = getDatabase()

    const existing = await db.getItemById(itemId)
    if (existing) {
      return c.json({ success: false, error: `Item with id '${itemId}' already exists` }, 409)
    }

    const item = await db.upsertItem({
      id: itemId,
      name: name.trim(),
      category: category.trim(),
      description: description ? String(description).trim() : "",
      basePrice: basePrice !== undefined ? Number(basePrice) : 0,
      margin: margin !== undefined ? Number(margin) : undefined,
      inStock: inStock !== undefined ? Boolean(inStock) : true,
      image: image ? String(image).trim() : undefined,
    })

    return c.json({ success: true, item }, 201)
  } catch (err: any) {
    return c.json({ success: false, error: err.message }, 500)
  }
})

// PUT /api/admin/gorobo/items/:id
itemsAdminRoutes.put("/:id", async (c) => {
  try {
    const id = c.req.param("id")
    const body = await c.req.json().catch(() => null)
    if (!body) return c.json({ success: false, error: "Invalid JSON" }, 400)

    const db = getDatabase()
    const updated = await db.updateItem(id, {
      name: body.name,
      description: body.description,
      category: body.category,
      basePrice: body.basePrice !== undefined ? Number(body.basePrice) : undefined,
      margin: body.margin !== undefined ? Number(body.margin) : undefined,
      inStock: body.inStock !== undefined ? Boolean(body.inStock) : undefined,
      image: body.image,
    })

    if (!updated) {
      return c.json({ success: false, error: "Item not found" }, 404)
    }

    return c.json({ success: true, item: updated })
  } catch (err: any) {
    return c.json({ success: false, error: err.message }, 500)
  }
})

// DELETE /api/admin/gorobo/items/:id
itemsAdminRoutes.delete("/:id", async (c) => {
  try {
    const id = c.req.param("id")
    const db = getDatabase()
    const deleted = await db.deleteItem(id)

    if (!deleted) {
      return c.json({ success: false, error: "Item not found" }, 404)
    }

    return c.json({ success: true, message: `Item '${id}' successfully deleted` })
  } catch (err: any) {
    return c.json({ success: false, error: err.message }, 500)
  }
})
