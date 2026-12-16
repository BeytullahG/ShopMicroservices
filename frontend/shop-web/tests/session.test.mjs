import test from "node:test";
import assert from "node:assert/strict";
import { ApiError, createApiClient } from "../src/api/client.ts";

const json = (body, status = 200) => Response.json(body, { status });
const token = (accessToken) => ({ accessToken, expiresAt: "2030-01-01" });
const credentials = { email: "buyer@example.test", password: "example1" };

test("overlapping and late 401 responses share a single refresh", async () => {
  let refreshes = 0;
  let oldRequests = 0;
  let newRequests = 0;
  let releaseRefresh;
  let releaseLate;
  let markStarted;
  const refreshGate = new Promise((resolve) => {
    releaseRefresh = resolve;
  });
  const lateGate = new Promise((resolve) => {
    releaseLate = resolve;
  });
  const started = new Promise((resolve) => {
    markStarted = resolve;
  });

  const api = createApiClient("/api", async (path, options) => {
    assert.equal(options.credentials, "include");
    if (path.endsWith("/login")) return json(token("old"));
    if (path.endsWith("/refresh")) {
      refreshes++;
      markStarted();
      await refreshGate;
      return json(token("new"));
    }
    const authorization = options.headers.get("Authorization");
    if (authorization === "Bearer old") {
      if (++oldRequests === 3) await lateGate;
      return json({}, 401);
    }
    assert.equal(authorization, "Bearer new");
    newRequests++;
    return json([{ type: "email", value: credentials.email }]);
  });

  await api.login(credentials);
  const first = api.me();
  const second = api.me();
  const third = api.me();
  await started;
  releaseRefresh();
  await Promise.all([first, second]);
  releaseLate();
  await third;
  assert.equal(refreshes, 1);
  assert.equal(newRequests, 3);
});

test("a login error and a rejected refresh do not trigger another refresh", async () => {
  const calls = [];
  const api = createApiClient("/api", async (path) => {
    calls.push(path);
    return json({}, 401);
  });
  await assert.rejects(
    api.login(credentials),
    (error) => error instanceof ApiError && error.status === 401,
  );
  assert.equal(await api.refresh(), null);
  assert.deepEqual(calls, ["/api/identity/auth/login", "/api/identity/auth/refresh"]);
});

test("logout waits for rotation and clears the in-memory token", async () => {
  const calls = [];
  let releaseRefresh;
  const gate = new Promise((resolve) => {
    releaseRefresh = resolve;
  });
  const api = createApiClient("/api", async (path, options) => {
    assert.equal(options.credentials, "include");
    const action = path.split("/").at(-1);
    calls.push(action);
    if (action === "refresh") {
      await gate;
      calls.push("cookie-rotated");
      return json(token("fresh"));
    }
    return new Response(null, { status: 204 });
  });

  const restoring = api.refresh();
  const leaving = api.logout();
  releaseRefresh();
  assert.equal(await restoring, null);
  await leaving;
  await assert.rejects(api.me(), ApiError);
  assert.deepEqual(calls, ["refresh", "cookie-rotated", "logout"]);
});

test("Catalog image links use the same Gateway as API requests", () => {
  const api = createApiClient("https://shop.example.test/api/");
  const expected = "https://shop.example.test/api/catalog/images/a-md.webp";
  assert.equal(api.imageUrl("/images/a-md.webp"), expected);
  assert.equal(api.imageUrl("/api/catalog/images/a-md.webp"), expected);
  assert.equal(api.imageUrl("http://catalog:8080/images/a-md.webp"), expected);
});

test("admin writes preserve the request method and multipart data after refreshing", async () => {
  const photo = new FormData();
  photo.append("file", new Blob(["photo"], { type: "image/webp" }), "photo.webp");
  let uploads = 0;
  const api = createApiClient("/api", async (path, options) => {
    if (path.endsWith("/login")) return json(token("expired"));
    if (path.endsWith("/refresh")) return json(token("active"));
    assert.equal(path, "/api/catalog/products/item/images");
    assert.equal(options.method, "POST");
    assert.equal(options.credentials, "omit");
    assert.equal(options.headers.has("Content-Type"), false);
    assert.equal(options.body.get("file").name, "photo.webp");
    assert.equal(
      options.headers.get("Authorization"),
      uploads ? "Bearer active" : "Bearer expired",
    );
    return ++uploads === 1 ? json({}, 401) : json({ id: "image" }, 201);
  });
  await api.login(credentials);
  assert.deepEqual(
    await api.protectedRequest("/catalog/products/item/images", { method: "POST", body: photo }),
    { id: "image" },
  );
  assert.equal(uploads, 2);
});

test("catalog reads allow cookies on the storefront origin", async () => {
  const calls = [];
  const api = createApiClient("/api", async (path, options) => {
    calls.push(path);
    assert.equal(options.credentials, "same-origin");
    return json([]);
  });

  await api.categories();
  await api.products("pageSize=8");
  assert.deepEqual(calls, ["/api/catalog/categories", "/api/catalog/products?pageSize=8"]);
});
