export const openApiSpec = {
  openapi: "3.0.3",
  info: {
    title: "Go RoBo Services API",
    version: "1.0.0",
    description:
      "Production REST API for Go RoBo robotics & DIY electronics store, inventory management, order processing, and wallet ledger.",
    contact: {
      name: "Go RoBo Services",
      url: "https://go-robo.vercel.app",
    },
  },
  servers: [
    {
      url: "/",
      description: "Current Server",
    },
  ],
  components: {
    securitySchemes: {
      BearerAuth: {
        type: "http",
        scheme: "bearer",
        description: "Admin API Key via Authorization: Bearer <ADMIN_API_KEY>",
      },
      ApiKeyAuth: {
        type: "apiKey",
        in: "header",
        name: "X-Admin-Key",
        description: "Admin API Key via X-Admin-Key header",
      },
    },
  },
  paths: {
    "/health": {
      get: {
        summary: "Health Check",
        tags: ["System"],
        responses: {
          200: {
            description: "Service is healthy",
          },
        },
      },
    },
    "/api/gorobo/version": {
      get: {
        summary: "Catalog Version Probe",
        description: "Probed by GoRoBo build snapshots and storefront",
        tags: ["Public Catalog"],
        responses: {
          200: {
            description: "Version details and last update timestamp",
          },
        },
      },
    },
    "/api/gorobo/items": {
      get: {
        summary: "Get Live Catalog Items",
        description: "Fetches components with optional filtering by category or search term",
        tags: ["Public Catalog"],
        parameters: [
          {
            name: "category",
            in: "query",
            schema: { type: "string" },
            description: "Filter by exact category name",
          },
          {
            name: "search",
            in: "query",
            schema: { type: "string" },
            description: "Search in name and description",
          },
          {
            name: "inStock",
            in: "query",
            schema: { type: "boolean" },
            description: "Filter only in-stock items",
          },
        ],
        responses: {
          200: {
            description: "List of catalog items",
          },
        },
      },
    },
    "/api/gorobo/items/{id}": {
      get: {
        summary: "Get Single Catalog Item",
        tags: ["Public Catalog"],
        parameters: [
          {
            name: "id",
            in: "path",
            required: true,
            schema: { type: "string" },
          },
        ],
        responses: {
          200: { description: "Item details" },
          404: { description: "Item not found" },
        },
      },
    },
    "/api/gorobo/orders": {
      post: {
        summary: "Place Storefront Order",
        description: "Places an order inquiry from the GoRoBo shopping cart",
        tags: ["Public Orders"],
        requestBody: {
          required: true,
          content: {
            "application/json": {
              schema: {
                type: "object",
                required: ["name", "phone", "items"],
                properties: {
                  name: { type: "string", example: "Priya Kumar" },
                  phone: { type: "string", example: "9876543210" },
                  deliveryMode: {
                    type: "string",
                    enum: ["normal", "buzz"],
                    default: "normal",
                  },
                  mapsUrl: {
                    type: "string",
                    example: "https://maps.app.goo.gl/xyz",
                  },
                  items: {
                    type: "array",
                    items: {
                      type: "object",
                      required: ["itemId", "quantity"],
                      properties: {
                        itemId: { type: "string", example: "1" },
                        quantity: { type: "integer", example: 2 },
                      },
                    },
                  },
                },
              },
            },
          },
        },
        responses: {
          201: { description: "Order created successfully" },
          400: { description: "Invalid payload or validation failed" },
        },
      },
    },
    "/api/gorobo/seed": {
      post: {
        summary: "Seed Catalog",
        description: "Idempotently seeds all 317 robotics components into the database",
        tags: ["Public Catalog"],
        parameters: [
          {
            name: "force",
            in: "query",
            schema: { type: "boolean" },
            description: "Force re-seed and overwrite existing items",
          },
        ],
        responses: {
          200: { description: "Seed status" },
        },
      },
    },
    "/api/admin/gorobo/items": {
      get: {
        summary: "List Items (Admin)",
        tags: ["Admin Inventory"],
        security: [{ BearerAuth: [] }, { ApiKeyAuth: [] }],
        parameters: [
          { name: "search", in: "query", schema: { type: "string" } },
          { name: "category", in: "query", schema: { type: "string" } },
        ],
        responses: {
          200: { description: "List of items with basePrice, margin, and price" },
          401: { description: "Unauthorized" },
        },
      },
      post: {
        summary: "Create New Item (Admin)",
        tags: ["Admin Inventory"],
        security: [{ BearerAuth: [] }, { ApiKeyAuth: [] }],
        requestBody: {
          required: true,
          content: {
            "application/json": {
              schema: {
                type: "object",
                required: ["name", "category"],
                properties: {
                  name: { type: "string", example: "ESP32-CAM Development Board" },
                  category: { type: "string", example: "ESP Boards & Shields" },
                  description: { type: "string", example: "ESP32 with OV2640 camera" },
                  basePrice: { type: "number", example: 450 },
                  margin: { type: "number", example: 50 },
                  inStock: { type: "boolean", default: true },
                  image: { type: "string", example: "/images/products/esp32-cam.png" },
                },
              },
            },
          },
        },
        responses: {
          201: { description: "Item created" },
          409: { description: "Item with ID already exists" },
        },
      },
    },
    "/api/admin/gorobo/items/{id}": {
      put: {
        summary: "Update Item (Admin)",
        tags: ["Admin Inventory"],
        security: [{ BearerAuth: [] }, { ApiKeyAuth: [] }],
        parameters: [
          { name: "id", in: "path", required: true, schema: { type: "string" } },
        ],
        requestBody: {
          required: true,
          content: {
            "application/json": {
              schema: {
                type: "object",
                properties: {
                  name: { type: "string" },
                  category: { type: "string" },
                  description: { type: "string" },
                  basePrice: { type: "number" },
                  margin: { type: "number" },
                  inStock: { type: "boolean" },
                  image: { type: "string" },
                },
              },
            },
          },
        },
        responses: {
          200: { description: "Item updated" },
          404: { description: "Item not found" },
        },
      },
      delete: {
        summary: "Delete Item (Admin)",
        tags: ["Admin Inventory"],
        security: [{ BearerAuth: [] }, { ApiKeyAuth: [] }],
        parameters: [
          { name: "id", in: "path", required: true, schema: { type: "string" } },
        ],
        responses: {
          200: { description: "Item deleted" },
          404: { description: "Item not found" },
        },
      },
    },
    "/api/admin/gorobo/orders": {
      get: {
        summary: "List Orders (Admin)",
        tags: ["Admin Orders"],
        security: [{ BearerAuth: [] }, { ApiKeyAuth: [] }],
        parameters: [
          {
            name: "status",
            in: "query",
            schema: { type: "string", enum: ["pending", "confirmed", "completed"] },
          },
          { name: "search", in: "query", schema: { type: "string" } },
        ],
        responses: {
          200: { description: "List of orders with calculated quotes" },
        },
      },
    },
    "/api/admin/gorobo/orders/{id}": {
      get: {
        summary: "Get Order Detail (Admin)",
        tags: ["Admin Orders"],
        security: [{ BearerAuth: [] }, { ApiKeyAuth: [] }],
        parameters: [
          { name: "id", in: "path", required: true, schema: { type: "string" } },
        ],
        responses: {
          200: { description: "Full order detail with wallet entries" },
          404: { description: "Order not found" },
        },
      },
      put: {
        summary: "Update Order Quote (Admin Bill Processor)",
        description: "Edit lines, custom lines, discount (max 10%), GST (default 18%), and shipment cost",
        tags: ["Admin Orders"],
        security: [{ BearerAuth: [] }, { ApiKeyAuth: [] }],
        parameters: [
          { name: "id", in: "path", required: true, schema: { type: "string" } },
        ],
        requestBody: {
          required: true,
          content: {
            "application/json": {
              schema: {
                type: "object",
                required: ["items"],
                properties: {
                  items: { type: "array", items: { type: "object" } },
                  discountPct: { type: "number", example: 5 },
                  gstPct: { type: "number", example: 18 },
                  shipmentCost: { type: "number", example: 80 },
                  notes: { type: "string" },
                },
              },
            },
          },
        },
        responses: {
          200: { description: "Quote recalculated and saved" },
          409: { description: "Cannot edit completed order" },
        },
      },
    },
    "/api/admin/gorobo/orders/{id}/confirm": {
      post: {
        summary: "Confirm Order (Admin)",
        description: "Transitions order status from 'pending' to 'confirmed'",
        tags: ["Admin Orders"],
        security: [{ BearerAuth: [] }, { ApiKeyAuth: [] }],
        parameters: [
          { name: "id", in: "path", required: true, schema: { type: "string" } },
        ],
        responses: {
          200: { description: "Order confirmed" },
          409: { description: "Order is not in pending status" },
        },
      },
    },
    "/api/admin/gorobo/orders/{id}/complete": {
      post: {
        summary: "Complete Order & Create Wallet Entries (Admin)",
        description: "Transitions order status from 'confirmed' to 'completed' and creates ledger entries",
        tags: ["Admin Orders"],
        security: [{ BearerAuth: [] }, { ApiKeyAuth: [] }],
        parameters: [
          { name: "id", in: "path", required: true, schema: { type: "string" } },
        ],
        responses: {
          200: { description: "Order completed and wallet entries generated" },
          409: { description: "Order is not in confirmed status" },
        },
      },
    },
    "/api/admin/gorobo/wallet": {
      get: {
        summary: "Get Wallet Summary (Admin)",
        description: "Financial ledger with profit, GST, vendor payable, and customer receivable breakdown",
        tags: ["Admin Wallet"],
        security: [{ BearerAuth: [] }, { ApiKeyAuth: [] }],
        responses: {
          200: { description: "Financial ledger summary and transactions" },
        },
      },
    },
    "/api/admin/gorobo/wallet/orders/{id}/settle": {
      post: {
        summary: "Settle Order Party (Admin)",
        description: "Marks customer or vendor payments settled for an order",
        tags: ["Admin Wallet"],
        security: [{ BearerAuth: [] }, { ApiKeyAuth: [] }],
        parameters: [
          { name: "id", in: "path", required: true, schema: { type: "string" } },
        ],
        requestBody: {
          required: true,
          content: {
            "application/json": {
              schema: {
                type: "object",
                required: ["party"],
                properties: {
                  party: {
                    type: "string",
                    enum: ["customer", "vendor"],
                  },
                },
              },
            },
          },
        },
        responses: {
          200: { description: "Settlement recorded" },
          400: { description: "Invalid party value" },
        },
      },
    },
  },
}
