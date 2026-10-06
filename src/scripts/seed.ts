import { getDatabase } from "../db/index.js"
import { seedCatalog } from "../db/seed-data.js"

async function run() {
  const force = process.argv.includes("--force")
  console.log(`[Seed CLI] Starting catalog seed (force=${force})...`)

  const db = getDatabase()
  await db.init()

  const result = await seedCatalog(db, force)
  if (result.skipped) {
    console.log(`[Seed CLI] Skipped: Database already contains ${result.count} items. Pass --force to overwrite.`)
  } else {
    console.log(`[Seed CLI] Done! Seeded ${result.count} items.`)
  }

  process.exit(0)
}

run().catch((err) => {
  console.error("[Seed CLI] Error:", err)
  process.exit(1)
})
