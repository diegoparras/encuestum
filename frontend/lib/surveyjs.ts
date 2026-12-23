/**
 * Ajustes globales de SurveyJS. Importar ANTES de crear cualquier `Model`.
 *
 * Por defecto SurveyJS trata la barra vertical como separador de la notación
 * abreviada `valor|etiqueta` ("arg|Argentina"). Eso rompía en silencio cualquier
 * opción que contuviera una barra: `ItemValue.setValue` parte la cadena por el
 * primer "|", así que la opción `A "||" y algo más` se guardaba como valor
 * `A "` y etiqueta `|"`. El texto original se perdía sin ningún aviso.
 *
 * Acá se desactiva ese atajo (la propia librería lo saltea si el separador está
 * vacío), así una barra es un carácter más. La contra: deja de funcionar la
 * notación abreviada si alguien la escribe a mano en el editor JSON avanzado —
 * ahí hay que usar la forma explícita `{ "value": "arg", "text": "Argentina" }`,
 * que es la que genera el editor visual de todos modos.
 */
import { Serializer, settings, SurveyModel } from "survey-core";
import { limpiarHtml } from "./htmlSeguro";

settings.itemValueSeparator = "";

// Todo el HTML que muestra SurveyJS (elementos `html`, pantalla final, "ya
// respondiste", cargando) pasa por acá. Se limpia al SALIR, con las respuestas
// ya intercaladas: `{pregunta}` en ese HTML se reemplaza sin escapar, y la
// respuesta puede venir de la URL.
const procesarHtml = SurveyModel.prototype.processHtml;
SurveyModel.prototype.processHtml = function (this: SurveyModel, html: string, reason?: string) {
  return limpiarHtml(procesarHtml.call(this, html, reason));
};

// Las escalas (0 a 10, estrellas…) siempre como botones. Por defecto SurveyJS
// las convierte en un desplegable cuando no entran en una línea: en el celular,
// justo donde más se responde, había que abrir una lista para poner un número.
// Ahora pasan a dos líneas (ver `.sd-rating` en globals.css).
const modoEscala = Serializer.findProperty("rating", "displayMode");
if (modoEscala) modoEscala.defaultValue = "buttons";

/** Columna centrada, como la vista previa del editor. A todo el ancho, en una
 *  pantalla grande las preguntas quedaban pegadas al borde izquierdo. Si la
 *  encuesta trae su propio ancho (`width`), se respeta; `widthMode: responsive`
 *  no cuenta como elección, porque el editor lo pone siempre. */
export function centrarEncuesta(survey: SurveyModel, schema: Record<string, unknown> | null | undefined) {
  if (schema?.width || schema?.widthMode === "static") return;
  survey.widthMode = "static";
  survey.width = "760px";
}

