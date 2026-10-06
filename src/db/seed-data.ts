import fs from "node:fs"
import path from "node:path"
import { fileURLToPath } from "node:url"
import type { DatabaseAdapter } from "./index.js"

const __dirname = path.dirname(fileURLToPath(import.meta.url))

export async function seedCatalog(
  db: DatabaseAdapter,
  force: boolean = false
): Promise<{ count: number; skipped: boolean }> {
  const currentCount = await db.countItems()
  if (currentCount > 0 && !force) {
    return { count: currentCount, skipped: true }
  }

  const seedFilePath = path.join(__dirname, "catalog-seed.json")
  if (!fs.existsSync(seedFilePath)) {
    console.warn(`[Seed] Seed file not found at ${seedFilePath}`)
    return { count: 0, skipped: true }
  }

  const raw = fs.readFileSync(seedFilePath, "utf8")
  const items = JSON.parse(raw)

  let inserted = 0
  for (const item of items) {
    await db.upsertItem(item)
    inserted++
  }

  console.log(`[Seed] Successfully seeded ${inserted} catalog items`)
  return { count: inserted, skipped: false }
}
