CREATE TABLE search_results (
  id INTEGER PRIMARY KEY NOT NULL,
  provider TEXT NOT NULL,
  query TEXT NOT NULL,
  address TEXT NOT NULL,
  strategy TEXT NOT NULL
    CHECK (strategy IN ('best-value', 'protein-light', 'protein-value')),
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
) STRICT;

CREATE TABLE search_offers (
  search_id INTEGER NOT NULL,
  position INTEGER NOT NULL
    CHECK (position BETWEEN 1 AND 5),
  status TEXT NOT NULL DEFAULT 'offered'
    CHECK (status IN ('offered', 'selected')),
  updated_at TEXT NOT NULL,
  PRIMARY KEY (search_id, position),
  FOREIGN KEY (search_id) REFERENCES search_results (id) ON DELETE CASCADE
) STRICT;

CREATE TABLE search_offer_places (
  search_id INTEGER NOT NULL,
  position INTEGER NOT NULL,
  slug TEXT NOT NULL,
  title TEXT NOT NULL,
  business TEXT,
  url TEXT,
  rating REAL,
  rating_count INTEGER,
  delivery TEXT,
  service_fee TEXT,
  PRIMARY KEY (search_id, position),
  FOREIGN KEY (search_id, position)
    REFERENCES search_offers (search_id, position) ON DELETE CASCADE
) STRICT;

CREATE TABLE search_offer_items (
  search_id INTEGER NOT NULL,
  position INTEGER NOT NULL,
  item_id TEXT,
  public_id TEXT,
  title TEXT NOT NULL,
  price REAL NOT NULL,
  weight_grams REAL,
  PRIMARY KEY (search_id, position),
  FOREIGN KEY (search_id, position)
    REFERENCES search_offers (search_id, position) ON DELETE CASCADE
) STRICT;

CREATE TABLE search_offer_nutrition (
  search_id INTEGER NOT NULL,
  position INTEGER NOT NULL,
  calories REAL,
  proteins REAL,
  fats REAL,
  carbohydrates REAL,
  is_estimated INTEGER NOT NULL
    CHECK (is_estimated IN (0, 1)),
  PRIMARY KEY (search_id, position),
  FOREIGN KEY (search_id, position)
    REFERENCES search_offers (search_id, position) ON DELETE CASCADE
) STRICT;

CREATE TABLE search_offer_categories (
  search_id INTEGER NOT NULL,
  position INTEGER NOT NULL,
  name TEXT NOT NULL,
  PRIMARY KEY (search_id, position, name),
  FOREIGN KEY (search_id, position)
    REFERENCES search_offers (search_id, position) ON DELETE CASCADE
) STRICT;

CREATE TABLE search_offer_metrics (
  search_id INTEGER NOT NULL,
  position INTEGER NOT NULL,
  total_price REAL NOT NULL,
  delivery_note TEXT NOT NULL,
  value_label TEXT,
  PRIMARY KEY (search_id, position),
  FOREIGN KEY (search_id, position)
    REFERENCES search_offers (search_id, position) ON DELETE CASCADE
) STRICT;
