// Minimal API helper for the standalone Encuestum frontend.
//
// The backend runs as a separate service, so the base URL is configured at
// build time via NEXT_PUBLIC_API_URL (e.g. http://localhost:8000). If it is
// empty, requests go same-origin (useful when a reverse proxy fronts both).

function apiBaseUrl(): string {
  return process.env.NEXT_PUBLIC_API_URL || "";
}

function isAbsoluteHttpUrl(path: string): boolean {
  return /^https?:\/\//i.test(path);
}

export function getApiUrl(path: string): string {
  if (isAbsoluteHttpUrl(path)) return path;
  const normalized = path.startsWith("/") ? path : `/${path}`;
  return `${apiBaseUrl()}${normalized}`;
}

// "Failed to fetch" no le dice nada a nadie. Cuando no se llega al servidor se
// explica qué pasa, en el idioma elegido (esto corre fuera de React, sin `t`).
const SIN_CONEXION: Record<string, string> = {
  en: "We couldn't reach the server. Check your connection and try again.",
  es: "No pudimos conectar con el servidor. Revisá tu conexión e intentá de nuevo.",
  fr: "Impossible de joindre le serveur. Vérifiez votre connexion et réessayez.",
  pt: "Não foi possível conectar ao servidor. Verifique sua conexão e tente de novo.",
  it: "Impossibile raggiungere il server. Controlla la connessione e riprova.",
  zh: "无法连接服务器。请检查网络后重试。",
  ja: "サーバーに接続できませんでした。接続を確認して、もう一度お試しください。",
};

export class ConnectionError extends Error {
  constructor() {
    let lang = "";
    try {
      lang = window.localStorage.getItem("encuestum.lang") || window.navigator.language.slice(0, 2);
    } catch {
      /* sin storage: queda el inglés */
    }
    super(SIN_CONEXION[lang] ?? SIN_CONEXION.en);
    this.name = "ConnectionError";
  }
}

/** `fetch` que distingue «no hay conexión» de los demás errores. Una petición
 *  cancelada sigue saliendo como `AbortError`. */
export async function apiFetch(input: string, init?: RequestInit): Promise<Response> {
  try {
    return await fetch(input, init);
  } catch (e) {
    if ((e as Error)?.name === "AbortError") throw e;
    throw new ConnectionError();
  }
}
