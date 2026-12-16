import type { ReactNode } from "react";
import { Icon } from "./Icon";

export function Notice({ title, children }: { title: string; children?: ReactNode }) {
  return (
    <div className="notice">
      <span className="notice-icon">
        <Icon name="box" />
      </span>
      <h2>{title}</h2>
      {children}
    </div>
  );
}

export function ApiFailure({
  retry,
  title = "Не удалось загрузить данные",
}: {
  retry: () => void;
  title?: string;
}) {
  return (
    <Notice title={title}>
      <p>Проверьте подключение и попробуйте ещё раз.</p>
      <button className="button secondary" onClick={retry}>
        Повторить запрос
      </button>
    </Notice>
  );
}

export function LoadingGrid({ count = 4 }: { count?: number }) {
  return (
    <div className="product-grid" role="status" aria-label="Загружаем товары">
      {Array.from({ length: count }, (_, index) => (
        <div key={index} className="skeleton" aria-hidden="true" />
      ))}
    </div>
  );
}
