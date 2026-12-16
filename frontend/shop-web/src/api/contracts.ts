export interface Category {
  id: string;
  name: string;
  slug: string;
  children?: Category[];
}

export interface ProductListItem {
  id: string;
  name: string;
  slug: string;
  price: number;
  inStock: boolean;
  categorySlug: string;
  mainImageUrl: string | null;
}

export interface ProductImage {
  id: string;
  smallUrl: string;
  mediumUrl: string;
  largeUrl: string;
}

export interface ProductDetails {
  id: string;
  name: string;
  slug: string;
  description: string;
  price: number;
  inStock: boolean;
  categoryName: string;
  categorySlug: string;
  images: ProductImage[];
}

export interface ProductPage {
  items: ProductListItem[];
  page: number;
  pageSize: number;
  total: number;
  totalPages: number;
}

export interface Credentials {
  email: string;
  password: string;
}

export interface TokenResponse {
  accessToken: string;
  expiresAt: string;
}

export interface Claim {
  type: string;
  value: string;
}
