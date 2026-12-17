CREATE TABLE search_offers_new (
  search_id INTEGER NOT NULL,
  position INTEGER NOT NULL
    CHECK (position BETWEEN 1 AND 5),
  status TEXT NOT NULL DEFAULT 'offered'
    CHECK (status IN ('offered', 'selected', 'in_cart')),
  updated_at TEXT NOT NULL,
  PRIMARY KEY (search_id, position),
  FOREIGN KEY (search_id) REFERENCES search_results (id) ON DELETE CASCADE
) STRICT;

INSERT INTO search_offers_new (search_id, position, status, updated_at)
SELECT search_id, position, status, updated_at FROM search_offers;

CREATE TABLE search_offer_places_new (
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
    REFERENCES search_offers_new (search_id, position) ON DELETE CASCADE
) STRICT;

INSERT INTO search_offer_places_new
  (search_id, position, slug, title, business, url, rating, rating_count, delivery, service_fee)
SELECT search_id, position, slug, title, business, url, rating, rating_count, delivery, service_fee
FROM search_offer_places;

CREATE TABLE search_offer_items_new (
  search_id INTEGER NOT NULL,
  position INTEGER NOT NULL,
  item_id TEXT,
  public_id TEXT,
  menu_item_id INTEGER,
  title TEXT NOT NULL,
  price REAL NOT NULL,
  weight_grams REAL,
  PRIMARY KEY (search_id, position),
  FOREIGN KEY (search_id, position)
    REFERENCES search_offers_new (search_id, position) ON DELETE CASCADE
) STRICT;

INSERT INTO search_offer_items_new
  (search_id, position, item_id, public_id, title, price, weight_grams)
SELECT search_id, position, item_id, public_id, title, price, weight_grams
FROM search_offer_items;

CREATE TABLE search_offer_nutrition_new (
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
    REFERENCES search_offers_new (search_id, position) ON DELETE CASCADE
) STRICT;

INSERT INTO search_offer_nutrition_new
  (search_id, position, calories, proteins, fats, carbohydrates, is_estimated)
SELECT search_id, position, calories, proteins, fats, carbohydrates, is_estimated
FROM search_offer_nutrition;

CREATE TABLE search_offer_categories_new (
  search_id INTEGER NOT NULL,
  position INTEGER NOT NULL,
  name TEXT NOT NULL,
  PRIMARY KEY (search_id, position, name),
  FOREIGN KEY (search_id, position)
    REFERENCES search_offers_new (search_id, position) ON DELETE CASCADE
) STRICT;

INSERT INTO search_offer_categories_new (search_id, position, name)
SELECT search_id, position, name FROM search_offer_categories;

CREATE TABLE search_offer_metrics_new (
  search_id INTEGER NOT NULL,
  position INTEGER NOT NULL,
  total_price REAL NOT NULL,
  delivery_note TEXT NOT NULL,
  value_label TEXT,
  PRIMARY KEY (search_id, position),
  FOREIGN KEY (search_id, position)
    REFERENCES search_offers_new (search_id, position) ON DELETE CASCADE
) STRICT;

INSERT INTO search_offer_metrics_new
  (search_id, position, total_price, delivery_note, value_label)
SELECT search_id, position, total_price, delivery_note, value_label
FROM search_offer_metrics;

DROP TABLE search_offer_places;
DROP TABLE search_offer_items;
DROP TABLE search_offer_nutrition;
DROP TABLE search_offer_categories;
DROP TABLE search_offer_metrics;
DROP TABLE search_offers;

ALTER TABLE search_offers_new RENAME TO search_offers;
ALTER TABLE search_offer_places_new RENAME TO search_offer_places;
ALTER TABLE search_offer_items_new RENAME TO search_offer_items;
ALTER TABLE search_offer_nutrition_new RENAME TO search_offer_nutrition;
ALTER TABLE search_offer_categories_new RENAME TO search_offer_categories;
ALTER TABLE search_offer_metrics_new RENAME TO search_offer_metrics;

ALTER TABLE search_results ADD COLUMN latitude REAL;
ALTER TABLE search_results ADD COLUMN longitude REAL;
