-- CreateTable
CREATE TABLE "users" (
    "id" INTEGER NOT NULL PRIMARY KEY AUTOINCREMENT,
    "name" TEXT NOT NULL,
    "email" TEXT NOT NULL,
    "password_hash" TEXT NOT NULL,
    "role" TEXT NOT NULL DEFAULT 'sales',
    "created_at" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP
);

-- CreateTable
CREATE TABLE "stores" (
    "id" INTEGER NOT NULL PRIMARY KEY AUTOINCREMENT,
    "store_code" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "address" TEXT NOT NULL,
    "latitude" REAL NOT NULL,
    "longitude" REAL NOT NULL,
    "assigned_sales_id" INTEGER,
    CONSTRAINT "stores_assigned_sales_id_fkey" FOREIGN KEY ("assigned_sales_id") REFERENCES "users" ("id") ON DELETE SET NULL ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "products" (
    "id" INTEGER NOT NULL PRIMARY KEY AUTOINCREMENT,
    "sku_code" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "category" TEXT NOT NULL,
    "unit_price" INTEGER NOT NULL,
    "safety_stock" INTEGER NOT NULL
);

-- CreateTable
CREATE TABLE "sales_history" (
    "id" INTEGER NOT NULL PRIMARY KEY AUTOINCREMENT,
    "store_id" INTEGER NOT NULL,
    "product_id" INTEGER NOT NULL,
    "week_number" INTEGER NOT NULL,
    "current_stock" INTEGER NOT NULL,
    "units_sold" INTEGER NOT NULL,
    "recorded_at" DATETIME NOT NULL,
    CONSTRAINT "sales_history_store_id_fkey" FOREIGN KEY ("store_id") REFERENCES "stores" ("id") ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT "sales_history_product_id_fkey" FOREIGN KEY ("product_id") REFERENCES "products" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "restock_predictions" (
    "id" INTEGER NOT NULL PRIMARY KEY AUTOINCREMENT,
    "store_id" INTEGER NOT NULL,
    "product_id" INTEGER NOT NULL,
    "predicted_demand" REAL NOT NULL,
    "recommended_restock" REAL NOT NULL,
    "priority_level" TEXT NOT NULL,
    "actual_demand" REAL,
    "mae_error" REAL,
    "generated_at" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "restock_predictions_store_id_fkey" FOREIGN KEY ("store_id") REFERENCES "stores" ("id") ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT "restock_predictions_product_id_fkey" FOREIGN KEY ("product_id") REFERENCES "products" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "visit_routes" (
    "id" INTEGER NOT NULL PRIMARY KEY AUTOINCREMENT,
    "sales_id" INTEGER NOT NULL,
    "route_date" DATETIME NOT NULL,
    "initial_distance_km" REAL NOT NULL,
    "optimized_distance_km" REAL NOT NULL,
    "status" TEXT NOT NULL DEFAULT 'planned',
    CONSTRAINT "visit_routes_sales_id_fkey" FOREIGN KEY ("sales_id") REFERENCES "users" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "visit_route_stops" (
    "id" INTEGER NOT NULL PRIMARY KEY AUTOINCREMENT,
    "route_id" INTEGER NOT NULL,
    "store_id" INTEGER NOT NULL,
    "visit_order" INTEGER NOT NULL,
    "distance_from_prev_km" REAL NOT NULL,
    "is_visited" BOOLEAN NOT NULL DEFAULT false,
    "notes" TEXT,
    CONSTRAINT "visit_route_stops_route_id_fkey" FOREIGN KEY ("route_id") REFERENCES "visit_routes" ("id") ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT "visit_route_stops_store_id_fkey" FOREIGN KEY ("store_id") REFERENCES "stores" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);

-- CreateIndex
CREATE UNIQUE INDEX "users_email_key" ON "users"("email");

-- CreateIndex
CREATE UNIQUE INDEX "stores_store_code_key" ON "stores"("store_code");

-- CreateIndex
CREATE INDEX "stores_assigned_sales_id_idx" ON "stores"("assigned_sales_id");

-- CreateIndex
CREATE UNIQUE INDEX "products_sku_code_key" ON "products"("sku_code");

-- CreateIndex
CREATE INDEX "sales_history_store_id_recorded_at_idx" ON "sales_history"("store_id", "recorded_at");

-- CreateIndex
CREATE INDEX "sales_history_product_id_idx" ON "sales_history"("product_id");

-- CreateIndex
CREATE UNIQUE INDEX "sales_history_store_id_product_id_recorded_at_key" ON "sales_history"("store_id", "product_id", "recorded_at");

-- CreateIndex
CREATE INDEX "restock_predictions_store_id_generated_at_idx" ON "restock_predictions"("store_id", "generated_at");

-- CreateIndex
CREATE INDEX "restock_predictions_product_id_idx" ON "restock_predictions"("product_id");

-- CreateIndex
CREATE INDEX "restock_predictions_priority_level_idx" ON "restock_predictions"("priority_level");

-- CreateIndex
CREATE INDEX "visit_routes_sales_id_route_date_idx" ON "visit_routes"("sales_id", "route_date");

-- CreateIndex
CREATE INDEX "visit_route_stops_store_id_idx" ON "visit_route_stops"("store_id");

-- CreateIndex
CREATE UNIQUE INDEX "visit_route_stops_route_id_visit_order_key" ON "visit_route_stops"("route_id", "visit_order");

-- CreateIndex
CREATE UNIQUE INDEX "visit_route_stops_route_id_store_id_key" ON "visit_route_stops"("route_id", "store_id");
