import { serve } from "@hono/node-server"
import { createApp } from "./app.js"
import { appConfig } from "./config.js"
import { getDatabase } from "./db/index.js"
import { seedCatalog } from "./db/seed-data.js"

async function main() {
  console.log("=========================================")
  console.log("   🤖 Starting Go RoBo Services API      ")
  console.log("=========================================")

  const db = getDatabase()

  // Run schema migrations / table initialization
  try {
    await db.init()
    console.log("[Database] Schema verified and tables initialized")
  } catch (err: any) {
    console.error("[Database] Initialization failed:", err.message)
    process.exit(1)
  }

  // Auto-seed if database is freshly initialized
  try {
    const seedResult = await seedCatalog(db, false)
    if (!seedResult.skipped) {
      console.log(`[Database] Auto-seeded ${seedResult.count} components`)
    } else {
      console.log(`[Database] Catalog has ${seedResult.count} items ready`)
    }
  } catch (err: any) {
    console.warn("[Database] Auto-seed warning:", err.message)
  }

  const app = createApp()

  serve(
    {
      fetch: app.fetch,
      port: appConfig.port,
    },
    (info) => {
      console.log(`🚀 Go RoBo API running on http://localhost:${info.port}`)
      console.log(`📖 Swagger API Docs: http://localhost:${info.port}/docs`)
      console.log(`❤️  Health Check:     http://localhost:${info.port}/health`)
      console.log(`🛒 Storefront Catalog: http://localhost:${info.port}/api/gorobo/items`)
      if (!appConfig.adminApiKey) {
        console.warn("[Admin] Access disabled: configure a private ADMIN_API_KEY to enable it")
      }
      console.log("=========================================")
    }
  )
}

main().catch((err) => {
  console.error("Fatal startup error:", err)
  process.exit(1)
})
