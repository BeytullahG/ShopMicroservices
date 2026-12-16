import { useEffect, useRef } from "react";
import { Link, NavLink, Outlet, useLocation } from "react-router-dom";
import { useSession } from "../auth/session";
import { Icon } from "./Icon";

function Brand() {
  return (
    <Link className="brand" to="/" aria-label="BGadGet, главная">
      <span className="brand-mark">
        <Icon name="brand" />
      </span>{" "}
      BGadGet
    </Link>
  );
}

export function Layout() {
  const { status } = useSession();
  const location = useLocation();
  const main = useRef<HTMLElement>(null);
  const pathname = location.pathname.replace(/\/$/, "") || "/";
  const storefront =
    pathname === "/" || pathname === "/catalog" || pathname.startsWith("/products/");

  useEffect(() => {
    window.scrollTo(0, 0);
    main.current?.focus({ preventScroll: true });
  }, [location.pathname]);

  return (
    <div className={`min-h-screen flex flex-col${storefront ? " polka-store" : ""}`}>
      <a className="skip" href="#main">
        К содержанию
      </a>
      <header className="site-header">
        <div className="shell header-inner">
          <Brand />
          <nav aria-label="Основное меню" className="header-nav">
            <NavLink to="/catalog">Каталог</NavLink>
            {status === "member" ? (
              <NavLink to="/account">
                <Icon name="person" />
                <span>Профиль</span>
              </NavLink>
            ) : (
              <NavLink
                to="/login"
                state={{
                  from:
                    location.state?.from ??
                    (["/login", "/register"].includes(location.pathname)
                      ? "/account"
                      : location.pathname + location.search),
                }}
              >
                <Icon name="person" />
                <span>Войти</span>
              </NavLink>
            )}
            <NavLink to="/cart" aria-label="Корзина">
              <Icon name="cart" />
              <span className="cart-label">Корзина</span>
            </NavLink>
          </nav>
        </div>
      </header>
      <main className="shell flex-1 page" id="main" tabIndex={-1} ref={main}>
        <Outlet />
      </main>
      <footer className="site-footer">
        <div className="shell footer-inner">
          <Brand />
          <Link to="/catalog">Каталог</Link>
        </div>
      </footer>
    </div>
  );
}
