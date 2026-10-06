export const POSTGRES_SCHEMA = `
CREATE TABLE IF NOT EXISTS gorobo_items (
  id          TEXT PRIMARY KEY,
  name        TEXT NOT NULL,
  description TEXT NOT NULL DEFAULT '',
  base_price  NUMERIC(10,2) NOT NULL DEFAULT 0,
  margin      NUMERIC(10,2) NOT NULL DEFAULT 0,
  price       NUMERIC(10,2) NOT NULL,
  category    TEXT NOT NULL,
  in_stock    BOOLEAN NOT NULL DEFAULT true,
  image       TEXT NOT NULL DEFAULT '',
  created_at  TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at  TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_gorobo_items_category ON gorobo_items (category);
CREATE INDEX IF NOT EXISTS idx_gorobo_items_in_stock ON gorobo_items (in_stock);

CREATE TABLE IF NOT EXISTS gorobo_orders (
  id              UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_name       TEXT NOT NULL,
  phone_number    TEXT NOT NULL,
  items           JSONB NOT NULL,
  delivery_mode   TEXT NOT NULL DEFAULT 'normal',
  maps_url        TEXT,
  status          TEXT NOT NULL DEFAULT 'pending',
  subtotal        NUMERIC(10,2) NOT NULL DEFAULT 0,
  discount_pct    NUMERIC(5,2)  NOT NULL DEFAULT 0,
  discount_amount NUMERIC(10,2) NOT NULL DEFAULT 0,
  gst_pct         NUMERIC(5,2)  NOT NULL DEFAULT 18,
  gst_amount      NUMERIC(10,2) NOT NULL DEFAULT 0,
  shipment_cost   NUMERIC(10,2) NOT NULL DEFAULT 0,
  total           NUMERIC(10,2) NOT NULL DEFAULT 0,
  notes           TEXT NOT NULL DEFAULT '',
  created_at      TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at      TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_gorobo_orders_status ON gorobo_orders (status);
CREATE INDEX IF NOT EXISTS idx_gorobo_orders_created ON gorobo_orders (created_at DESC);

CREATE TABLE IF NOT EXISTS gorobo_wallet_entries (
  id         UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  order_id   UUID NOT NULL REFERENCES gorobo_orders(id) ON DELETE CASCADE,
  party      TEXT NOT NULL CHECK (party IN ('customer', 'vendor')),
  kind       TEXT NOT NULL CHECK (kind IN ('profit', 'gst', 'cost')),
  amount     NUMERIC(10,2) NOT NULL,
  status     TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'settled')),
  settled_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_gorobo_wallet_order ON gorobo_wallet_entries (order_id);
CREATE INDEX IF NOT EXISTS idx_gorobo_wallet_status ON gorobo_wallet_entries (status);
`

export const SQLITE_SCHEMA = `
CREATE TABLE IF NOT EXISTS gorobo_items (
  id          TEXT PRIMARY KEY,
  name        TEXT NOT NULL,
  description TEXT NOT NULL DEFAULT '',
  base_price  REAL NOT NULL DEFAULT 0,
  margin      REAL NOT NULL DEFAULT 0,
  price       REAL NOT NULL,
  category    TEXT NOT NULL,
  in_stock    INTEGER NOT NULL DEFAULT 1,
  image       TEXT NOT NULL DEFAULT '',
  created_at  TEXT NOT NULL DEFAULT (datetime('now')),
  updated_at  TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE INDEX IF NOT EXISTS idx_gorobo_items_category ON gorobo_items (category);
CREATE INDEX IF NOT EXISTS idx_gorobo_items_in_stock ON gorobo_items (in_stock);

CREATE TABLE IF NOT EXISTS gorobo_orders (
  id              TEXT PRIMARY KEY,
  user_name       TEXT NOT NULL,
  phone_number    TEXT NOT NULL,
  items           TEXT NOT NULL,
  delivery_mode   TEXT NOT NULL DEFAULT 'normal',
  maps_url        TEXT,
  status          TEXT NOT NULL DEFAULT 'pending',
  subtotal        REAL NOT NULL DEFAULT 0,
  discount_pct    REAL NOT NULL DEFAULT 0,
  discount_amount REAL NOT NULL DEFAULT 0,
  gst_pct         REAL NOT NULL DEFAULT 18,
  gst_amount      REAL NOT NULL DEFAULT 0,
  shipment_cost   REAL NOT NULL DEFAULT 0,
  total           REAL NOT NULL DEFAULT 0,
  notes           TEXT NOT NULL DEFAULT '',
  created_at      TEXT NOT NULL DEFAULT (datetime('now')),
  updated_at      TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE INDEX IF NOT EXISTS idx_gorobo_orders_status ON gorobo_orders (status);
CREATE INDEX IF NOT EXISTS idx_gorobo_orders_created ON gorobo_orders (created_at DESC);

CREATE TABLE IF NOT EXISTS gorobo_wallet_entries (
  id         TEXT PRIMARY KEY,
  order_id   TEXT NOT NULL REFERENCES gorobo_orders(id) ON DELETE CASCADE,
  party      TEXT NOT NULL CHECK (party IN ('customer', 'vendor')),
  kind       TEXT NOT NULL CHECK (kind IN ('profit', 'gst', 'cost')),
  amount     REAL NOT NULL,
  status     TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'settled')),
  settled_at TEXT,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE INDEX IF NOT EXISTS idx_gorobo_wallet_order ON gorobo_wallet_entries (order_id);
CREATE INDEX IF NOT EXISTS idx_gorobo_wallet_status ON gorobo_wallet_entries (status);
`
