import assert from "node:assert/strict";
import { describe, it } from "node:test";

import type { PredictionSnapshot } from "../forecasting/types";
import type { VisitRouteItem } from "../routing/types";
import { buildPredictionCsv, buildRouteCsv, escapeCsvValue, toCsv } from "./csv";
import { shortProductName, summarizeRoutes } from "./service";

describe("escapeCsvValue", () => {
  it("mengembalikan string kosong untuk null/undefined", () => {
    assert.equal(escapeCsvValue(null), "");
    assert.equal(escapeCsvValue(undefined), "");
  });

  it("membungkus nilai yang mengandung koma, kutip, atau baris baru", () => {
    assert.equal(escapeCsvValue("Toko A, Cabang B"), '"Toko A, Cabang B"');
    assert.equal(escapeCsvValue('Warung "Bu Made"'), '"Warung ""Bu Made"""');
    assert.equal(escapeCsvValue("baris 1\nbaris 2"), '"baris 1\nbaris 2"');
  });

  it("meng-escape teks yang diawali karakter formula spreadsheet", () => {
    assert.equal(escapeCsvValue("=SUM(A1:A2)"), "'=SUM(A1:A2)");
    assert.equal(escapeCsvValue("-5"), "'-5");
    assert.equal(escapeCsvValue("@cmd"), "'@cmd");
  });

  it("tidak mengubah angka", () => {
    assert.equal(escapeCsvValue(0), "0");
    assert.equal(escapeCsvValue(-12.5), "-12.5");
    assert.equal(escapeCsvValue(17500), "17500");
  });
});

describe("toCsv", () => {
  it("menyusun header + baris dengan BOM UTF-8 dan CRLF", () => {
    const csv = toCsv(["A", "B"], [["x", 1], ["y, z", null]]);
    assert.equal(csv, '\uFEFFA,B\r\nx,1\r\n"y, z",\r\n');
  });
});

const predictionSnapshot: PredictionSnapshot = {
  runId: 1,
  generatedAt: "2026-12-21T11:00:00.000Z",
  forecastDate: "2026-12-27",
  model: {
    name: "Random Forest Regressor",
    baselineName: "Linear Regression",
    lagWeeks: 3,
    minHistoryWeeks: 4,
    maxHistoryWeeks: 12,
    testRatio: 0.2,
    trees: 20,
    maxDepth: 5,
  },
  evaluation: null,
  summary: {
    totalPredictions: 1,
    priorityCounts: { tinggi: 1, sedang: 0, rendah: 0 },
    totalRecommendedRestock: 30.83,
    totalPredictedDemand: 23.83,
    averagePredictedDemand: 23.83,
    outOfStockCount: 0,
    oosRatePercent: 0,
    criticalStoreCount: 1,
    preventedLostSalesValue: 138735,
  },
  evalSamples: [],
  predictions: [
    {
      id: 1,
      storeId: 1,
      storeCode: "STR-001",
      storeName: "Warung Bu Made",
      productId: 1,
      skuCode: "UNV-LF-085",
      productName: "Lifebuoy Sabun Mandi Batang 85g",
      brand: "Lifebuoy",
      category: "Personal Care",
      unitPrice: 4500,
      safetyStock: 8,
      currentStock: 1,
      latestUnitsSold: 25,
      historyWeeks: 12,
      predictedDemand: 23.83,
      predictedDate: "2026-12-27",
      recommendedRestock: 30.83,
      priorityLevel: "tinggi",
      daysOfSupply: 0.29,
      stockToPredictedRatio: 0.04,
      actualDemand: 25,
      maeError: 1.37,
      generatedAt: "2026-12-21T11:00:00.000Z",
    },
  ],
};

describe("buildPredictionCsv", () => {
  it("menghasilkan header + 1 baris data dengan nilai sesuai", () => {
    const csv = buildPredictionCsv(predictionSnapshot);
    const lines = csv.replace(/^\uFEFF/, "").trimEnd().split("\r\n");

    assert.equal(lines.length, 2);
    assert.ok(lines[0].startsWith("Kode Toko,Nama Toko,SKU,Nama Produk,Merek,Kategori"));
    assert.ok(lines[1].startsWith("STR-001,Warung Bu Made,UNV-LF-085,Lifebuoy Sabun Mandi Batang 85g,Lifebuoy,Personal Care,4500,8,1,23.83,2026-12-27,30.83,Kritis,0.29,0.04,25,1.37,138735,"));
    // 11.00 UTC = 19.00 WITA; mengandung koma sehingga dibungkus tanda kutip CSV
    assert.ok(lines[1].endsWith('"21/12/2026, 19.00 WITA"'));
  });
});

const routeFixture: VisitRouteItem = {
  id: 4,
  salesId: 2,
  salesName: "I Wayan Agus Pratama",
  salesEmail: "sales@unistock.id",
  routeDate: "2026-12-21",
  status: "in_progress",
  initialDistanceKm: 27.96,
  optimizedDistanceKm: 18.6,
  savingsKm: 9.36,
  savingsPercent: 33.48,
  returnToDepotKm: 3.83,
  estimatedDurationMinutes: 206,
  totalStops: 2,
  completedStops: 1,
  depot: { name: "Depot", address: "Jl. Raya Sesetan", latitude: -8.6985, longitude: 115.2135 },
  stops: [
    {
      id: 1, visitOrder: 1, storeId: 6, storeCode: "STR-006", storeName: "Toko Anugerah", storeTier: "Gold", address: "Jl. Raya Sesetan No. 310",
      latitude: -8.7012, longitude: 115.2168, distanceFromPrevKm: 0.47, urgencyScore: 14, status: "done", isVisited: true, notes: "Pemilik minta kirim pagi",
      storePriority: "tinggi", priorityCounts: { tinggi: 1, sedang: 2, rendah: 3 },
      items: [
        { id: 1, productId: 1, skuCode: "UNV-LF-085", productName: "Lifebuoy Sabun Mandi Batang 85g", category: "Personal Care", actualStock: 2, soldQuantity: 6, orderQuantity: 24, recordedAt: "2026-12-21T03:00:00.000Z" },
      ],
      logs: [],
    },
    {
      id: 2, visitOrder: 2, storeId: 1, storeCode: "STR-001", storeName: "Warung Bu Made", storeTier: "Gold", address: "Jl. Raya Sesetan No. 152",
      latitude: -8.6938, longitude: 115.2142, distanceFromPrevKm: 0.87, urgencyScore: 8, status: "pending", isVisited: false, notes: null,
      storePriority: "tinggi", priorityCounts: { tinggi: 2, sedang: 1, rendah: 3 }, items: [], logs: [],
    },
  ],
};

describe("buildRouteCsv", () => {
  it("menulis satu baris per perhentian dengan rincian order & catatan", () => {
    const csv = buildRouteCsv([routeFixture]);
    const lines = csv.replace(/^\uFEFF/, "").trimEnd().split("\r\n");

    assert.equal(lines.length, 3);
    assert.ok(lines[0].startsWith("ID Rute,Tanggal Rute,Sales,Email Sales,Status Rute,Urutan"));
    assert.ok(lines[1].startsWith("4,2026-12-21,I Wayan Agus Pratama,sales@unistock.id,Sedang Berjalan,1,STR-006,Toko Anugerah,"));
    assert.ok(lines[1].includes("Pemilik minta kirim pagi"));
    assert.ok(lines[1].includes("2,6,24,")); // total stok aktual, total penjualan & total order
    assert.ok(lines[1].includes("UNV-LF-085 Lifebuoy Sabun Mandi Batang 85g: stok 2, terjual 6, order 24"));
    assert.ok(lines[2].includes(",2,STR-001,Warung Bu Made,"));
    assert.ok(lines[2].includes("Belum"));
  });

  it("tetap menulis satu baris untuk rute tanpa perhentian", () => {
    const csv = buildRouteCsv([
      { ...routeFixture, stops: [], totalStops: 0, completedStops: 0, status: "planned" },
    ]);
    const lines = csv.replace(/^\uFEFF/, "").trimEnd().split("\r\n");
    assert.equal(lines.length, 2);
    assert.ok(lines[1].startsWith("4,2026-12-21,I Wayan Agus Pratama,sales@unistock.id,Direncanakan,"));
  });
});

describe("utilitas laporan", () => {
  it("shortProductName = kata pertama + ukuran", () => {
    assert.equal(shortProductName("Lifebuoy Sabun Mandi Batang 85g"), "Lifebuoy 85g");
    assert.equal(shortProductName("Pepsodent Pencegah Gigi Berlubang 190g"), "Pepsodent 190g");
    assert.equal(shortProductName("Rinso 770g"), "Rinso 770g");
  });

  it("summarizeRoutes menghitung jumlah rute, jarak, stop, dan unit order", () => {
    const summary = summarizeRoutes([
      routeFixture,
      { ...routeFixture, id: 5, status: "completed", stops: [], totalStops: 0, completedStops: 0 },
    ]);
    assert.equal(summary.total, 2);
    assert.equal(summary.inProgress, 1);
    assert.equal(summary.completed, 1);
    assert.equal(summary.planned, 0);
    assert.equal(summary.totalStops, 2);
    assert.equal(summary.completedStops, 1);
    assert.equal(summary.totalOrderUnits, 24);
    assert.equal(summary.totalOptimizedKm, 37.2);
  });
});
