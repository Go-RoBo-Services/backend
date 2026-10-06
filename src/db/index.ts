import { appConfig } from "../config.js"
import { PostgresAdapter } from "./postgres.js"
import { SqliteAdapter } from "./sqlite.js"
import type {
  CreateOrderInput,
  Item,
  Order,
  QuoteUpdateInput,
  WalletEntry,
  WalletSummary,
} from "./types.js"

export interface DatabaseAdapter {
  init(): Promise<void>
  getItems(options?: {
    category?: string
    search?: string
    inStock?: boolean
  }): Promise<Item[]>
  getItemById(id: string): Promise<Item | null>
  upsertItem(item: {
    id: string
    name: string
    description?: string
    basePrice?: number
    margin?: number
    price?: number
    category: string
    inStock?: boolean
    image?: string
  }): Promise<Item>
  updateItem(id: string, updates: Partial<Item>): Promise<Item | null>
  deleteItem(id: string): Promise<boolean>
  countItems(): Promise<number>
  getLastCatalogUpdate(): Promise<string>
  createOrder(input: CreateOrderInput): Promise<Order>
  getOrders(options?: { status?: string; search?: string }): Promise<Order[]>
  getOrderById(id: string): Promise<{ order: Order; walletEntries: WalletEntry[] } | null>
  updateOrderQuote(id: string, quoteInput: QuoteUpdateInput): Promise<Order | null>
  confirmOrder(id: string): Promise<Order | null>
  completeOrder(id: string): Promise<{ order: Order; walletEntries: WalletEntry[] } | null>
  getWalletSummary(): Promise<WalletSummary>
  settleWallet(orderId: string, party: "customer" | "vendor"): Promise<{ count: number }>
}

let dbInstance: DatabaseAdapter | null = null

export function setDatabaseInstance(db: DatabaseAdapter | null): void {
  dbInstance = db
}

export function getDatabase(): DatabaseAdapter {
  if (dbInstance) return dbInstance

  if (
    appConfig.databaseUrl &&
    (appConfig.databaseUrl.startsWith("postgres://") ||
      appConfig.databaseUrl.startsWith("postgresql://"))
  ) {
    console.log("[Database] Using PostgreSQL adapter")
    dbInstance = new PostgresAdapter(appConfig.databaseUrl)
  } else {
    const sqlitePath =
      appConfig.databaseUrl?.startsWith("sqlite:")
        ? appConfig.databaseUrl.replace("sqlite:", "")
        : "./data/gorobo.sqlite"
    console.log(`[Database] Using SQLite adapter at ${sqlitePath}`)
    dbInstance = new SqliteAdapter(sqlitePath)
  }

  return dbInstance
}
