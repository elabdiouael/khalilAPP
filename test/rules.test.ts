import assert from "node:assert/strict";
import { test } from "node:test";
import { LIMITS, addMonths, expiryIsValid, fitSize } from "../lib/rules.ts";

test("every input size lands inside the limits", () => {
  for (const w of [1, 50, 399, 400, 777, 1200, 1201, 4032, 12000])
    for (const h of [1, 50, 399, 400, 777, 2000, 2001, 3024, 12000]) {
      const f = fitSize(w, h);
      assert.ok(f.width >= LIMITS.minWidth && f.width <= LIMITS.maxWidth, `${w}x${h} width ${f.width}`);
      assert.ok(f.height >= LIMITS.minHeight && f.height <= LIMITS.maxHeight, `${w}x${h} height ${f.height}`);
      assert.ok(f.drawWidth <= f.width && f.drawHeight <= f.height);
    }
});

test("a phone photo shrinks, keeps proportions and gets no padding", () => {
  assert.deepEqual(fitSize(4032, 3024), {
    width: 1200, height: 900, drawWidth: 1200, drawHeight: 900, upscaled: false, padded: false,
  });
});

test("a size already in range is untouched", () => {
  const f = fitSize(900, 640);
  assert.deepEqual([f.width, f.height, f.upscaled, f.padded], [900, 640, false, false]);
});

test("extreme shapes are padded, never stretched", () => {
  const f = fitSize(4000, 500);
  assert.deepEqual([f.drawWidth, f.drawHeight, f.width, f.height], [1200, 150, 1200, 400]);
});

test("six month rule, including short months", () => {
  assert.equal(addMonths("2026-08-31", 6), "2027-02-28");
  assert.equal(expiryIsValid("2027-02-28", "2026-08-31"), true);
  assert.equal(expiryIsValid("2027-02-27", "2026-08-31"), false);
});
