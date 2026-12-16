import { useState } from "react";
import { Link } from "react-router-dom";
import { api } from "../api";
import type { ProductListItem } from "../api/contracts";
import { Icon } from "../ui/Icon";

const rubles = new Intl.NumberFormat("ru-RU", {
  style: "currency",
  currency: "RUB",
  minimumFractionDigits: 0,
  maximumFractionDigits: 2,
});

export const formatPrice = (price: number) => rubles.format(price);

export function Stock({ available }: { available: boolean }) {
  return (
    <span className={available ? "stock available" : "stock"}>
      {available ? "В наличии" : "Нет в наличии"}
    </span>
  );
}

export function ProductPhoto({
  path,
  name,
  eager = false,
}: {
  path?: string | null;
  name: string;
  eager?: boolean;
}) {
  const [failed, setFailed] = useState<string>();
  if (!path || failed === path) {
    return (
      <div className="photo missing-photo">
        <Icon name="image" />
        <span>Нет фото</span>
      </div>
    );
  }
  return (
    <div className="photo">
      <img
        src={api.imageUrl(path)}
        alt={name}
        loading={eager ? "eager" : "lazy"}
        onError={() => setFailed(path)}
      />
    </div>
  );
}

export function ProductGrid({
  products,
  categoryNames,
  from,
}: {
  products: ProductListItem[];
  categoryNames: Map<string, string>;
  from?: string;
}) {
  return (
    <div className="product-grid">
      {products.map((product) => (
        <article className="product-card" key={product.id}>
          <ProductPhoto path={product.mainImageUrl} name="" />
          <div className="product-card-body">
            {categoryNames.get(product.categorySlug) && (
              <p className="muted small">{categoryNames.get(product.categorySlug)}</p>
            )}
            <h3>
              <Link
                to={"/products/" + encodeURIComponent(product.slug)}
                state={from ? { catalog: from } : undefined}
              >
                {product.name}
              </Link>
            </h3>
            <p className="card-price">{formatPrice(product.price)}</p>
            <Stock available={product.inStock} />
            <span className="product-arrow">
              <Icon name="arrow" />
            </span>
          </div>
        </article>
      ))}
    </div>
  );
}
