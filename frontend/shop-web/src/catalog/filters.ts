export const sortLabels = {
  Newest: "Сначала новые",
  PriceAsc: "Сначала дешевле",
  PriceDesc: "Сначала дороже",
  NameAsc: "По названию",
} as const;

export type Sort = keyof typeof sortLabels;
export const defaultPageSize = 20;
const maxPage = 2_147_483_647;
const maxDecimal = Number("79228162514264337593543950335");

export interface Filters {
  category: string;
  minPrice: string;
  maxPrice: string;
  inStock: boolean;
  sort: Sort;
  page: number;
  pageSize: number;
}

function readInt(value: string | null, fallback: number, max: number) {
  if (!value || !/^\d+$/.test(value)) return fallback;
  const number = Number(value);
  return number >= 1 && number <= max ? number : fallback;
}

export function readFilters(params: URLSearchParams): Filters {
  const sort = params.get("sort") || "";
  const pageSize = readInt(params.get("pageSize"), defaultPageSize, 100);
  return {
    category: params.get("category") ?? "",
    minPrice: params.get("minPrice") ?? "",
    maxPrice: params.get("maxPrice") ?? "",
    inStock: params.get("inStock")?.toLowerCase() === "true",
    sort: Object.hasOwn(sortLabels, sort) ? (sort as Sort) : "Newest",
    page: readInt(params.get("page"), 1, Math.min(maxPage, Math.floor(maxPage / pageSize) + 1)),
    pageSize,
  };
}

export function readPrice(value: string) {
  return value.trim().replace(",", ".");
}

export function priceError(min: string, max: string) {
  const prices = [min, max].filter(Boolean).map(readPrice);
  if (prices.some((price) => !/^\d+(?:\.\d+)?$/.test(price) || Number(price) > maxDecimal)) {
    return "Введите цену от 0, например 1500 или 1500,50.";
  }
  if (min && max && Number(readPrice(min)) > Number(readPrice(max))) {
    return "Минимальная цена должна быть меньше или равна максимальной.";
  }
}

export function filterParams(filters: Filters) {
  const params = new URLSearchParams();
  if (filters.category) params.set("category", filters.category);
  if (filters.minPrice) params.set("minPrice", readPrice(filters.minPrice));
  if (filters.maxPrice) params.set("maxPrice", readPrice(filters.maxPrice));
  if (filters.inStock) params.set("inStock", "true");
  if (filters.sort !== "Newest") params.set("sort", filters.sort);
  if (filters.page > 1) params.set("page", String(filters.page));
  if (filters.pageSize !== defaultPageSize) params.set("pageSize", String(filters.pageSize));
  return params;
}

export function categoryLink(slug: string) {
  return "/catalog?" + new URLSearchParams({ category: slug });
}
