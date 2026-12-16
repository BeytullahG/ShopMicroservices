import { useRef, useState } from "react";
import type { FormEvent } from "react";
import { Navigate } from "react-router-dom";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { api } from "../api";
import { ApiError } from "../api/client";
import type { Category } from "../api/contracts";
import { useSession, useProfile } from "../auth/session";
import { categoriesQuery, flattenCategories } from "../catalog/queries";
import { ApiFailure, Notice } from "../ui/Feedback";
import "./admin.css";

interface StockItem {
  id: string;
  name: string;
  categoryId: string;
  description: string;
  price: number;
  stock: number;
  isActive: boolean;
  images: { id: string; url: string }[];
}

interface InventoryPage {
  items: StockItem[];
  totalPages: number;
}

async function loadInventory(signal: AbortSignal) {
  function loadPage(page: number) {
    return api.protectedRequest<InventoryPage>(`/catalog/admin/products?page=${page}`, { signal });
  }

  const firstPage = await loadPage(1);
  const items = new Map(firstPage.items.map((item) => [item.id, item]));
  for (let page = 2; page <= firstPage.totalPages; page++) {
    const nextPage = await loadPage(page);
    for (const item of nextPage.items) items.set(item.id, item);
  }
  return [...items.values()];
}

function searchText(value: string) {
  return value.trim().toLocaleLowerCase("ru").replaceAll("ё", "е");
}

function matchingCategoryTree(
  categories: Category[],
  matches: (name: string) => boolean,
): Category[] {
  return categories.flatMap((category) => {
    const children = matchingCategoryTree(category.children ?? [], matches);
    return matches(category.name) || children.length ? [{ ...category, children }] : [];
  });
}

export function Admin() {
  const session = useSession();
  const profile = useProfile();
  if (session.status === "guest")
    return <Navigate to="/login" state={{ from: "/admin" }} replace />;
  if (session.status === "unavailable")
    return <ApiFailure title="Не удалось проверить вход" retry={session.restore} />;
  if (profile.isError)
    return <ApiFailure title="Не удалось проверить права" retry={() => void profile.refetch()} />;
  if (session.status !== "member" || profile.isPending)
    return <p role="status">Проверяем права…</p>;
  if (!profile.data.roles.includes("Admin")) return <h1>Доступ только для администратора</h1>;
  return <Inventory />;
}

function Inventory() {
  const [section, setSection] = useState<"products" | "categories">("products");
  const [id, setId] = useState("");
  const [parentForCreate, setParentForCreate] = useState("");
  const [editorVersion, setEditorVersion] = useState(0);
  const [search, setSearch] = useState("");
  const listRef = useRef<HTMLDivElement>(null);
  const [notice, setNotice] = useState("");
  const cache = useQueryClient();
  const categories = useQuery(categoriesQuery);
  const inventory = useQuery({
    queryKey: ["admin", "inventory"],
    queryFn: ({ signal }) => loadInventory(signal),
    enabled: section === "products",
    gcTime: 0,
    retry: false,
  });
  const tree = flattenCategories(categories.data ?? []);
  const products = section === "products";
  const product = inventory.data?.find((row) => row.id === id);
  const category = tree.find((row) => row.id === id);
  const parent = tree.find((row) => row.children?.some((child) => child.id === id));
  const excluded = new Set(category ? flattenCategories([category]).map((row) => row.id) : []);
  const path = "/catalog/" + section + (id ? "/" + id : "");
  const action = useMutation({
    mutationFn: async ({ method, url, body }: { method: string; url: string; body?: BodyInit }) =>
      api.protectedRequest(url, { method, body }),
    onSuccess: async (_, variables) => {
      if (variables.url === path && variables.method === "DELETE") setId("");
      if (variables.url === path && variables.method === "POST") {
        setEditorVersion((version) => version + 1);
      }
      await Promise.all([
        cache.invalidateQueries({ queryKey: ["catalog"] }),
        cache.invalidateQueries({ queryKey: ["admin"] }),
      ]);
      setNotice("Изменения сохранены");
    },
  });
  function select(next: string, parentId = "") {
    setId(next);
    setParentForCreate(parentId);
    setEditorVersion((version) => version + 1);
    setNotice("");
    action.reset();
  }
  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const data = new FormData(event.currentTarget);
    const body = products
      ? {
          name: data.get("name"),
          description: data.get("description"),
          price: Number(data.get("price")),
          stock: Number(data.get("stock")),
          categoryId: data.get("categoryId"),
          isActive: data.has("active"),
        }
      : { name: data.get("name"), parentId: data.get("parentId") || null };
    setNotice("");
    action.mutate({ url: path, method: id ? "PUT" : "POST", body: JSON.stringify(body) });
  }
  const problem =
    action.error instanceof ApiError
      ? Object.values(action.error.fields).flat().join(" ") ||
        (
          {
            403: "Недостаточно прав.",
            404: "Запись уже удалена.",
            409: products
              ? "Проверьте, не создан ли товар с таким названием и не достигнут ли лимит фотографий."
              : "Сначала перенесите подкатегории и товары из этой категории.",
            413: "Файл слишком большой.",
            400: "Проверьте поля и формат изображения.",
          } as Record<number, string>
        )[action.error.status]
      : "";
  const loadError = categories.error ?? (products ? inventory.error : null);
  const term = searchText(search);
  const matches = (name: string) => searchText(name).includes(term);
  const rows = products
    ? (inventory.data ?? []).filter((row) => matches(row.name))
    : term
      ? flattenCategories(matchingCategoryTree(categories.data ?? [], matches))
      : tree;
  const listLabel = products ? "Товары" : "Категории";
  const noun = products ? "товар" : "категорию";
  return (
    <section className="inventory">
      <h1>Управление магазином</h1>
      <fieldset disabled={action.isPending}>
        <nav aria-label="Раздел управления">
          {(["products", "categories"] as const).map((tab) => (
            <button
              key={tab}
              aria-pressed={section === tab}
              onClick={() => {
                if (section !== tab) {
                  setSection(tab);
                  setSearch("");
                  listRef.current?.scrollTo(0, 0);
                  select("");
                }
              }}
            >
              {tab === "products" ? "Товары" : "Категории"}
            </button>
          ))}
        </nav>
        {loadError ? (
          <Notice
            title={
              categories.error ? "Не удалось загрузить категории" : "Не удалось загрузить товары"
            }
          >
            <p>
              {loadError instanceof ApiError
                ? loadError.status === 404 && !categories.error
                  ? "HTTP 404. Проверьте, что запущенный Catalog собран с маршрутом /admin/products."
                  : loadError.status === 403
                    ? "HTTP 403. Catalog отклонил доступ к списку товаров."
                    : `HTTP ${loadError.status}. Проверьте журнал Gateway и Catalog.`
                : "Проверьте, что Gateway запущен, и повторите запрос."}
            </p>
            <button
              type="button"
              className="button secondary"
              onClick={() => {
                if (categories.error) void categories.refetch();
                if (products && inventory.error) void inventory.refetch();
              }}
            >
              Повторить запрос
            </button>
          </Notice>
        ) : categories.isPending || (products && inventory.isPending) ? (
          <p role="status">Загружаем каталог…</p>
        ) : (
          <div className="stockroom">
            <aside>
              <button className="button secondary" onClick={() => select("")}>
                Добавить {noun}
              </button>
              <label className="stock-search">
                {products ? "Поиск товара" : "Поиск категории"}
                <input
                  type="search"
                  value={search}
                  placeholder="Введите название"
                  onChange={(event) => {
                    setSearch(event.currentTarget.value);
                    listRef.current?.scrollTo(0, 0);
                  }}
                />
              </label>
              {rows.length ? (
                <div
                  className="stock-list"
                  ref={listRef}
                  role="region"
                  aria-label={listLabel}
                  tabIndex={0}
                >
                  <ul>
                    {rows.map((row) => (
                      <li key={row.id}>
                        <button
                          aria-pressed={id === row.id}
                          onClick={() => select(row.id)}
                          style={{
                            paddingInlineStart: 12 + ("depth" in row ? Number(row.depth) * 12 : 0),
                          }}
                        >
                          <strong>{row.name}</strong>
                          {"stock" in row && (
                            <small>{row.isActive ? row.stock + " шт." : "Снят с продажи"}</small>
                          )}
                        </button>
                      </li>
                    ))}
                  </ul>
                </div>
              ) : (
                <p className="stock-empty" role="status">
                  {term ? "Ничего не найдено." : "Записей пока нет."}
                </p>
              )}
            </aside>
            <article key={`${section}-${id}-${editorVersion}`}>
              <h2>
                {id
                  ? products
                    ? product?.name
                    : category?.name
                  : products
                    ? "Новый товар"
                    : "Новая категория"}
              </h2>
              {category && (
                <button
                  className="button secondary stock-subcategory"
                  type="button"
                  onClick={() => select("", category.id)}
                >
                  Добавить подкатегорию
                </button>
              )}
              <form onSubmit={submit}>
                <label>
                  Название
                  <input
                    name="name"
                    required
                    maxLength={products ? 200 : 100}
                    defaultValue={products ? product?.name : category?.name}
                  />
                </label>
                {products ? (
                  <>
                    <label>
                      Описание
                      <textarea
                        name="description"
                        rows={3}
                        maxLength={4000}
                        defaultValue={product?.description}
                      />
                    </label>
                    <div className="stock-numbers">
                      <label>
                        Цена, ₽
                        <input
                          type="number"
                          step=".01"
                          min="0"
                          required
                          name="price"
                          defaultValue={product?.price}
                        />
                      </label>
                      <label>
                        Остаток, шт.
                        <input
                          type="number"
                          min="0"
                          max="2147483647"
                          required
                          name="stock"
                          defaultValue={product?.stock}
                        />
                      </label>
                    </div>
                    <label>
                      Категория
                      <select name="categoryId" required defaultValue={product?.categoryId ?? ""}>
                        <option value="">Выберите категорию</option>
                        {tree.map((c) => (
                          <option key={c.id} value={c.id}>
                            {"— ".repeat(c.depth) + c.name}
                          </option>
                        ))}
                      </select>
                    </label>
                    {id && (
                      <label className="stock-check">
                        <input type="checkbox" name="active" defaultChecked={product?.isActive} />
                        На витрине
                      </label>
                    )}
                  </>
                ) : (
                  <label>
                    Родительская категория
                    <select
                      name="parentId"
                      defaultValue={id ? (parent?.id ?? "") : parentForCreate}
                    >
                      <option value="">Верхний уровень</option>
                      {tree
                        .filter((c) => !excluded.has(c.id))
                        .map((c) => (
                          <option key={c.id} value={c.id}>
                            {"— ".repeat(c.depth) + c.name}
                          </option>
                        ))}
                    </select>
                  </label>
                )}
                <div className="stock-actions">
                  <button className="button primary">
                    {id ? "Сохранить изменения" : "Создать " + noun}
                  </button>
                  {id && (!products || product?.isActive) && (
                    <button
                      className="stock-danger"
                      type="button"
                      onClick={() => {
                        const verb = products ? "Снять с продажи" : "Удалить";
                        if (
                          confirm(verb + " «" + (products ? product?.name : category?.name) + "»?")
                        ) {
                          setNotice("");
                          action.mutate({ url: path, method: "DELETE" });
                        }
                      }}
                    >
                      {products ? "Снять с продажи" : "Удалить категорию"}
                    </button>
                  )}
                </div>
              </form>
              {products && product && (
                <section>
                  <h3>Фотографии</h3>
                  <div className="stock-photos">
                    {product.images.map((image, index) => (
                      <figure key={image.id}>
                        <img src={api.imageUrl(image.url)} alt={"Фото " + (index + 1)} />
                        <button
                          onClick={() => {
                            if (confirm("Удалить фото " + (index + 1) + "?")) {
                              setNotice("");
                              action.mutate({
                                url: path + "/images/" + image.id,
                                method: "DELETE",
                              });
                            }
                          }}
                        >
                          Удалить
                        </button>
                      </figure>
                    ))}
                  </div>
                  <label>
                    Добавить фото
                    <input
                      type="file"
                      accept="image/jpeg,image/png,image/webp"
                      onChange={(event) => {
                        const file = event.target.files?.[0];
                        if (!file) return;
                        const data = new FormData();
                        data.append("file", file);
                        event.target.value = "";
                        setNotice("");
                        action.mutate({ url: path + "/images", method: "POST", body: data });
                      }}
                    />
                  </label>
                </section>
              )}
            </article>
          </div>
        )}
      </fieldset>
      <p role="status">{action.isPending ? "Сохраняем…" : notice}</p>
      {action.isError && (
        <p role="alert">
          {problem || "Не удалось сохранить изменения. Проверьте подключение и повторите."}
        </p>
      )}
    </section>
  );
}
