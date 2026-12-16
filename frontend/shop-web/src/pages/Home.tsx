import { useEffect, useRef, useState } from "react";
import { useQueries, useQuery } from "@tanstack/react-query";
import { Link } from "react-router-dom";
import { categoryLink } from "../catalog/filters";
import { ProductGrid, ProductPhoto } from "../catalog/Products";
import { categoriesQuery, flattenCategories, productsQuery } from "../catalog/queries";
import { ApiFailure, LoadingGrid, Notice } from "../ui/Feedback";
import { Icon } from "../ui/Icon";

const departments = [
  {
    title: "Комплектующие для ПК",
    slugs: ["tech-pc", "komplektuyuschie-dlya-kompyuterov"],
    theme: "pc",
  },
  { title: "iPhone", slugs: ["tech-phone-iphone", "iphone"], theme: "iphone" },
  { title: "Xiaomi и Redmi", slugs: ["tech-phone-xiaomi", "xiaomi"], theme: "xiaomi" },
];

export function Home() {
  const categories = useQuery(categoriesQuery);
  const tree = categories.data ?? [];
  const allCategories = flattenCategories(tree);
  const names = new Map(allCategories.map(({ slug, name }) => [slug, name]));
  const technology = names.has("tech-demo") ? "tech-demo" : "";
  const featured = useQuery({
    ...productsQuery(
      new URLSearchParams({
        pageSize: "8",
        ...(technology ? { category: technology } : {}),
      }).toString(),
    ),
    enabled: !categories.isPending,
  });
  const curated = departments.flatMap((department) => {
    const slug = department.slugs.find((candidate) => names.has(candidate));
    return slug ? [{ ...department, slug }] : [];
  });
  const sections = curated.length
    ? curated
    : tree.map(({ slug, name }) => ({ slug, title: name, theme: "neutral" }));
  const images = useQueries({
    queries: sections.map(({ slug }) =>
      productsQuery(new URLSearchParams({ category: slug, pageSize: "4" }).toString()),
    ),
  });
  const railRef = useRef<HTMLDivElement>(null);
  const [edges, setEdges] = useState({ previous: false, next: false });
  const hasFeatured = !!featured.data?.items.length;

  useEffect(() => {
    const rail = railRef.current;
    if (!rail) return;
    function update() {
      if (!rail) return;
      setEdges({
        previous: rail.scrollLeft > 2,
        next: rail.scrollLeft + rail.clientWidth < rail.scrollWidth - 2,
      });
    }
    const observer = new ResizeObserver(update);
    observer.observe(rail);
    if (rail.firstElementChild) observer.observe(rail.firstElementChild);
    rail.addEventListener("scroll", update, { passive: true });
    update();
    return () => {
      observer.disconnect();
      rail.removeEventListener("scroll", update);
    };
  }, [hasFeatured]);

  function scrollShelf(direction: -1 | 1) {
    const rail = railRef.current;
    if (!rail) return;
    rail.scrollBy({
      left: direction * rail.clientWidth * 0.85,
      behavior: window.matchMedia("(prefers-reduced-motion: reduce)").matches
        ? "instant"
        : "smooth",
    });
  }

  return (
    <div className="store-home">
      <section className="store-hero" aria-labelledby="store-title">
        <div className="store-hero-copy">
          <h1 id="store-title">Техника на каждый день</h1>
          <p>Комплектующие для сборки ПК и смартфоны Apple, Xiaomi и Redmi.</p>
          <Link className="button primary" to={categoryLink(technology)}>
            Смотреть каталог <Icon name="arrow" />
          </Link>
        </div>
        <img
          src="/store/desktop-hardware.webp"
          alt=""
          width="1000"
          height="667"
          fetchPriority="high"
        />
      </section>

      <section className="store-departments" aria-labelledby="departments-title">
        <h2 id="departments-title">Выберите раздел</h2>
        {categories.isPending && (
          <div className="store-department-grid" role="status" aria-label="Загружаем разделы">
            {[1, 2, 3].map((id) => (
              <div className="store-department skeleton" key={id} />
            ))}
          </div>
        )}
        {categories.isError && (
          <ApiFailure
            title="Не удалось загрузить разделы"
            retry={() => void categories.refetch()}
          />
        )}
        {categories.data?.length === 0 && <Notice title="Категории пока не добавлены" />}
        {!!sections.length && (
          <div className="store-department-grid">
            {sections.map(({ slug, title, theme }, index) => {
              const image = images[index]?.data?.items.find(
                ({ mainImageUrl }) => mainImageUrl,
              )?.mainImageUrl;
              return (
                <Link
                  key={slug}
                  className={`store-department store-department--${theme}`}
                  to={categoryLink(slug)}
                >
                  <span>{title}</span>
                  <span className="store-department-arrow">
                    <Icon name="arrow" />
                  </span>
                  {image && <ProductPhoto path={image} name="" />}
                </Link>
              );
            })}
          </div>
        )}
      </section>

      <section className="store-featured" aria-labelledby="featured-title">
        <div className="section-heading store-shelf-heading">
          <div>
            <h2 id="featured-title">Новинки каталога</h2>
            <Link className="text-link" to={categoryLink(technology)}>
              Все товары <Icon name="arrow" />
            </Link>
          </div>
          {hasFeatured && (
            <div className="store-shelf-controls" aria-label="Прокрутка новинок">
              <button
                type="button"
                className="icon-button"
                disabled={!edges.previous}
                aria-label="Прокрутить новинки влево"
                aria-controls="store-featured-shelf"
                onClick={() => scrollShelf(-1)}
              >
                <Icon name="back" />
              </button>
              <button
                type="button"
                className="icon-button"
                disabled={!edges.next}
                aria-label="Прокрутить новинки вправо"
                aria-controls="store-featured-shelf"
                onClick={() => scrollShelf(1)}
              >
                <Icon name="arrow" />
              </button>
            </div>
          )}
        </div>
        {featured.isPending && <LoadingGrid count={4} />}
        {featured.isError && (
          <ApiFailure title="Не удалось загрузить товары" retry={() => void featured.refetch()} />
        )}
        {featured.data?.items.length === 0 && <Notice title="В магазине пока нет товаров" />}
        {hasFeatured && featured.data && (
          <div className="store-shelf" id="store-featured-shelf" ref={railRef}>
            <ProductGrid products={featured.data.items} categoryNames={names} />
          </div>
        )}
      </section>
    </div>
  );
}
