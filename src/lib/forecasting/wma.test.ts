import assert from "node:assert/strict";
import { describe, it } from "node:test";

import { getPriorityLevel } from "../constants";
import {
  backtestLastWeek,
  calculateRecommendedRestock,
  meanAbsoluteError,
  roundTo,
  weightedMovingAverage,
} from "./wma";

function assertClose(actual: number | null, expected: number, epsilon = 1e-6) {
  assert.notEqual(actual, null);
  assert.ok(
    Math.abs((actual as number) - expected) < epsilon,
    `expected ${expected}, got ${actual}`,
  );
}

describe("weightedMovingAverage", () => {
  it("memberi bobot terbesar pada data terbaru (default 8..1)", () => {
    // (8*30 + 7*20 + 6*10) / 21 = 440/21
    assertClose(weightedMovingAverage([10, 20, 30]), 440 / 21);
  });

  it("hanya memakai `window` data terakhir", () => {
    // 8 data terakhir dari 1..10 adalah 3..10, bobot 8..1
    // (8*10 + 7*9 + 6*8 + 5*7 + 4*6 + 3*5 + 2*4 + 1*3) / 36 = 276/36
    assertClose(weightedMovingAverage([1, 2, 3, 4, 5, 6, 7, 8, 9, 10]), 276 / 36);
  });

  it("menormalisasi bobot saat histori lebih pendek dari window", () => {
    assertClose(weightedMovingAverage([10, 20]), (8 * 20 + 7 * 10) / 15);
  });

  it("mendukung bobot kustom", () => {
    assertClose(weightedMovingAverage([10, 20, 30], { weights: [1, 1] }), 25);
  });

  it("mengembalikan null untuk input kosong atau tidak valid", () => {
    assert.equal(weightedMovingAverage([]), null);
    assert.equal(weightedMovingAverage([10, 20], { window: 0 }), null);
    assert.equal(weightedMovingAverage([10, 20], { weights: [] }), null);
    assert.equal(weightedMovingAverage([10, 20], { weights: [1, -1] }), null);
  });

  it("nilai konstan menghasilkan nilai yang sama", () => {
    assertClose(weightedMovingAverage([15, 15, 15, 15]), 15);
  });
});

describe("backtestLastWeek", () => {
  it("memprediksi minggu terakhir hanya dari minggu-minggu sebelumnya", () => {
    const result = backtestLastWeek([10, 20, 30, 40]);

    assert.ok(result);
    assertClose(result.predicted, 440 / 21);
    assert.equal(result.actual, 40);
    assertClose(result.absoluteError, Math.abs(440 / 21 - 40));
  });

  it("mengembalikan null bila data kurang dari 2 minggu", () => {
    assert.equal(backtestLastWeek([]), null);
    assert.equal(backtestLastWeek([10]), null);
  });
});

describe("meanAbsoluteError", () => {
  it("menghitung rata-rata galat absolut", () => {
    assert.equal(meanAbsoluteError([1, 2, 3]), 2);
    assertClose(meanAbsoluteError([0.4, 0.2]), 0.3);
  });

  it("mengembalikan null tanpa sampel", () => {
    assert.equal(meanAbsoluteError([]), null);
  });
});

describe("calculateRecommendedRestock", () => {
  it("menjumlahkan prediksi + safety stock lalu dikurangi stok saat ini", () => {
    assert.equal(
      calculateRecommendedRestock({
        predictedDemand: 20.95,
        safetyStock: 8,
        currentStock: 5,
      }),
      23.95,
    );
  });

  it("tidak pernah negatif bila stok berlebih", () => {
    assert.equal(
      calculateRecommendedRestock({
        predictedDemand: 10,
        safetyStock: 4,
        currentStock: 50,
      }),
      0,
    );
  });

  it("membulatkan hasil ke 2 desimal", () => {
    assert.equal(
      calculateRecommendedRestock({
        predictedDemand: 10.126,
        safetyStock: 2,
        currentStock: 3,
      }),
      9.13,
    );
  });
});

describe("getPriorityLevel (ambang PRD 4.1)", () => {
  it("tinggi bila stok <= 20% prediksi", () => {
    assert.equal(getPriorityLevel(2, 10), "tinggi"); // tepat 20%
    assert.equal(getPriorityLevel(0, 10), "tinggi");
  });

  it("sedang bila stok 21% - 50% prediksi", () => {
    assert.equal(getPriorityLevel(2.1, 10), "sedang");
    assert.equal(getPriorityLevel(5, 10), "sedang"); // tepat 50%
  });

  it("rendah bila stok > 50% prediksi", () => {
    assert.equal(getPriorityLevel(5.1, 10), "rendah");
  });
});

describe("roundTo", () => {
  it("membulatkan ke jumlah desimal yang diminta", () => {
    assert.equal(roundTo(20.952380952, 2), 20.95);
    assert.equal(roundTo(19.047619048, 2), 19.05);
    assert.equal(roundTo(1.005, 2), 1.01);
  });
});
