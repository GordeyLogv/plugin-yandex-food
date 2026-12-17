CREATE TABLE orders (
  order_number TEXT PRIMARY KEY NOT NULL,
  placed_at TEXT NOT NULL,
  total_price REAL,
  currency_sign TEXT,
  delivery_address TEXT,
  place_slug TEXT,
  place_title TEXT NOT NULL
) STRICT;

ALTER TABLE search_offers ADD COLUMN selected_at TEXT;
ALTER TABLE search_offers ADD COLUMN in_cart_at TEXT;
ALTER TABLE search_offers ADD COLUMN order_number TEXT REFERENCES orders (order_number);
ALTER TABLE search_offer_items ADD COLUMN primary_category TEXT;

CREATE INDEX idx_orders_placed_at ON orders (placed_at);
CREATE INDEX idx_search_offers_status ON search_offers (status);
CREATE INDEX idx_search_offers_order_number ON search_offers (order_number);
