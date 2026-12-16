import { useEffect, useRef, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { Link, useLocation, useSearchParams } from "react-router-dom";
import { FilterForm } from "../catalog/FilterForm";
import type { Category } from "../api/contracts";
import {
  defaultPageSize,
  filterParams,
  priceError,
  readFilters,
  sortLabels,
} from "../catalog/filters";
import type { Filters, Sort } from "../catalog/filters";
import { ProductGrid } from "../catalog/Products";
import { categoriesQuery, flattenCategories, productsQuery } from "../catalog/queries";
import { ApiFailure, LoadingGrid, Notice } from "../ui/Feedback";
import { Icon } from "../ui/Icon";
import { Share } from "../ui/Share";

function categoryTrail(categories: Category[], slug: string): Category[] {
  for (const category of categories) {
    if (category.slug === slug) return [category];
    const children = categoryTrail(category.children ?? [], slug);
    if (children.length) return [category, ...children];
  }
  return [];
}

export function Catalog() {
  const [params, setParams] = useSearchParams();
  const { pathname, search } = useLocation();
  const filters = readFilters(params);
  const serialized = filterParams(filters).toString();
  const invalid =
    priceError(filters.minPrice, filters.maxPrice) ??
    (filters.category.length > 120 ? "Выберите категорию из списка." : undefined);
  const products = useQuery({ ...productsQuery(serialized), enabled: !invalid });
  const categories = useQuery(categoriesQuery);
  const tree = categories.data ?? [];
  const names = new Map(flattenCategories(tree).map(({ slug, name }) => [slug, name]));
  const [panelOpen, setPanelOpen] = useState(false);
  const panel = useRef<HTMLDialogElement>(null);
  const formKey = JSON.stringify([
    filters.category,
    filters.minPrice,
    filters.maxPrice,
    filters.inStock,
  ]);
  const [resetCount, setResetCount] = useState(0);

  useEffect(() => {
    const dialog = panel.current;
    if (panelOpen && !dialog?.open) dialog?.showModal();
    if (!panelOpen && dialog?.open) dialog.close();
  }, [panelOpen]);

  useEffect(() => {
    const desktop = window.matchMedia("(min-width: 801px)");
    const closeOnDesktop = () => {
      if (desktop.matches) setPanelOpen(false);
    };
    desktop.addEventListener("change", closeOnDesktop);
    return () => desktop.removeEventListener("change", closeOnDesktop);
  }, []);

  function update(changes: Partial<Filters>) {
    setParams(filterParams({ ...filters, page: 1, ...changes }));
  }

  function reset() {
    setParams(
      filterParams({
        category: "",
        minPrice: "",
        maxPrice: "",
        inStock: false,
        sort: "Newest",
        page: 1,
        pageSize: defaultPageSize,
      }),
    );
    setResetCount((count) => count + 1);
    setPanelOpen(false);
  }

  const form = (mode: string) => (
    <FilterForm
      key={mode + formKey + resetCount}
      filters={filters}
      categories={tree}
      categoriesFailed={categories.isError}
      retryCategories={() => void categories.refetch()}
      reset={reset}
      apply={(values) => {
        update(values);
        setPanelOpen(false);
      }}
    />
  );

  const title = names.get(filters.category) ?? "Каталог техники";
  const trail = filters.category ? categoryTrail(tree, filters.category) : [];
  const technology = tree.find(({ slug }) => slug === "tech-demo");
  const section = trail.at(-1);
  const sections = section?.children?.length
    ? section.children
    : section
      ? (trail.at(-2)?.children ?? tree)
      : (technology?.children ?? tree);

  function categoryTo(category: string) {
    return { pathname, search: filterParams({ ...filters, category, page: 1 }).toString() };
  }
  const total = products.data?.total;
  const pageCount = products.data?.totalPages ?? 0;
  const visiblePageSizes = [...new Set([20, 40, 60, 100, filters.pageSize])].sort((a, b) => a - b);

  function pageTo(page: number) {
    return { pathname, search: filterParams({ ...filters, page }).toString() };
  }

  return (
    <div className="store-catalog">
      <header className="store-catalog-heading">
        <nav className="breadcrumb" aria-label="Хлебные крошки">
          <Link to="/">Главная</Link>
          {filters.category && (
            <>
              <span aria-hidden="true">/</span>
              <Link to="/catalog">Каталог</Link>
              {trail.slice(0, -1).map(({ id, name, slug }) => (
                <span key={id} className="store-breadcrumb-part">
                  <span aria-hidden="true">/</span>
                  <Link to={categoryTo(slug)}>{name}</Link>
                </span>
              ))}
            </>
          )}
          <span aria-hidden="true">/</span>
          <span aria-current="page">{title}</span>
        </nav>
        <div className="page-heading">
          <h1>{title}</h1>
          <Share />
        </div>
        {!!sections.length && (
          <nav className="store-category-links" aria-label="Разделы каталога">
            <Link to={categoryTo("")} aria-current={filters.category ? undefined : "page"}>
              Все товары
            </Link>
            {sections.map(({ id, name, slug }) => (
              <Link
                key={id}
                to={categoryTo(slug)}
                aria-current={filters.category === slug ? "page" : undefined}
              >
                {name}
              </Link>
            ))}
          </nav>
        )}
      </header>
      <div className="catalog-layout">
        <aside className="filter-sidebar" aria-label="Фильтры каталога">
          <h2>
            <Icon name="filter" /> Фильтры
          </h2>
          {form("desktop")}
        </aside>
        <dialog
          ref={panel}
          className="filter-dialog"
          aria-labelledby="filter-title"
          onClose={() => setPanelOpen(false)}
        >
          <div className="dialog-heading">
            <h2 id="filter-title">Фильтры</h2>
            <button
              type="button"
              className="icon-button"
              aria-label="Закрыть фильтры"
              onClick={() => setPanelOpen(false)}
            >
              <Icon name="close" />
            </button>
          </div>
          {panelOpen && form("mobile")}
        </dialog>
        <section className="catalog-results" aria-label="Результаты каталога">
          <div className="catalog-toolbar">
            <p className="muted" aria-live="polite">
              {total !== undefined ? `Найдено: ${total.toLocaleString("ru-RU")}` : "Товары"}
            </p>
            <div className="sorting">
              <button
                type="button"
                className="button secondary mobile-filters"
                onClick={() => setPanelOpen(true)}
              >
                <Icon name="filter" /> Фильтры
              </button>
              <select
                aria-label="Сортировка"
                className="field"
                value={filters.sort}
                onChange={(event) => update({ sort: event.target.value as Sort })}
              >
                {Object.entries(sortLabels).map(([value, name]) => (
                  <option key={value} value={value}>
                    {name}
                  </option>
                ))}
              </select>
            </div>
          </div>
          {invalid ? (
            <Notice title="Проверьте фильтры">
              <p>{invalid}</p>
              <button className="button primary" onClick={reset}>
                Сбросить фильтры
              </button>
            </Notice>
          ) : products.isPending ? (
            <LoadingGrid count={6} />
          ) : products.isError ? (
            <ApiFailure
              title="Не удалось загрузить каталог"
              retry={() => void products.refetch()}
            />
          ) : products.data.items.length === 0 ? (
            <Notice title={pageCount ? "На этой странице нет товаров" : "Товары не найдены"}>
              <p>
                {pageCount
                  ? "Перейдите на первую страницу выдачи."
                  : "Измените условия поиска или сбросьте фильтры."}
              </p>
              {pageCount ? (
                <Link className="button primary" to={pageTo(1)}>
                  К первой странице
                </Link>
              ) : (
                <button className="button primary" onClick={reset}>
                  Сбросить фильтры
                </button>
              )}
            </Notice>
          ) : (
            <ProductGrid
              products={products.data.items}
              categoryNames={names}
              from={pathname + search}
            />
          )}
          {!!total && (
            <div className="pagination">
              <label className="page-size">
                На странице
                <select
                  className="field"
                  value={filters.pageSize}
                  onChange={(event) => update({ pageSize: Number(event.target.value) })}
                >
                  {visiblePageSizes.map((size) => (
                    <option key={size}>{size}</option>
                  ))}
                </select>
              </label>
              {pageCount > 1 && filters.page <= pageCount && (
                <nav className="pagination-links" aria-label="Страницы каталога">
                  {filters.page > 1 && (
                    <Link
                      className="icon-button"
                      to={pageTo(filters.page - 1)}
                      aria-label="Предыдущая страница"
                    >
                      <Icon name="back" />
                    </Link>
                  )}
                  <span>
                    Страница {filters.page} из {pageCount}
                  </span>
                  {filters.page < pageCount && (
                    <Link
                      className="icon-button"
                      to={pageTo(filters.page + 1)}
                      aria-label="Следующая страница"
                    >
                      <Icon name="arrow" />
                    </Link>
                  )}
                </nav>
              )}
            </div>
          )}
        </section>
      </div>
    </div>
  );
}
