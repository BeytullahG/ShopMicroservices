import { Link } from "react-router-dom";
import { Icon } from "../ui/Icon";

export function NotFound({ product = false }: { product?: boolean }) {
  return (
    <div className="simple-page">
      <span className="notice-icon">
        <Icon name="box" />
      </span>
      <h1>{product ? "Товар не найден" : "Страница не найдена"}</h1>
      <p>
        {product
          ? "Проверьте ссылку или выберите другой товар в каталоге."
          : "Проверьте адрес или вернитесь к покупкам."}
      </p>
      <Link to="/catalog" className="button primary">
        Перейти в каталог
      </Link>
    </div>
  );
}

export function Cart() {
  return (
    <div className="simple-page">
      <span className="notice-icon">
        <Icon name="cart" />
      </span>
      <h1>Корзина</h1>
      <p>
        Покупки через корзину появятся позже. Уже сейчас можно посмотреть товары и поделиться
        ссылками.
      </p>
      <Link to="/catalog" className="button primary">
        Перейти в каталог
      </Link>
    </div>
  );
}
