# 🤖 Go RoBo Services — Backend API

[![TypeScript](https://img.shields.io/badge/TypeScript-5.7-blue.svg)](https://www.typescriptlang.org/)
[![Hono](https://img.shields.io/badge/Hono-4.7-orange.svg)](https://hono.dev/)
[![Node.js](https://img.shields.io/badge/Node.js-22+-green.svg)](https://nodejs.org/)
[![PostgreSQL](https://img.shields.io/badge/PostgreSQL-16-blue.svg)](https://www.postgresql.org/)
[![SQLite](https://img.shields.io/badge/SQLite-Native-lightblue.svg)](https://sqlite.org/)

Production REST API service for the [GoRoBo](https://go-robo.vercel.app) robotics and DIY electronics catalog platform under the [Go-RoBo-Services](https://github.com/Go-RoBo-Services) organization.

Powers:
* 🛒 **Storefront Catalog & Search** — Serves 317+ live components, categories, stock status, and catalog version probes.
* 📦 **Order Processing** — Customer checkout inquiries with unit price snapshotting, 10-digit phone verification, and doorstep location linking.
* 🧾 **Bill Processor & Quotes** — Admin quote calculation with custom lines, discount caps (≤10%), adjustable GST (default 18%), and shipping costs.
* 💼 **Go RoBo Wallet & Ledger** — Automatic financial bookkeeping for margin profit, GST liabilities, and vendor cost settlements.
* 📖 **Interactive Swagger UI** — Full OpenAPI 3.0 documentation available at `/docs`.

---

## 🚀 Quick Start (Local Development)

### Prerequisites
* [Node.js](https://nodejs.org/) v22+ (v26 tested)
* npm (bundled with Node.js)

### 1. Install Dependencies
```bash
cd backend
npm install
```

### 2. Run the Development Server
```bash
npm run dev
```

* **API Server:** http://localhost:3301
* **Swagger UI:** http://localhost:3301/docs
* **Health Check:** http://localhost:3301/health
* **Storefront Catalog:** http://localhost:3301/api/gorobo/items

> **Zero-Config Database:** When `DATABASE_URL` is not set, the backend automatically uses embedded SQLite (`./data/gorobo.sqlite`) and auto-seeds all 317 components on first launch. No external database setup is required!

---

## 🐳 Run with Docker & PostgreSQL

To run the complete production stack (Backend + PostgreSQL 16) locally:

```bash
docker compose up --build
```

---

## 🌐 Connecting the GoRoBo Frontend to this Backend

In your GoRoBo frontend repository (`https://github.com/Go-RoBo-Services/GoRobo`):

1. Set your backend URL in `.env.local` or Vercel environment variables:
   ```env
   NEXT_PUBLIC_GOROBO_API_URL=https://your-backend.onrender.com
   NEXT_PUBLIC_AMAZE_API_URL=https://your-backend.onrender.com
   CATALOG_SNAPSHOT_API_URL=https://your-backend.onrender.com
   ```
2. Re-run `npm run dev` or trigger a deployment. The frontend will instantly fetch live products and record orders into your new backend!

---

## 📚 API Reference

### 1. Public Storefront Endpoints

| Method | Endpoint | Description |
|---|---|---|
| `GET` | `/health` | System health and uptime |
| `GET` | `/api/gorobo/version` | Catalog version probe and timestamp |
| `GET` | `/api/gorobo/items` | Live component catalog (`?category=`, `?search=`, `?inStock=`) |
| `GET` | `/api/gorobo/items/:id` | Single component details |
| `POST` | `/api/gorobo/orders` | Place customer order inquiry from shopping cart |
| `POST` | `/api/gorobo/seed` | Seed catalog components (`?force=true` to overwrite) |

#### Place Order Example:
```bash
curl -X POST http://localhost:3301/api/gorobo/orders \
  -H "Content-Type: application/json" \
  -d '{
    "name": "Priya Kumar",
    "phone": "9876543210",
    "deliveryMode": "buzz",
    "mapsUrl": "https://maps.app.goo.gl/xyz",
    "items": [
      { "itemId": "1", "quantity": 2 }
    ]
  }'
```

---

### 2. Admin & Ops Endpoints

<!-- coderabbit-ai-generated:v1 -->

<!-- coderabbit-ai-generated-section:v1:3b70a04c382eec409ea6af71299e2e14dfef4075f13c03d8bd1b3003737dd3af -->

> **Authentication:** To enable admin access, set a private, randomly generated `ADMIN_API_KEY` in the deployment environment or local `.env`. Admin requests return `401` if the key is missing, blank, or set to the retired default. Public endpoints remain available. Send the key in the `Authorization: Bearer <ADMIN_API_KEY>` or `X-Admin-Key: <ADMIN_API_KEY>` header; URLs may be logged.

<!-- /coderabbit-ai-generated:v1 -->

#### Inventory Management (`/api/admin/gorobo/items`)

| Method | Endpoint | Description |
|---|---|---|
| `GET` | `/api/admin/gorobo/items` | List items with cost, margin, and selling price |
| `POST` | `/api/admin/gorobo/items` | Create new item (`price = basePrice + margin`) |
| `PUT` | `/api/admin/gorobo/items/:id` | Update item price, cost, margin, stock, or details |
| `DELETE` | `/api/admin/gorobo/items/:id` | Delete item from catalog |

#### Bill Processor & Orders (`/api/admin/gorobo/orders`)

| Method | Endpoint | Description |
|---|---|---|
| `GET` | `/api/admin/gorobo/orders` | List orders (`?status=pending|confirmed|completed&search=`) |
| `GET` | `/api/admin/gorobo/orders/:id` | Full order details with ledger entries |
| `PUT` | `/api/admin/gorobo/orders/:id` | Edit quote (custom lines, discount ≤10%, GST, shipping) |
| `POST` | `/api/admin/gorobo/orders/:id/confirm` | Confirm order quote (`pending` ➔ `confirmed`) |
| `POST` | `/api/admin/gorobo/orders/:id/complete` | Complete order & generate ledger entries (`confirmed` ➔ `completed`) |

#### Go RoBo Wallet & Accounting (`/api/admin/gorobo/wallet`)

| Method | Endpoint | Description |
|---|---|---|
| `GET` | `/api/admin/gorobo/wallet` | Accounting summary (profit, GST, vendor payable, customer receivable) |
| `POST` | `/api/admin/gorobo/wallet/orders/:id/settle` | Settle payments (`{"party": "customer" \| "vendor"}`) |

---

## 🧮 Quote Calculation Formula

Implemented strictly in accordance with GoRoBo accounting rules:

```
subtotal        = Σ (line.unitPrice × line.quantity)
discount_amount = round(subtotal × discountPct / 100)    // discountPct ∈ [0, 10]
taxable         = subtotal − discount_amount
gst_amount      = round(taxable × gstPct / 100)           // gstPct defaults to 18%
total           = taxable + gst_amount + shipment_cost
```

Upon order completion (`POST /api/admin/gorobo/orders/:id/complete`):
* **Customer Profit:** `taxable − baseCost + shipment_cost`
* **Customer GST:** `gst_amount`
* **Vendor Cost:** `baseCost = Σ (line.basePrice × line.quantity)`
* **Invariant:** `total − baseCost = profit + gst` (Money conservation verified by test suite).

---

## ☁️ Deployment

### Option A: Render (1-Click Blueprint)
1. Fork or push this repository to GitHub under [Go-RoBo-Services/backend](https://github.com/Go-RoBo-Services/backend).
2. In [Render Dashboard](https://dashboard.render.com/), choose **Blueprints** ➔ **New Blueprint Instance**.
3. Select this repository. Render will automatically read `render.yaml`, provision a free Web Service, and attach a free PostgreSQL database.

### Option B: Railway
1. Click **New Project** ➔ **Deploy from GitHub repo**.
2. Add a **PostgreSQL** database service in Railway.
3. Link the `DATABASE_URL` variable to the web service.

---

## 📤 Publishing to GitHub (`Go-RoBo-Services/backend`)

To push this standalone backend to the GitHub organization:

**On Linux / Mac / Git Bash:**
```bash
bash scripts/push-to-github.sh
```

**On Windows (PowerShell):**
```powershell
.\scripts\push-to-github.ps1
```

Or manually:
```bash
git init
git branch -M main
git add .
git commit -m "feat: initial commit of GoRoBo backend"
git remote add origin https://github.com/Go-RoBo-Services/backend.git
git push -u origin main
```

---

## 🧪 Testing

Run automated tests:
```bash
npm test
```
