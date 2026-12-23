-- CreateTable
CREATE TABLE "visit_stop_items" (
    "id" INTEGER NOT NULL PRIMARY KEY AUTOINCREMENT,
    "stop_id" INTEGER NOT NULL,
    "product_id" INTEGER NOT NULL,
    "actual_stock" INTEGER NOT NULL,
    "order_quantity" INTEGER NOT NULL DEFAULT 0,
    "recorded_at" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "visit_stop_items_stop_id_fkey" FOREIGN KEY ("stop_id") REFERENCES "visit_route_stops" ("id") ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT "visit_stop_items_product_id_fkey" FOREIGN KEY ("product_id") REFERENCES "products" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);

-- CreateIndex
CREATE INDEX "visit_stop_items_product_id_idx" ON "visit_stop_items"("product_id");

-- CreateIndex
CREATE UNIQUE INDEX "visit_stop_items_stop_id_product_id_key" ON "visit_stop_items"("stop_id", "product_id");
