import assert from "node:assert/strict";
import { describe, it } from "node:test";

import { getCalendarFeatures, isHolidayWeek } from "./features";
import {
  FEATURE_NAMES,
  buildFeatureVector,
  computeRegressionMetrics,
  fitLinearRegression,
  predictLinear,
  predictRandomForest,
  trainRandomForest,
  type TrainingSample,
} from "./random-forest";

/** Deret sintetis: y = 10 + 0,5·t + noise kecil, dengan 2 fitur. */
function makeLinearSamples(count: number): TrainingSample[] {
  return Array.from({ length: count }, (_, t) => ({
    x: [t, t * 0.5],
    y: 10 + 0.5 * t,
  }));
}

describe("buildFeatureVector", () => {
  it("menghasilkan jumlah fitur sesuai FEATURE_NAMES dan lag terbaru di posisi pertama", () => {
    const vector = buildFeatureVector([12, 14, 16], "2026-12-20T00:00:00.000Z", 12);
    assert.equal(vector.length, FEATURE_NAMES.length);
    assert.equal(vector[0], 16); // lag1 = data terbaru
    assert.equal(vector[1], 14);
    assert.equal(vector[2], 12);
    assert.equal(vector[3], 14); // rata-rata 3 minggu terakhir
    assert.equal(vector[4], 1.2); // tren = 12/10
  });

  it("mengisi lag yang kurang dengan nilai tertua", () => {
    const vector = buildFeatureVector([20, 22], "2026-12-20T00:00:00.000Z", 5);
    assert.equal(vector[0], 22);
    assert.equal(vector[1], 20);
    assert.equal(vector[2], 20);
  });
});

describe("fitur kalender musiman", () => {
  it("menandai pekan hari raya (Natal–Tahun Baru, Idul Fitri, HUT RI)", () => {
    assert.equal(isHolidayWeek("2026-12-20T00:00:00.000Z"), true);
    assert.equal(isHolidayWeek("2026-12-30T00:00:00.000Z"), true);
    assert.equal(isHolidayWeek("2026-08-16T00:00:00.000Z"), true);
    assert.equal(isHolidayWeek("2026-03-22T00:00:00.000Z"), true);
    assert.equal(isHolidayWeek("2026-10-18T00:00:00.000Z"), false);
  });

  it("menandai awal bulan (tgl <= 10) dan akhir bulan (tgl >= 23)", () => {
    const early = getCalendarFeatures("2026-11-08T00:00:00.000Z");
    assert.equal(early.isEarlyMonth, 1);
    assert.equal(early.isEndMonth, 0);

    const late = getCalendarFeatures("2026-11-29T00:00:00.000Z");
    assert.equal(late.isEndMonth, 1);
    assert.equal(late.isEarlyMonth, 0);
  });
});

describe("Random Forest Regressor", () => {
  it("mempelajari pola linear sederhana dan menghasilkan prediksi mendekati target", () => {
    const samples = makeLinearSamples(80);
    const forest = trainRandomForest(samples, {
      trees: 8,
      maxDepth: 4,
      minSamplesLeaf: 4,
      featureSubset: 2,
      seed: 42,
    });

    // Ekstrapolasi di dalam rentang data latih: t = 40 → 30.
    const prediction = predictRandomForest(forest, [40, 20]);
    assert.ok(
      Math.abs(prediction - 30) < 3,
      `prediksi ${prediction} seharusnya mendekati 30`,
    );
  });

  it("deterministik: seed sama → prediksi sama", () => {
    const samples = makeLinearSamples(40);
    const options = { trees: 5, maxDepth: 3, minSamplesLeaf: 4, featureSubset: 2, seed: 7 };
    const a = trainRandomForest(samples, options);
    const b = trainRandomForest(samples, options);
    assert.equal(predictRandomForest(a, [20, 10]), predictRandomForest(b, [20, 10]));
  });

  it("mengembalikan nilai konstan untuk target konstan", () => {
    const samples = Array.from({ length: 20 }, () => ({ x: [1, 2], y: 15 }));
    const forest = trainRandomForest(samples, { trees: 3, featureSubset: 2 });
    assert.equal(predictRandomForest(forest, [1, 2]), 15);
  });
});

describe("Linear Regression (baseline)", () => {
  it("mencocokkan garis y = 2 + 3x dengan tepat", () => {
    const model = fitLinearRegression([
      { x: 0, y: 2 },
      { x: 1, y: 5 },
      { x: 2, y: 8 },
      { x: 3, y: 11 },
    ]);
    assert.ok(Math.abs(model.slope - 3) < 1e-9);
    assert.ok(Math.abs(model.intercept - 2) < 1e-9);
    assert.ok(Math.abs(predictLinear(model, 10) - 32) < 1e-9);
  });

  it("menangani satu titik tanpa galat pembagian nol", () => {
    const model = fitLinearRegression([{ x: 5, y: 12 }]);
    assert.equal(model.slope, 0);
    assert.equal(predictLinear(model, 99), 12);
  });
});

describe("computeRegressionMetrics (MAE, RMSE, MAPE)", () => {
  it("menghitung ketiga metrik dengan benar", () => {
    const metrics = computeRegressionMetrics([10, 20, 40], [12, 18, 36]);
    // |galat| = 2, 2, 4 → MAE 2,67; RMSE 2,83; MAPE (20% + 10% + 10%)/3 = 13,33%
    assert.ok(Math.abs((metrics.mae ?? 0) - 8 / 3) < 1e-9);
    assert.ok(Math.abs((metrics.rmse ?? 0) - Math.sqrt(24 / 3)) < 1e-9);
    assert.ok(Math.abs((metrics.mape ?? 0) - 40 / 3) < 1e-9);
    assert.equal(metrics.samples, 3);
  });

  it("mengabaikan aktual 0 pada perhitungan MAPE", () => {
    const metrics = computeRegressionMetrics([0, 10], [1, 12]);
    assert.equal(metrics.mae, 1.5);
    assert.equal(metrics.mape, 20);
  });

  it("mengembalikan null untuk input kosong", () => {
    const metrics = computeRegressionMetrics([], []);
    assert.equal(metrics.mae, null);
    assert.equal(metrics.rmse, null);
    assert.equal(metrics.mape, null);
  });
});
