import { useId, useState } from "react";
import type { FormEvent } from "react";
import type { Category } from "../api/contracts";
import { priceError } from "./filters";
import type { Filters } from "./filters";
import { flattenCategories } from "./queries";

type Selection = Pick<Filters, "category" | "minPrice" | "maxPrice" | "inStock">;

export function FilterForm({
  filters,
  categories,
  categoriesFailed,
  retryCategories,
  apply,
  reset,
}: {
  filters: Filters;
  categories: Category[];
  categoriesFailed: boolean;
  retryCategories: () => void;
  apply: (values: Selection) => void;
  reset: () => void;
}) {
  const [values, setValues] = useState<Selection>(filters);
  const [error, setError] = useState("");
  const categoryId = useId();
  const errorId = useId();
  const options = flattenCategories(categories);

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const validation = priceError(values.minPrice, values.maxPrice);
    if (validation) setError(validation);
    else apply(values);
  }

  return (
    <form className="filter-form" onSubmit={submit}>
      <div className="filter-group">
        <label className="field-label" htmlFor={categoryId}>
          Категория
        </label>
        <select
          id={categoryId}
          className="field"
          value={values.category}
          onChange={(event) => setValues({ ...values, category: event.target.value })}
        >
          <option value="">Все категории</option>
          {values.category && !options.some(({ slug }) => slug === values.category) && (
            <option value={values.category}>{values.category}</option>
          )}
          {options.map((category) => (
            <option key={category.id} value={category.slug}>
              {"  ".repeat(category.depth)}
              {category.name}
            </option>
          ))}
        </select>
        {categoriesFailed && (
          <button className="text-link small" type="button" onClick={retryCategories}>
            Загрузить категории снова
          </button>
        )}
      </div>
      <fieldset className="filter-group">
        <legend className="field-label">Цена, ₽</legend>
        <div className="price-fields">
          <label>
            От
            <input
              className="field"
              inputMode="decimal"
              value={values.minPrice}
              aria-invalid={!!error}
              aria-describedby={error ? errorId : undefined}
              onChange={(event) => {
                setError("");
                setValues({ ...values, minPrice: event.target.value });
              }}
            />
          </label>
          <label>
            До
            <input
              className="field"
              inputMode="decimal"
              value={values.maxPrice}
              aria-invalid={!!error}
              aria-describedby={error ? errorId : undefined}
              onChange={(event) => {
                setError("");
                setValues({ ...values, maxPrice: event.target.value });
              }}
            />
          </label>
        </div>
        {error && (
          <p className="field-error" id={errorId} role="alert">
            {error}
          </p>
        )}
      </fieldset>
      <label className="check-label">
        <input
          type="checkbox"
          checked={values.inStock}
          onChange={(event) => setValues({ ...values, inStock: event.target.checked })}
        />
        Только в наличии
      </label>
      <div className="filter-actions">
        <button className="button primary" type="submit">
          Показать товары
        </button>
        <button className="button secondary" type="button" onClick={reset}>
          Сбросить фильтры
        </button>
      </div>
    </form>
  );
}
