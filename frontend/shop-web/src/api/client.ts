import type {
  Category,
  Claim,
  Credentials,
  ProductDetails,
  ProductPage,
  TokenResponse,
} from "./contracts";

const authPath = "/identity/auth";

export class ApiError extends Error {
  readonly status: number;
  readonly fields: Record<string, string[]>;

  constructor(status: number, fields: Record<string, string[]> = {}) {
    super(`HTTP ${status}`);
    this.status = status;
    this.fields = fields;
  }
}

export function createApiClient(
  base: string,
  fetcher: typeof fetch = globalThis.fetch.bind(globalThis),
) {
  const baseUrl = base.replace(/\/+$/, "");
  let accessToken: string | null = null;
  let generation = 0;
  let refreshInFlight: Promise<string | null> | null = null;
  let changingSession = false;
  const expiredListeners = new Set<() => void>();

  async function request<T>(path: string, options: RequestInit = {}, token?: string) {
    const headers = new Headers(options.headers);
    headers.set("Accept", "application/json");
    if (options.body && !(options.body instanceof FormData))
      headers.set("Content-Type", "application/json");
    if (token) headers.set("Authorization", `Bearer ${token}`);

    const response = await fetcher(baseUrl + path, {
      ...options,
      headers,
      credentials: path.startsWith(authPath + "/")
        ? "include"
        : (options.method ?? "GET") === "GET"
          ? "same-origin"
          : "omit",
    });

    if (!response.ok) {
      const problem = (await response.json().catch(() => undefined)) as
        | { errors?: Record<string, string[]> }
        | undefined;
      throw new ApiError(response.status, problem?.errors);
    }

    return (response.status === 204 ? undefined : await response.json()) as T;
  }

  function expire() {
    accessToken = null;
    expiredListeners.forEach((listener) => listener());
  }

  function refresh(): Promise<string | null> {
    if (changingSession) return Promise.resolve(null);
    if (refreshInFlight) return refreshInFlight;
    const started = generation;
    refreshInFlight = withCookieLock(() =>
      request<TokenResponse>(authPath + "/refresh", { method: "POST" }),
    )
      .then(({ accessToken: next }) => {
        if (started !== generation) return null;
        accessToken = next;
        return next;
      })
      .catch((error: unknown) => {
        if (!(error instanceof ApiError) || error.status !== 401) throw error;
        if (started === generation) expire();
        return null;
      })
      .finally(() => {
        refreshInFlight = null;
      });
    return refreshInFlight;
  }

  async function protectedRequest<T>(path: string, options: RequestInit = {}) {
    const sentToken = accessToken;
    const sentGeneration = generation;
    if (!sentToken || changingSession) throw new ApiError(401);

    try {
      return await request<T>(path, options, sentToken);
    } catch (error) {
      if (!(error instanceof ApiError) || error.status !== 401 || sentGeneration !== generation)
        throw error;
      // A late 401 may arrive after another request already rotated the token.
      const currentToken = accessToken !== sentToken ? accessToken : await refresh();
      if (!currentToken || sentGeneration !== generation) throw error;

      try {
        return await request<T>(path, options, currentToken);
      } catch (retryError) {
        if (
          retryError instanceof ApiError &&
          retryError.status === 401 &&
          sentGeneration === generation &&
          accessToken === currentToken
        )
          expire();
        throw retryError;
      }
    }
  }

  async function changeSession<T>(operation: () => Promise<T>) {
    if (changingSession) throw new Error("Session update already in progress");
    changingSession = true;
    generation++;
    try {
      // Let any pending Set-Cookie arrive before sending login or logout.
      await refreshInFlight?.catch(() => undefined);
      return await withCookieLock(operation);
    } finally {
      changingSession = false;
    }
  }

  return {
    protectedRequest,
    categories: (signal?: AbortSignal) => request<Category[]>("/catalog/categories", { signal }),
    products: (params: string, signal?: AbortSignal) =>
      request<ProductPage>(`/catalog/products?${params}`, { signal }),
    product: (slug: string, signal?: AbortSignal) =>
      request<ProductDetails>(`/catalog/products/${encodeURIComponent(slug)}`, { signal }),
    imageUrl: (path: string) => {
      const source = new URL(path, "http://catalog");
      const localPath = source.pathname.replace(/^\/api\/catalog(?=\/)/, "");
      return baseUrl + "/catalog" + localPath + source.search;
    },
    register: (credentials: Credentials) =>
      request<{ id: string; email: string }>(authPath + "/register", {
        method: "POST",
        body: JSON.stringify(credentials),
      }),
    login: (credentials: Credentials) =>
      changeSession(async () => {
        const token = await request<TokenResponse>(authPath + "/login", {
          method: "POST",
          body: JSON.stringify(credentials),
        });
        accessToken = token.accessToken;
      }),
    refresh,
    me: (signal?: AbortSignal) => protectedRequest<Claim[]>(authPath + "/me", { signal }),
    logout: () =>
      changeSession(async () => {
        try {
          await request<void>(authPath + "/logout", { method: "POST" });
        } finally {
          expire();
        }
      }),
    onExpired(listener: () => void) {
      expiredListeners.add(listener);
      return () => {
        expiredListeners.delete(listener);
      };
    },
  };
}

async function withCookieLock<T>(operation: () => Promise<T>): Promise<T> {
  const locks = globalThis.navigator?.locks;
  return locks ? await locks.request("shop-web-identity-cookie", operation) : operation();
}
