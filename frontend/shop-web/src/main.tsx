import { Admin } from "./pages/Admin";
import { createRoot } from "react-dom/client";
import { createBrowserRouter, RouterProvider } from "react-router-dom";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { ApiError } from "./api/client";
import { SessionProvider } from "./auth/session";
import { Account, Auth } from "./pages/Auth";
import { Catalog } from "./pages/Catalog";
import { Home } from "./pages/Home";
import { Product } from "./pages/Product";
import { Cart, NotFound } from "./pages/Simple";
import { Layout } from "./ui/Layout";
import "./styles.css";
import "./storefront.css";

const client = new QueryClient({
  defaultOptions: {
    queries: {
      staleTime: 30_000,
      retry: (count, error) => count < 1 && (!(error instanceof ApiError) || error.status >= 500),
    },
  },
});

const router = createBrowserRouter([
  {
    element: <Layout />,
    children: [
      { index: true, element: <Home /> },
      { path: "admin", element: <Admin /> },
      { path: "catalog", element: <Catalog /> },
      { path: "products/:slug", element: <Product /> },
      { path: "login", element: <Auth key="login" /> },
      { path: "register", element: <Auth key="register" register /> },
      { path: "account", element: <Account /> },
      { path: "cart", element: <Cart /> },
      { path: "*", element: <NotFound /> },
    ],
  },
]);

const root = document.getElementById("root");
if (!root) throw new Error("Missing application root");

createRoot(root).render(
  <QueryClientProvider client={client}>
    <SessionProvider>
      <RouterProvider router={router} />
    </SessionProvider>
  </QueryClientProvider>,
);
