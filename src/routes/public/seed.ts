import { Hono } from "hono"
import { getDatabase } from "../../db/index.js"
import { seedCatalog } from "../../db/seed-data.js"

export const seedPublicRoutes = new Hono()

// POST /api/gorobo/seed
seedPublicRoutes.post("/", async (c) => {
  try {
    const db = getDatabase()
    const force = c.req.query("force") === "true"
    const result = await seedCatalog(db, force)

    return c.json({
      success: true,
      message: result.skipped
        ? `Catalog already contains ${result.count} items (skipped). Use ?force=true to overwrite.`
        : `Successfully seeded ${result.count} items into catalog.`,
      count: result.count,
    })
  } catch (err: any) {
    return c.json({ success: false, error: err.message || "Failed to seed catalog" }, 500)
  }
})
