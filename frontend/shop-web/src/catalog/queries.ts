import { queryOptions } from "@tanstack/react-query";
import { api } from "../api";
import type { Category } from "../api/contracts";

export const categoriesQuery = queryOptions({
  queryKey: ["catalog", "categories"],
  queryFn: ({ signal }) => api.categories(signal),
});

export function productsQuery(params: string) {
  return queryOptions({
    queryKey: ["catalog", "products", params],
    queryFn: ({ signal }) => api.products(params, signal),
  });
}

export function productQuery(slug: string) {
  return queryOptions({
    queryKey: ["catalog", "product", slug],
    queryFn: ({ signal }) => api.product(slug, signal),
  });
}

export function flattenCategories(
  categories: Category[],
  depth = 0,
): Array<Category & { depth: number }> {
  return categories.flatMap((category) => [
    { ...category, depth },
    ...flattenCategories(category.children ?? [], depth + 1),
  ]);
}
