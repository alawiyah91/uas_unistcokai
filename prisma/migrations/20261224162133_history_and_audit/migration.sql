-- CreateTable
CREATE TABLE "prediction_runs" (
    "id" INTEGER NOT NULL PRIMARY KEY AUTOINCREMENT,
    "generated_at" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "triggered_by" INTEGER,
    "triggered_by_name" TEXT,
    "trigger_source" TEXT NOT NULL DEFAULT 'manual',
    "mae" REAL,
    "holdout_week_number" INTEGER,
    "evaluation_samples" INTEGER,
    "total_predictions" INTEGER NOT NULL,
    "priority_tinggi" INTEGER NOT NULL DEFAULT 0,
    "priority_sedang" INTEGER NOT NULL DEFAULT 0,
    "priority_rendah" INTEGER NOT NULL DEFAULT 0,
    "total_recommended_restock" REAL NOT NULL DEFAULT 0,
    "total_predicted_demand" REAL NOT NULL DEFAULT 0,
    "out_of_stock_count" INTEGER NOT NULL DEFAULT 0
);

-- CreateTable
CREATE TABLE "activity_logs" (
    "id" INTEGER NOT NULL PRIMARY KEY AUTOINCREMENT,
    "user_id" INTEGER,
    "user_name" TEXT,
    "user_role" TEXT,
    "action" TEXT NOT NULL,
    "entity_type" TEXT,
    "entity_id" INTEGER,
    "summary" TEXT NOT NULL,
    "metadata" TEXT,
    "created_at" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "activity_logs_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users" ("id") ON DELETE SET NULL ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "visit_stop_logs" (
    "id" INTEGER NOT NULL PRIMARY KEY AUTOINCREMENT,
    "stop_id" INTEGER NOT NULL,
    "route_id" INTEGER NOT NULL,
    "store_id" INTEGER NOT NULL,
    "user_id" INTEGER,
    "user_name" TEXT,
    "is_visited" BOOLEAN NOT NULL,
    "notes" TEXT,
    "items_json" TEXT NOT NULL,
    "stock_changes" TEXT,
    "created_at" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "visit_stop_logs_stop_id_fkey" FOREIGN KEY ("stop_id") REFERENCES "visit_route_stops" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);

-- RedefineTables
PRAGMA defer_foreign_keys=ON;
PRAGMA foreign_keys=OFF;
CREATE TABLE "new_restock_predictions" (
    "id" INTEGER NOT NULL PRIMARY KEY AUTOINCREMENT,
    "run_id" INTEGER,
    "store_id" INTEGER NOT NULL,
    "product_id" INTEGER NOT NULL,
    "predicted_demand" REAL NOT NULL,
    "recommended_restock" REAL NOT NULL,
    "priority_level" TEXT NOT NULL,
    "actual_demand" REAL,
    "mae_error" REAL,
    "generated_at" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "restock_predictions_run_id_fkey" FOREIGN KEY ("run_id") REFERENCES "prediction_runs" ("id") ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT "restock_predictions_store_id_fkey" FOREIGN KEY ("store_id") REFERENCES "stores" ("id") ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT "restock_predictions_product_id_fkey" FOREIGN KEY ("product_id") REFERENCES "products" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);
INSERT INTO "new_restock_predictions" ("actual_demand", "generated_at", "id", "mae_error", "predicted_demand", "priority_level", "product_id", "recommended_restock", "store_id") SELECT "actual_demand", "generated_at", "id", "mae_error", "predicted_demand", "priority_level", "product_id", "recommended_restock", "store_id" FROM "restock_predictions";
DROP TABLE "restock_predictions";
ALTER TABLE "new_restock_predictions" RENAME TO "restock_predictions";
CREATE INDEX "restock_predictions_run_id_idx" ON "restock_predictions"("run_id");
CREATE INDEX "restock_predictions_store_id_generated_at_idx" ON "restock_predictions"("store_id", "generated_at");
CREATE INDEX "restock_predictions_product_id_idx" ON "restock_predictions"("product_id");
CREATE INDEX "restock_predictions_priority_level_idx" ON "restock_predictions"("priority_level");
PRAGMA foreign_keys=ON;
PRAGMA defer_foreign_keys=OFF;

-- CreateIndex
CREATE INDEX "prediction_runs_generated_at_idx" ON "prediction_runs"("generated_at");

-- CreateIndex
CREATE INDEX "activity_logs_created_at_idx" ON "activity_logs"("created_at");

-- CreateIndex
CREATE INDEX "activity_logs_action_idx" ON "activity_logs"("action");

-- CreateIndex
CREATE INDEX "activity_logs_entity_type_entity_id_idx" ON "activity_logs"("entity_type", "entity_id");

-- CreateIndex
CREATE INDEX "visit_stop_logs_stop_id_created_at_idx" ON "visit_stop_logs"("stop_id", "created_at");

-- CreateIndex
CREATE INDEX "visit_stop_logs_route_id_idx" ON "visit_stop_logs"("route_id");
