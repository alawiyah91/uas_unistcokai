import assert from "node:assert/strict";
import { describe, it } from "node:test";

import { DEPOT } from "../constants";
import {
  getTodayDateInTimeZone,
  parseDateOnly,
  toDateOnlyString,
} from "../dates";
import { haversineDistanceKm } from "./geo";
import {
  calculateRouteSavings,
  estimateRouteDurationMinutes,
  evaluateRoute,
  nearestNeighborOrder,
  type RouteStopPoint,
} from "./nearest-neighbor";

function assertClose(actual: number, expected: number, epsilon = 1e-6) {
  assert.ok(
    Math.abs(actual - expected) < epsilon,
    `expected ${expected}, got ${actual}`,
  );
}

describe("haversineDistanceKm", () => {
  it("titik yang sama berjarak 0", () => {
    assert.equal(
      haversineDistanceKm({ latitude: -8.6985, longitude: 115.2135 }, { latitude: -8.6985, longitude: 115.2135 }),
      0,
    );
  });

  it("satu derajat di ekuator = R x pi/180 (111,19 km)", () => {
    const distance = haversineDistanceKm(
      { latitude: 0, longitude: 0 },
      { latitude: 0, longitude: 1 },
    );
    assertClose(distance, (6371 * Math.PI) / 180);
    assertClose(
      haversineDistanceKm({ latitude: 0, longitude: 0 }, { latitude: 1, longitude: 0 }),
      (6371 * Math.PI) / 180,
    );
  });

  it("simetris terhadap urutan titik", () => {
    const a = { latitude: -8.6985, longitude: 115.2135 };
    const b = { latitude: -8.6893, longitude: 115.2568 };
    assertClose(haversineDistanceKm(a, b), haversineDistanceKm(b, a), 1e-12);
  });

  it("jarak depot ke toko demo masuk akal (0,5-5 km)", () => {
    // Depot Sesetan -> Warung Bu Made (STR-001) sekitar 0,53 km
    assertClose(
      haversineDistanceKm(DEPOT, { latitude: -8.6938, longitude: 115.2142 }),
      0.53,
      0.01,
    );
    // Depot Sesetan -> Warung Dewi Sri (STR-009, Sanur) sekitar 4,87 km
    assertClose(
      haversineDistanceKm(DEPOT, { latitude: -8.6893, longitude: 115.2568 }),
      4.87,
      0.01,
    );
  });

  it("mendukung radius bumi kustom", () => {
    assertClose(
      haversineDistanceKm(
        { latitude: 0, longitude: 0 },
        { latitude: 0, longitude: 1 },
        1,
      ),
      Math.PI / 180,
    );
  });
});

const DEPOT_TEST = { latitude: 0, longitude: 0 };

describe("evaluateRoute", () => {
  it("menghitung jarak tiap leg, leg kembali ke depot, dan total", () => {
    const stops: RouteStopPoint[] = [
      { id: 1, latitude: 0, longitude: 0.01 },
      { id: 2, latitude: 0, longitude: 0.02 },
    ];

    const result = evaluateRoute(DEPOT_TEST, stops);
    // 0,01 derajat di ekuator = 1,1119 km
    const legKm = ((6371 * Math.PI) / 180) * 0.01;

    assert.equal(result.legs.length, 2);
    assert.deepEqual(result.legs.map((leg) => leg.storeId), [1, 2]);
    assertClose(result.legs[0].distanceFromPrevKm, legKm);
    assertClose(result.legs[1].distanceFromPrevKm, legKm);
    assertClose(result.returnToDepotKm, legKm * 2);
    assertClose(
      result.totalDistanceKm,
      result.legs.reduce((sum, leg) => sum + leg.distanceFromPrevKm, 0) +
        result.returnToDepotKm,
    );
    assertClose(result.totalDistanceKm, legKm * 4);
  });

  it("tanpa toko: tidak ada leg dan total 0", () => {
    const result = evaluateRoute(DEPOT_TEST, []);
    assert.deepEqual(result.legs, []);
    assert.equal(result.returnToDepotKm, 0);
    assert.equal(result.totalDistanceKm, 0);
  });
});

describe("nearestNeighborOrder", () => {
  const gridStops: RouteStopPoint[] = [
    { id: 1, latitude: 0, longitude: 0.01 }, // A
    { id: 2, latitude: 0, longitude: 0.02 }, // B
    { id: 3, latitude: 0.02, longitude: 0.02 }, // C
    { id: 4, latitude: 0.02, longitude: 0.01 }, // D
  ];

  it("selalu memilih toko terdekat berikutnya dari posisi saat ini", () => {
    const ordered = nearestNeighborOrder(DEPOT_TEST, gridStops);
    assert.deepEqual(ordered.map((stop) => stop.id), [1, 2, 3, 4]);
  });

  it("tidak mengubah array input", () => {
    const input = [...gridStops];
    nearestNeighborOrder(DEPOT_TEST, input);
    assert.deepEqual(input.map((stop) => stop.id), [1, 2, 3, 4]);
  });

  it("rute optimal lebih pendek daripada rute awal (urutan kode toko)", () => {
    const baselineStops: RouteStopPoint[] = [
      { id: 1, latitude: 0, longitude: 0.01 },
      { id: 3, latitude: 0.02, longitude: 0.02 },
      { id: 2, latitude: 0, longitude: 0.02 },
      { id: 4, latitude: 0.02, longitude: 0.01 },
    ];

    const initial = evaluateRoute(DEPOT_TEST, baselineStops);
    const optimized = evaluateRoute(
      DEPOT_TEST,
      nearestNeighborOrder(DEPOT_TEST, baselineStops),
    );

    assert.ok(optimized.totalDistanceKm < initial.totalDistanceKm);
    assert.deepEqual(
      nearestNeighborOrder(DEPOT_TEST, baselineStops).map((stop) => stop.id),
      [1, 2, 3, 4],
    );

    const savings = calculateRouteSavings(initial.totalDistanceKm, optimized.totalDistanceKm);
    assert.ok(savings.savingsKm > 0);
    assert.ok(savings.savingsPercent > 20 && savings.savingsPercent < 30);
  });

  it("jarak seri dipecah dengan id toko terkecil (deterministik)", () => {
    const stops: RouteStopPoint[] = [
      { id: 5, latitude: 0, longitude: 0.01 },
      { id: 3, latitude: 0, longitude: -0.01 },
    ];
    assert.deepEqual(
      nearestNeighborOrder(DEPOT_TEST, stops).map((stop) => stop.id),
      [3, 5],
    );
  });

  it("menghasilkan urutan yang benar pada deret garis", () => {
    const stops: RouteStopPoint[] = [
      { id: 1, latitude: 0, longitude: 0.03 },
      { id: 2, latitude: 0, longitude: 0.01 },
      { id: 3, latitude: 0, longitude: 0.02 },
    ];
    assert.deepEqual(
      nearestNeighborOrder(DEPOT_TEST, stops).map((stop) => stop.id),
      [2, 3, 1],
    );
  });
});

describe("calculateRouteSavings", () => {
  it("menghitung selisih km dan persentase penghematan", () => {
    assert.deepEqual(calculateRouteSavings(10, 7.5), {
      savingsKm: 2.5,
      savingsPercent: 25,
    });
  });

  it("membulatkan ke 2 desimal", () => {
    assert.deepEqual(calculateRouteSavings(12.34, 9.87), {
      savingsKm: 2.47,
      savingsPercent: 20.02,
    });
  });

  it("jarak awal 0 menghasilkan 0", () => {
    assert.deepEqual(calculateRouteSavings(0, 0), {
      savingsKm: 0,
      savingsPercent: 0,
    });
  });

  it("jujur bila rute optimal justru lebih jauh (nilai negatif)", () => {
    assert.deepEqual(calculateRouteSavings(5, 6), {
      savingsKm: -1,
      savingsPercent: -20,
    });
  });
});

describe("estimateRouteDurationMinutes", () => {
  it("waktu tempuh + waktu layanan per toko", () => {
    // 10 km / 20 km/jam = 30 menit; 3 toko x 15 menit = 45 menit
    assert.equal(estimateRouteDurationMinutes(10, 3), 75);
    assert.equal(estimateRouteDurationMinutes(0, 0), 0);
    assert.equal(estimateRouteDurationMinutes(5, 2), 45);
  });
});

describe("utilitas tanggal", () => {
  it("parseDateOnly menerima YYYY-MM-DD valid sebagai 00.00 UTC", () => {
    assert.equal(parseDateOnly("2026-12-21")?.toISOString(), "2026-12-21T00:00:00.000Z");
    assert.equal(parseDateOnly("2028-02-29")?.toISOString(), "2028-02-29T00:00:00.000Z");
  });

  it("parseDateOnly menolak format atau tanggal yang tidak ada", () => {
    assert.equal(parseDateOnly("2026-02-30"), null);
    assert.equal(parseDateOnly("2026-02-29"), null); // 2026 bukan tahun kabisat
    assert.equal(parseDateOnly("2026-13-01"), null);
    assert.equal(parseDateOnly("21-12-2026"), null);
    assert.equal(parseDateOnly("2026-12-21T00:00:00Z"), null);
    assert.equal(parseDateOnly(""), null);
  });

  it("toDateOnlyString mengembalikan komponen UTC YYYY-MM-DD", () => {
    assert.equal(toDateOnlyString(new Date("2026-12-21T00:00:00.000Z")), "2026-12-21");
    assert.equal(toDateOnlyString(parseDateOnly("2026-12-31")!), "2026-12-31");
  });

  it("getTodayDateInTimeZone mengikuti zona Asia/Makassar (WITA, UTC+8)", () => {
    // 21 Des 2026 23.59 WITA
    assert.equal(
      toDateOnlyString(getTodayDateInTimeZone("Asia/Makassar", new Date("2026-12-21T15:59:00Z"))),
      "2026-12-21",
    );
    // 22 Des 2026 01.30 WITA (masih 21 Des di UTC)
    assert.equal(
      toDateOnlyString(getTodayDateInTimeZone("Asia/Makassar", new Date("2026-12-21T17:30:00Z"))),
      "2026-12-22",
    );
  });
});
