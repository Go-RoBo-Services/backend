import { Hono } from "hono"
import { getDatabase } from "../../db/index.js"

export const versionPublicRoutes = new Hono()

// GET /api/gorobo/version
versionPublicRoutes.get("/", async (c) => {
  try {
    const db = getDatabase()
    const count = await db.countItems()
    const lastUpdate = await db.getLastCatalogUpdate()

    return c.json({
      success: true,
      version: "0.2.0",
      api: "Go-RoBo-Services API",
      lastUpdate,
      count,
    })
  } catch (err: any) {
    return c.json({ success: false, error: err.message }, 500)
  }
})
