-- AlterTable
ALTER TABLE "prediction_runs" ADD COLUMN "baseline_mae" REAL;
ALTER TABLE "prediction_runs" ADD COLUMN "baseline_mape" REAL;
ALTER TABLE "prediction_runs" ADD COLUMN "baseline_rmse" REAL;
ALTER TABLE "prediction_runs" ADD COLUMN "mape" REAL;
ALTER TABLE "prediction_runs" ADD COLUMN "model_name" TEXT;
ALTER TABLE "prediction_runs" ADD COLUMN "rmse" REAL;
ALTER TABLE "prediction_runs" ADD COLUMN "test_samples" INTEGER;
ALTER TABLE "prediction_runs" ADD COLUMN "train_samples" INTEGER;

-- AlterTable
ALTER TABLE "restock_predictions" ADD COLUMN "days_of_supply" REAL;
ALTER TABLE "restock_predictions" ADD COLUMN "predicted_date" DATETIME;

-- CreateTable
CREATE TABLE "prediction_eval_samples" (
    "id" INTEGER NOT NULL PRIMARY KEY AUTOINCREMENT,
    "run_id" INTEGER NOT NULL,
    "store_id" INTEGER NOT NULL,
    "product_id" INTEGER NOT NULL,
    "target_recorded_at" DATETIME NOT NULL,
    "actual_demand" REAL NOT NULL,
    "predicted_demand" REAL NOT NULL,
    "abs_error" REAL NOT NULL,
    "percentage_error" REAL,
    CONSTRAINT "prediction_eval_samples_run_id_fkey" FOREIGN KEY ("run_id") REFERENCES "prediction_runs" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);

-- RedefineTables
PRAGMA defer_foreign_keys=ON;
PRAGMA foreign_keys=OFF;
CREATE TABLE "new_products" (
    "id" INTEGER NOT NULL PRIMARY KEY AUTOINCREMENT,
    "sku_code" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "brand" TEXT,
    "category" TEXT NOT NULL,
    "unit_price" INTEGER NOT NULL,
    "safety_stock" INTEGER NOT NULL,
    "is_active" BOOLEAN NOT NULL DEFAULT true
);
INSERT INTO "new_products" ("category", "id", "name", "safety_stock", "sku_code", "unit_price") SELECT "category", "id", "name", "safety_stock", "sku_code", "unit_price" FROM "products";
DROP TABLE "products";
ALTER TABLE "new_products" RENAME TO "products";
CREATE UNIQUE INDEX "products_sku_code_key" ON "products"("sku_code");
CREATE TABLE "new_sales_history" (
    "id" INTEGER NOT NULL PRIMARY KEY AUTOINCREMENT,
    "store_id" INTEGER NOT NULL,
    "product_id" INTEGER NOT NULL,
    "week_number" INTEGER NOT NULL,
    "current_stock" INTEGER NOT NULL,
    "units_sold" INTEGER NOT NULL,
    "restock_ordered" INTEGER NOT NULL DEFAULT 0,
    "recorded_at" DATETIME NOT NULL,
    CONSTRAINT "sales_history_store_id_fkey" FOREIGN KEY ("store_id") REFERENCES "stores" ("id") ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT "sales_history_product_id_fkey" FOREIGN KEY ("product_id") REFERENCES "products" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);
INSERT INTO "new_sales_history" ("current_stock", "id", "product_id", "recorded_at", "store_id", "units_sold", "week_number") SELECT "current_stock", "id", "product_id", "recorded_at", "store_id", "units_sold", "week_number" FROM "sales_history";
DROP TABLE "sales_history";
ALTER TABLE "new_sales_history" RENAME TO "sales_history";
CREATE INDEX "sales_history_store_id_recorded_at_idx" ON "sales_history"("store_id", "recorded_at");
CREATE INDEX "sales_history_product_id_idx" ON "sales_history"("product_id");
CREATE UNIQUE INDEX "sales_history_store_id_product_id_recorded_at_key" ON "sales_history"("store_id", "product_id", "recorded_at");
CREATE TABLE "new_stores" (
    "id" INTEGER NOT NULL PRIMARY KEY AUTOINCREMENT,
    "store_code" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "owner_name" TEXT,
    "address" TEXT NOT NULL,
    "latitude" REAL NOT NULL,
    "longitude" REAL NOT NULL,
    "tier" TEXT,
    "is_active" BOOLEAN NOT NULL DEFAULT true,
    "assigned_sales_id" INTEGER,
    CONSTRAINT "stores_assigned_sales_id_fkey" FOREIGN KEY ("assigned_sales_id") REFERENCES "users" ("id") ON DELETE SET NULL ON UPDATE CASCADE
);
INSERT INTO "new_stores" ("address", "assigned_sales_id", "id", "latitude", "longitude", "name", "store_code") SELECT "address", "assigned_sales_id", "id", "latitude", "longitude", "name", "store_code" FROM "stores";
DROP TABLE "stores";
ALTER TABLE "new_stores" RENAME TO "stores";
CREATE UNIQUE INDEX "stores_store_code_key" ON "stores"("store_code");
CREATE INDEX "stores_assigned_sales_id_idx" ON "stores"("assigned_sales_id");
CREATE TABLE "new_users" (
    "id" INTEGER NOT NULL PRIMARY KEY AUTOINCREMENT,
    "name" TEXT NOT NULL,
    "email" TEXT NOT NULL,
    "password_hash" TEXT NOT NULL,
    "role" TEXT NOT NULL DEFAULT 'sales',
    "is_active" BOOLEAN NOT NULL DEFAULT true,
    "created_at" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP
);
INSERT INTO "new_users" ("created_at", "email", "id", "name", "password_hash", "role") SELECT "created_at", "email", "id", "name", "password_hash", "role" FROM "users";
DROP TABLE "users";
ALTER TABLE "new_users" RENAME TO "users";
CREATE UNIQUE INDEX "users_email_key" ON "users"("email");
CREATE TABLE "new_visit_route_stops" (
    "id" INTEGER NOT NULL PRIMARY KEY AUTOINCREMENT,
    "route_id" INTEGER NOT NULL,
    "store_id" INTEGER NOT NULL,
    "visit_order" INTEGER NOT NULL,
    "distance_from_prev_km" REAL NOT NULL,
    "is_visited" BOOLEAN NOT NULL DEFAULT false,
    "status" TEXT NOT NULL DEFAULT 'pending',
    "notes" TEXT,
    CONSTRAINT "visit_route_stops_route_id_fkey" FOREIGN KEY ("route_id") REFERENCES "visit_routes" ("id") ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT "visit_route_stops_store_id_fkey" FOREIGN KEY ("store_id") REFERENCES "stores" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);
INSERT INTO "new_visit_route_stops" ("distance_from_prev_km", "id", "is_visited", "notes", "route_id", "store_id", "visit_order") SELECT "distance_from_prev_km", "id", "is_visited", "notes", "route_id", "store_id", "visit_order" FROM "visit_route_stops";
DROP TABLE "visit_route_stops";
ALTER TABLE "new_visit_route_stops" RENAME TO "visit_route_stops";
CREATE INDEX "visit_route_stops_store_id_idx" ON "visit_route_stops"("store_id");
CREATE UNIQUE INDEX "visit_route_stops_route_id_visit_order_key" ON "visit_route_stops"("route_id", "visit_order");
CREATE UNIQUE INDEX "visit_route_stops_route_id_store_id_key" ON "visit_route_stops"("route_id", "store_id");
CREATE TABLE "new_visit_stop_items" (
    "id" INTEGER NOT NULL PRIMARY KEY AUTOINCREMENT,
    "stop_id" INTEGER NOT NULL,
    "product_id" INTEGER NOT NULL,
    "actual_stock" INTEGER NOT NULL,
    "sold_quantity" INTEGER NOT NULL DEFAULT 0,
    "order_quantity" INTEGER NOT NULL DEFAULT 0,
    "recorded_at" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "visit_stop_items_stop_id_fkey" FOREIGN KEY ("stop_id") REFERENCES "visit_route_stops" ("id") ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT "visit_stop_items_product_id_fkey" FOREIGN KEY ("product_id") REFERENCES "products" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);
INSERT INTO "new_visit_stop_items" ("actual_stock", "id", "order_quantity", "product_id", "recorded_at", "stop_id") SELECT "actual_stock", "id", "order_quantity", "product_id", "recorded_at", "stop_id" FROM "visit_stop_items";
DROP TABLE "visit_stop_items";
ALTER TABLE "new_visit_stop_items" RENAME TO "visit_stop_items";
CREATE INDEX "visit_stop_items_product_id_idx" ON "visit_stop_items"("product_id");
CREATE UNIQUE INDEX "visit_stop_items_stop_id_product_id_key" ON "visit_stop_items"("stop_id", "product_id");
PRAGMA foreign_keys=ON;
PRAGMA defer_foreign_keys=OFF;

-- CreateIndex
CREATE INDEX "prediction_eval_samples_run_id_idx" ON "prediction_eval_samples"("run_id");
