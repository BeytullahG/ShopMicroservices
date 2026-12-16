import { createApiClient } from "./client";

export const api = createApiClient(import.meta.env.VITE_API_URL || "/api");
