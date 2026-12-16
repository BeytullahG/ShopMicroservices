import { useState } from "react";
import { useLocation } from "react-router-dom";
import { Icon } from "./Icon";

export function Share() {
  const { pathname, search } = useLocation();
  const url = new URL(pathname + search, window.location.origin).href;
  const [result, setResult] = useState<{ url: string; copied: boolean }>();

  async function copy() {
    try {
      await navigator.clipboard.writeText(url);
      setResult({ url, copied: true });
    } catch {
      setResult({ url, copied: false });
    }
  }

  return (
    <div className="share">
      <button className="button secondary" onClick={() => void copy()}>
        <Icon name="link" /> Скопировать ссылку
      </button>
      {result?.url === url &&
        (result.copied ? (
          <span className="share-message" role="status">
            Ссылка скопирована
          </span>
        ) : (
          <input
            className="field share-message"
            aria-label="Ссылка для копирования"
            readOnly
            value={url}
            onFocus={(event) => event.currentTarget.select()}
          />
        ))}
    </div>
  );
}
