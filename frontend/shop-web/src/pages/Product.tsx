import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { Link, useLocation, useParams } from "react-router-dom";
import { ApiError } from "../api/client";
import type { ProductDetails } from "../api/contracts";
import { categoryLink } from "../catalog/filters";
import { formatPrice, ProductPhoto, Stock } from "../catalog/Products";
import { productQuery } from "../catalog/queries";
import { ApiFailure } from "../ui/Feedback";
import { Icon } from "../ui/Icon";
import { Share } from "../ui/Share";
import { NotFound } from "./Simple";

function Gallery({ product }: { product: ProductDetails }) {
  const [selected, setSelected] = useState(0);
  const count = product.images.length;
  const current = selected < count ? selected : 0;
  const image = product.images[current];

  function move(direction: -1 | 1) {
    if (count < 2) return;
    setSelected((previous) => ((previous < count ? previous : 0) + direction + count) % count);
  }

  return (
    <div
      className="gallery"
      role="group"
      aria-label="Фотографии товара"
      onKeyDown={(event) => {
        if (count < 2 || (event.key !== "ArrowLeft" && event.key !== "ArrowRight")) return;
        event.preventDefault();
        move(event.key === "ArrowRight" ? 1 : -1);
      }}
    >
      <div className="gallery-stage">
        <ProductPhoto path={image?.largeUrl} name={product.name} eager />
        {count > 1 && (
          <>
            <button
              type="button"
              className="gallery-edge gallery-edge--previous"
              aria-label="Предыдущая фотография"
              onClick={() => move(-1)}
            >
              <span>
                <Icon name="back" />
              </span>
            </button>
            <button
              type="button"
              className="gallery-edge gallery-edge--next"
              aria-label="Следующая фотография"
              onClick={() => move(1)}
            >
              <span>
                <Icon name="arrow" />
              </span>
            </button>
            <span className="gallery-photo-number" aria-live="polite">
              {current + 1} / {count}
            </span>
          </>
        )}
      </div>
      {count > 1 && (
        <div className="thumbnails" role="group" aria-label="Выбор фотографии">
          {product.images.map((item, index) => (
            <button
              key={item.id}
              type="button"
              aria-pressed={index === current}
              aria-label={`Фотография ${index + 1}`}
              onClick={() => setSelected(index)}
            >
              <ProductPhoto path={item.smallUrl} name="" />
            </button>
          ))}
        </div>
      )}
    </div>
  );
}

export function Product() {
  const { slug = "" } = useParams();
  const { state } = useLocation();
  const from =
    typeof state?.catalog === "string" && state.catalog.startsWith("/catalog?")
      ? state.catalog
      : "/catalog";
  const product = useQuery(productQuery(slug));

  if (product.isPending)
    return <div className="skeleton detail-skeleton" role="status" aria-label="Загружаем товар" />;
  if (product.isError) {
    if (product.error instanceof ApiError && product.error.status === 404)
      return <NotFound product />;
    return <ApiFailure title="Не удалось загрузить товар" retry={() => void product.refetch()} />;
  }

  const data = product.data;
  return (
    <>
      <nav className="breadcrumb" aria-label="Хлебные крошки">
        <Link to={from}>
          <Icon name="back" /> К каталогу
        </Link>
        <span>/</span>
        <Link to={categoryLink(data.categorySlug)}>{data.categoryName}</Link>
      </nav>
      <div className="product-detail">
        <Gallery key={data.id} product={data} />
        <div className="product-info">
          <h1>{data.name}</h1>
          <p className="detail-price">{formatPrice(data.price)}</p>
          <Stock available={data.inStock} />
          {data.description && (
            <div className="description">
              <h2>Описание</h2>
              <p>{data.description}</p>
            </div>
          )}
          <Share />
        </div>
      </div>
    </>
  );
}
