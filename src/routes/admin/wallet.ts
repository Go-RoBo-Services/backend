import { Hono } from "hono"
import { getDatabase } from "../../db/index.js"

export const walletAdminRoutes = new Hono()

// GET /api/admin/gorobo/wallet
walletAdminRoutes.get("/", async (c) => {
  try {
    const db = getDatabase()
    const summary = await db.getWalletSummary()

    return c.json({
      success: true,
      summary: {
        profitTotal: summary.profitTotal,
        profitSettled: summary.profitSettled,
        gstTotal: summary.gstTotal,
        gstSettled: summary.gstSettled,
        vendorPayable: summary.vendorPayable,
        vendorPaid: summary.vendorPaid,
        customerReceivable: summary.customerReceivable,
        customerReceived: summary.customerReceived,
      },
      transactions: summary.transactions,
    })
  } catch (err: any) {
    return c.json({ success: false, error: err.message }, 500)
  }
})

// POST /api/admin/gorobo/wallet/orders/:id/settle
walletAdminRoutes.post("/orders/:id/settle", async (c) => {
  try {
    const id = c.req.param("id")
    const body = await c.req.json().catch(() => null)
    if (!body || !body.party) {
      return c.json(
        { success: false, error: "Missing required body parameter: 'party' ('customer' or 'vendor')" },
        400
      )
    }

    const party = body.party
    if (party !== "customer" && party !== "vendor") {
      return c.json(
        { success: false, error: "Invalid party value. Must be 'customer' or 'vendor'" },
        400
      )
    }

    const db = getDatabase()
    const result = await db.settleWallet(id, party)

    return c.json({
      success: true,
      message: `Successfully marked ${party} payment settled for order ${id}`,
      settledEntriesCount: result.count,
    })
  } catch (err: any) {
    return c.json({ success: false, error: err.message }, 500)
  }
})
