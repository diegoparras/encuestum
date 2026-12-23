import DOMPurify from "dompurify";

/**
 * HTML escrito por quien arma la encuesta, listo para mostrar: se conservan el
 * formato, las imágenes y los videos incrustados, y se saca todo lo que pueda
 * ejecutar código. La encuesta se abre en el mismo sitio que el panel: sin
 * esto, una encuesta ajena podría actuar con la sesión de quien la mira.
 */
export function limpiarHtml(html: string): string {
  // En el servidor no hay DOM y DOMPurify devolvería el texto SIN limpiar.
  if (!html || !DOMPurify.isSupported) return "";
  const caja = DOMPurify.sanitize(html, {
    ADD_TAGS: ["iframe"],
    ADD_ATTR: ["allow", "allowfullscreen", "target", "playsinline"],
    FORBID_TAGS: ["form", "style"],
    RETURN_DOM_FRAGMENT: true,
  });
  if (!caja) return "";
  // Un iframe sólo puede traer una página externa por https (YouTube, Vimeo…).
  caja.querySelectorAll("iframe").forEach((f) => {
    if (!esHttps(f.getAttribute("src"))) f.remove();
  });
  caja.querySelectorAll("a[target]").forEach((a) => a.setAttribute("rel", "noopener noreferrer"));
  const div = document.createElement("div");
  div.appendChild(caja);
  return div.innerHTML;
}

function esHttps(url: string | null): boolean {
  try {
    return new URL(url || "").protocol === "https:";
  } catch {
    return false;
  }
}
