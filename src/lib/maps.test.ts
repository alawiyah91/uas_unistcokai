import assert from "node:assert/strict";
import { describe, it } from "node:test";

import {
  GOOGLE_MAPS_DIR_BASE,
  GOOGLE_MAPS_SEARCH_BASE,
  buildGoogleMapsUrl,
} from "./maps";

describe("buildGoogleMapsUrl", () => {
  it("memakai URL navigasi (dir) bila koordinat tersedia", () => {
    assert.equal(
      buildGoogleMapsUrl({
        latitude: -8.7012,
        longitude: 115.2168,
        address: "Jl. Raya Sesetan No. 310, Sesetan",
      }),
      `${GOOGLE_MAPS_DIR_BASE}-8.7012,115.2168`,
    );
    assert.equal(
      buildGoogleMapsUrl({ latitude: -8.7012, longitude: 115.2168 }),
      "https://www.google.com/maps/dir/?api=1&destination=-8.7012,115.2168",
    );
  });

  it("tetap memakai koordinat 0 (nol) sebagai nilai valid", () => {
    assert.equal(
      buildGoogleMapsUrl({ latitude: 0, longitude: 0, address: "Suatu tempat" }),
      `${GOOGLE_MAPS_DIR_BASE}0,0`,
    );
  });

  it("memakai URL pencarian alamat yang di-encode bila koordinat tidak ada", () => {
    const address = "Jl. Raya Sesetan No. 310, Sesetan, Denpasar Selatan, Bali 80223";
    assert.equal(
      buildGoogleMapsUrl({ latitude: null, longitude: null, address }),
      `${GOOGLE_MAPS_SEARCH_BASE}${encodeURIComponent(address)}`,
    );
    assert.ok(
      buildGoogleMapsUrl({ address }).endsWith(
        "query=Jl.%20Raya%20Sesetan%20No.%20310%2C%20Sesetan%2C%20Denpasar%20Selatan%2C%20Bali%2080223",
      ),
    );
  });

  it("fallback ke alamat bila hanya satu koordinat yang tersedia", () => {
    const address = "Jl. Tukad Badung No. 27, Renon";
    assert.equal(
      buildGoogleMapsUrl({ latitude: -8.6812, address }),
      `${GOOGLE_MAPS_SEARCH_BASE}${encodeURIComponent(address)}`,
    );
    assert.equal(
      buildGoogleMapsUrl({ longitude: 115.2238, address }),
      `${GOOGLE_MAPS_SEARCH_BASE}${encodeURIComponent(address)}`,
    );
  });

  it("fallback ke alamat bila koordinat tidak valid (NaN atau di luar rentang)", () => {
    const address = "Jl. Danau Tamblingan No. 76, Sanur";
    const expected = `${GOOGLE_MAPS_SEARCH_BASE}${encodeURIComponent(address)}`;

    assert.equal(
      buildGoogleMapsUrl({ latitude: Number.NaN, longitude: 115.2568, address }),
      expected,
    );
    assert.equal(
      buildGoogleMapsUrl({ latitude: -8.6893, longitude: 200, address }),
      expected,
    );
    assert.equal(
      buildGoogleMapsUrl({ latitude: 95, longitude: 115.2568, address }),
      expected,
    );
  });

  it("memangkas spasi alamat dan aman untuk alamat kosong", () => {
    assert.equal(
      buildGoogleMapsUrl({ address: "  Jl. Melati No. 1 & 2  " }),
      `${GOOGLE_MAPS_SEARCH_BASE}${encodeURIComponent("Jl. Melati No. 1 & 2")}`,
    );
    assert.equal(buildGoogleMapsUrl({}), `${GOOGLE_MAPS_SEARCH_BASE}`);
    assert.equal(buildGoogleMapsUrl({ address: null }), `${GOOGLE_MAPS_SEARCH_BASE}`);
  });
});
