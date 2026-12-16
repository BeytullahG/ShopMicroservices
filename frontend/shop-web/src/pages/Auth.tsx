import { useState } from "react";
import type { FormEvent } from "react";
import { Link, Navigate, useLocation, useNavigate } from "react-router-dom";
import { api } from "../api";
import { ApiError } from "../api/client";
import type { Credentials } from "../api/contracts";
import { useProfile, useSession } from "../auth/session";
import { ApiFailure } from "../ui/Feedback";

type FieldErrors = Partial<Record<keyof Credentials, string[]>>;

function returnTo(value: unknown) {
  if (typeof value !== "string" || !value.startsWith("/") || /^\/[\\/]/.test(value))
    return "/account";
  if (new URL(value, window.location.origin).origin !== window.location.origin) return "/account";
  return /^\/(login|register)\/?(?:[?#]|$)/.test(value) ? "/account" : value;
}

function readServerErrors(error: ApiError): FieldErrors {
  const result: FieldErrors = {};

  for (const rawKey of Object.keys(error.fields)) {
    const key = rawKey.toLowerCase();
    let field: keyof Credentials;
    let message: string;
    if (key.startsWith("password") || key === "$.password") {
      field = "password";
      const messages: Record<string, string> = {
        passwordtooshort: "Используйте минимум 8 символов.",
        passwordrequiresdigit: "Добавьте хотя бы одну цифру.",
        passwordrequireslower: "Добавьте строчную латинскую букву.",
        passwordrequiresupper: "Добавьте заглавную латинскую букву.",
        passwordrequiresnonalphanumeric: "Добавьте специальный символ.",
        passwordrequiresuniquechars: "Добавьте разные символы.",
      };
      message = messages[key] ?? "Проверьте пароль.";
    } else if (/(email|username)/.test(key)) {
      field = "email";
      message = key.startsWith("duplicate")
        ? "Этот адрес уже зарегистрирован."
        : "Проверьте адрес электронной почты.";
    } else {
      continue;
    }
    result[field] = [...new Set([...(result[field] ?? []), message])];
  }

  return result;
}

export function Auth({ register = false }: { register?: boolean }) {
  const session = useSession();
  const location = useLocation();
  const navigate = useNavigate();
  const [values, setValues] = useState({
    email: typeof location.state?.email === "string" ? location.state.email : "",
    password: "",
  });
  const [errors, setErrors] = useState<FieldErrors>({});
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);
  const from = returnTo(location.state?.from);

  if (session.status === "member") return <Navigate to={from} replace />;

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy) return;

    const email = values.email.trim();
    const local: FieldErrors = {};
    if (!/^[^\s@]+@[^\s@]+$/.test(email) || email.length > 256)
      local.email = ["Введите корректный email."];
    if (!values.password) local.password = ["Введите пароль."];
    setErrors(local);
    setMessage("");
    if (Object.keys(local).length) return;

    setBusy(true);
    try {
      if (register) {
        const created = await api.register({ email, password: values.password });
        navigate("/login", {
          replace: true,
          state: { email: created.email, registered: true, from },
        });
      } else {
        await session.login({ email, password: values.password });
        navigate(from, { replace: true });
      }
    } catch (error) {
      if (error instanceof ApiError && error.status === 401 && !register) {
        setMessage("Неверный email или пароль.");
      } else if (error instanceof ApiError && error.status === 400) {
        const fields = readServerErrors(error);
        setErrors(fields);
        if (!Object.keys(fields).length) setMessage("Проверьте данные в форме.");
      } else if (error instanceof ApiError && error.status === 429) {
        setMessage("Слишком много попыток. Попробуйте через минуту.");
      } else {
        setMessage("Сервис временно недоступен. Попробуйте ещё раз.");
      }
    } finally {
      setBusy(false);
    }
  }

  function field(name: keyof Credentials, title: string) {
    return (
      <div className="auth-field">
        <label className="field-label" htmlFor={name}>
          {title}
        </label>
        <input
          id={name}
          name={name}
          type={name}
          className="field"
          required
          autoComplete={name === "email" ? "email" : register ? "new-password" : "current-password"}
          aria-invalid={!!errors[name]}
          aria-describedby={errors[name] ? `${name}-error` : undefined}
          value={values[name]}
          onChange={(event) => {
            setValues({ ...values, [name]: event.target.value });
            setErrors({ ...errors, [name]: undefined });
          }}
        />
        {errors[name] && (
          <p className="field-error" id={`${name}-error`} role="alert">
            {errors[name]?.join(" ")}
          </p>
        )}
      </div>
    );
  }

  return (
    <div className="auth-page">
      <Link to="/catalog" className="text-link">
        В каталог
      </Link>
      <h1>{register ? "Регистрация" : "Вход в магазин"}</h1>
      {location.state?.registered && (
        <p className="auth-notice" role="status">
          Аккаунт создан. Войдите с вашим паролем.
        </p>
      )}
      {location.state?.logoutFailed && (
        <p className="field-error" role="alert">
          Сервис не подтвердил выход. Повторите попытку.
          <button
            type="button"
            className="text-link"
            onClick={async () => {
              try {
                await session.logout();
                navigate("/login", { replace: true });
              } catch {
                setMessage("Сервис временно недоступен. Попробуйте ещё раз.");
              }
            }}
          >
            Повторить выход
          </button>
        </p>
      )}
      <form className="auth-form" onSubmit={submit} noValidate aria-busy={busy}>
        {field("email", "Email")}
        {field("password", "Пароль")}
        {register && (
          <p className="muted small">
            Минимум 8 символов, включая строчную латинскую букву и цифру.
          </p>
        )}
        {message && (
          <p className="field-error" role="alert">
            {message}
          </p>
        )}
        <button
          className="button primary"
          disabled={busy || (!register && session.status === "restoring")}
          type="submit"
        >
          {register ? "Создать аккаунт" : "Войти"}
        </button>
      </form>
      <p className="auth-switch">
        {register ? "Уже есть аккаунт? " : "Впервые у нас? "}
        <Link
          className="text-link"
          to={register ? "/login" : "/register"}
          state={{ from, email: values.email }}
        >
          {register ? "Войти" : "Зарегистрироваться"}
        </Link>
      </p>
    </div>
  );
}

export function Account() {
  const session = useSession();
  const profile = useProfile();
  const navigate = useNavigate();
  const [leaving, setLeaving] = useState(false);

  async function logout() {
    setLeaving(true);
    try {
      await session.logout();
      navigate("/", { replace: true });
    } catch {
      navigate("/login", { replace: true, state: { logoutFailed: true } });
    }
  }

  if (!leaving && session.status === "guest")
    return <Navigate to="/login" state={{ from: "/account" }} replace />;
  if (session.status === "unavailable")
    return <ApiFailure title="Не удалось восстановить вход" retry={() => void session.restore()} />;

  return (
    <div className="auth-page account-page">
      <h1>Профиль</h1>
      {profile.data?.roles.includes("Admin") && (
        <Link className="button primary" to="/admin">
          Управление магазином
        </Link>
      )}
      {profile.isPending && (
        <p role="status" className="muted">
          Загружаем профиль…
        </p>
      )}
      {profile.isError && (
        <ApiFailure title="Не удалось загрузить профиль" retry={() => void profile.refetch()} />
      )}
      {profile.data && (
        <dl className="profile-details">
          <dt>Email</dt>
          <dd>{profile.data.email ?? "Не указан"}</dd>
          {!!profile.data.roles.length && (
            <>
              <dt>Роль</dt>
              <dd>
                {profile.data.roles
                  .map((role) =>
                    role === "Customer" ? "Покупатель" : role === "Admin" ? "Администратор" : role,
                  )
                  .join(", ")}
              </dd>
            </>
          )}
        </dl>
      )}
      <button
        className="button secondary"
        onClick={() => void logout()}
        disabled={leaving || session.status === "restoring"}
      >
        Выйти
      </button>
    </div>
  );
}
