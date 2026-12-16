import test from "node:test";
import assert from "node:assert/strict";
import { filterParams, priceError, readFilters } from "../src/catalog/filters.ts";

test("shared catalog links preserve selection, sorting and pagination", () => {
  const params = new URLSearchParams(
    "category=naushniki&minPrice=2200,50&maxPrice=5000&inStock=true&sort=PriceDesc&page=2&pageSize=40",
  );
  const filters = readFilters(params);
  const encoded = filterParams(filters);
  assert.equal(encoded.get("minPrice"), "2200.50");
  assert.deepEqual(readFilters(encoded), { ...filters, minPrice: "2200.50" });
});

test("price validation and pagination follow the API contract", () => {
  assert.ok(priceError("100", "99"));
  assert.ok(priceError("-2", ""));
  assert.equal(priceError("0", "0,01"), undefined);
  const filters = readFilters(new URLSearchParams("page=-2&pageSize=101&sort=unknown"));
  assert.equal(filters.page, 1);
  assert.equal(filters.pageSize, 20);
  assert.equal(filters.sort, "Newest");
});
