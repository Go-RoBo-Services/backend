export interface Item {
  id: string
  name: string
  description: string
  price: number
  basePrice: number
  margin: number
  category: string
  inStock: boolean
  image: string
  createdAt?: string
  updatedAt?: string
}

export interface InventoryOrderLine {
  itemId: string
  quantity: number
  unitPrice?: number
  basePrice?: number
  margin?: number
  name?: string
  custom?: false
}

export interface CustomOrderLine {
  custom: true
  name: string
  quantity: number
  unitPrice: number
  basePrice?: number
  margin?: number
}

export type OrderLineItem = InventoryOrderLine | CustomOrderLine

export interface Order {
  id: string
  userName: string
  phoneNumber: string
  items: OrderLineItem[]
  deliveryMode: "normal" | "buzz" | "bolt"
  mapsUrl?: string
  status: "pending" | "confirmed" | "completed"
  subtotal: number
  discountPct: number
  discountAmount: number
  gstPct: number
  gstAmount: number
  shipmentCost: number
  total: number
  notes: string
  createdAt: string
}

export interface CreateOrderInput {
  name: string
  phone: string
  items: { itemId: string; quantity: number }[]
  deliveryMode?: "normal" | "buzz" | "bolt"
  mapsUrl?: string
}

export interface QuoteUpdateInput {
  items: OrderLineItem[]
  discountPct?: number
  gstPct?: number
  shipmentCost?: number
  notes?: string
}

export interface WalletEntry {
  id: string
  orderId: string
  party: "customer" | "vendor"
  kind: "profit" | "gst" | "cost"
  amount: number
  status: "pending" | "settled"
  settledAt?: string | null
  createdAt: string
}

export interface WalletSummary {
  profitTotal: number
  profitSettled: number
  gstTotal: number
  gstSettled: number
  vendorPayable: number
  vendorPaid: number
  customerReceivable: number
  customerReceived: number
  transactions: {
    orderId: string
    userName: string
    phoneNumber: string
    createdAt: string
    customer: {
      profit: { amount: number; status: string }
      gst: { amount: number; status: string }
    }
    vendor: {
      cost: { amount: number; status: string }
    }
  }[]
}
