import { contraste } from "@/lib/tinta";
// Normalized builder model and the converters that keep it in sync with the
// standard SurveyJS JSON we persist. The builder edits this friendly shape; we
// serialize to SurveyJS on save and deserialize on load, so the same survey can
// always be opened in the "JSON avanzado" escape hatch or rendered publicly.

export type QuestionType =
  | "text"
  | "email"
  | "comment"
  | "radiogroup"
  | "checkbox"
  | "dropdown"
  | "rating"
  | "boolean"
  | "imagepicker"
  | "videoresponse"
  | "matrix"
  | "ranking"
  | "date"
  | "fileupload"
  | "number" // número (text inputType=number) con mínimo/máximo/paso
  | "slider" // control deslizante nativo de SurveyJS
  | "phone" // teléfono (text inputType=tel) con validación
  | "signature" // firma dibujada (signaturepad de SurveyJS)
  | "consent" // casilla de consentimiento obligatoria (boolean como checkbox)
  | "section"; // separador con título: agrupa las preguntas que le siguen

export interface Choice {
  id: string;
  text: string;
  imageUrl?: string; // imagepicker: image shown for this option
  // Valor que se guarda como respuesta, sólo si es distinto del texto (encuestas
  // hechas por JSON/API). El editor trabaja con textos; se traduce al guardar.
  value?: string | number | boolean;
  // Lo que la opción traía y el editor no conoce (visibleIf, puntaje…).
  extra?: Record<string, any>;
}

export interface RubricItem {
  id: string;
  label: string;
  points: number;
}

export interface BuilderQuestion {
  id: string; // internal, stable across reorders (never persisted)
  type: QuestionType;
  name: string; // SurveyJS field name → response/data column
  title: string;
  description?: string;
  isRequired: boolean;
  placeholder?: string;
  maxLength?: number; // text | comment: max characters allowed (0/undef = sin límite)
  choices?: Choice[]; // radiogroup | checkbox | dropdown
  rateMin?: number; // rating
  rateMax?: number; // rating
  minRateDescription?: string;
  maxRateDescription?: string;
  ratePresentation?: RatePresentation; // rating: how the scale is drawn
  labelTrue?: string; // boolean
  labelFalse?: string; // boolean

  // ---- Evaluation (only meaningful when the survey is an assessment) ----
  gradable?: boolean;
  points?: number;
  grader?: "auto" | "llm";
  // deterministic (grader = auto)
  correctText?: string[]; // radiogroup/dropdown/text/email/comment: acceptable values
  correctChoices?: string[]; // checkbox: correct option texts
  correctOrder?: string[]; // ranking: orden correcto (textos)
  correctMatrix?: Record<string, string>; // matrix: fila → columna correcta
  correctBool?: boolean; // boolean
  correctNumber?: number; // rating
  tolerance?: number; // rating
  partialCredit?: boolean; // checkbox
  caseSensitive?: boolean; // text
  // LLM (grader = llm)
  modelAnswer?: string;
  keyConcepts?: string[];
  rubric?: RubricItem[];
  // Por qué una respuesta no era correcta. `explanations` es por opción (la
  // clave es el texto de la opción); `explanation` vale para toda la pregunta.
  // Lo que escribe el autor le gana al comentario que redacta la IA.
  explanations?: Record<string, string>;
  explanation?: string;
  // Cuándo mostrarle la respuesta correcta a quien respondió. `undefined` =
  // heredar el ajuste de la encuesta; un modo lo fuerza sólo en esta pregunta.
  revealCorrect?: RevealMode;

  // Optional media shown above the question. imageUrl is an asset URL; videoUrl
  // may be a YouTube/Vimeo/mp4 URL or an uploaded video asset.
  imageUrl?: string;
  videoUrl?: string;

  // imagepicker: allow selecting more than one image.
  multiSelect?: boolean;

  // Per-question style overrides (undefined = follow the global design):
  boxOpacity?: number; // 0..1 box transparency for THIS question only
  align?: "left" | "center"; // alignment for THIS question only

  // ---- matrix (grilla de opción única) ----
  matrixRows?: Choice[]; // filas de la grilla (cada una recibe una respuesta)
  matrixColumns?: Choice[]; // columnas = opciones únicas por fila

  // ---- date (fecha) ----
  dateMin?: string; // fecha mínima permitida (YYYY-MM-DD), opcional
  dateMax?: string; // fecha máxima permitida (YYYY-MM-DD), opcional

  // Grupo de sorteo del examen (encGroup): de las preguntas del mismo grupo
  // se muestran N al azar a cada persona (ver evaluation.integrity.groups).
  group?: string;
  // Viene del banco de preguntas (encBankId): junta sus estadísticas.
  bankId?: string;

  // ---- number / slider ----
  numMin?: number;
  numMax?: number;
  numStep?: number;

  // ---- fileupload (subir archivo genérico) ----
  fileMultiple?: boolean; // permitir subir varios archivos
  fileAccept?: string; // tipos aceptados (ej. ".pdf,.docx"); vacío = cualquiera

  // Conditional logic: show this question only when the rule holds.
  visibilityRule?: VisibilityRule;
  // Condición que la regla simple no puede representar (varias preguntas, `and`,
  // `>=`…). Se guarda tal cual y se muestra en el panel.
  visibleIf?: string;
  // Propiedades de SurveyJS que el editor no maneja (validaciones, requiredIf,
  // "Otro"…): se devuelven intactas al guardar.
  extra?: Record<string, any>;

  // Branching: when the answer matches, jump ahead (or finish the survey).
  branching?: BranchRule[];
}

// A branching (skip-logic) rule attached to a question: if the answer matches,
// jump to a later question/section or end the survey right there.
export interface BranchRule {
  id: string;
  operator: LogicOperator;
  value: string; // ignored for empty/notempty
  target: string; // question name to jump to, or "__end__" to finish
}

export const BRANCH_END = "__end__";

// How a rating/NPS scale is presented to the respondent.
export type RatePresentation =
  | "numbers" // classic number row (default)
  | "buttons" // rectangles / pill buttons
  | "buttons-color" // rectangles tinted red→green across the scale
  | "stars" // star rating
  | "smileys" // smiley faces
  | "smileys-color"; // smiley faces tinted red→green

export const RATE_PRESENTATIONS: { id: RatePresentation; label: string }[] = [
  { id: "numbers", label: "Números" },
  { id: "buttons", label: "Rectángulos" },
  { id: "buttons-color", label: "Rectángulos de colores" },
  { id: "stars", label: "Estrellas" },
  { id: "smileys", label: "Caritas" },
  { id: "smileys-color", label: "Caritas de colores" },
];

export type LogicOperator = "=" | "<>" | "contains" | ">" | "<" | "empty" | "notempty";

export interface VisibilityRule {
  questionName: string; // the question this depends on (SurveyJS name)
  operator: LogicOperator;
  value: string; // ignored for empty/notempty
  // La expresión tal como vino, si se escribió fuera del editor. Vale mientras
  // nadie toque la regla: evita reescribir `{edad} = 18` como texto.
  expr?: string;
}

export type Strictness = "indulgente" | "equilibrado" | "estricto";
export type FeedbackTone = "motivador" | "neutral" | "directo";

// Teacher-built grading style for the LLM corrector (the "AI grading" wizard).
export interface AiCriteria {
  enabled: boolean;
  strictness: Strictness;
  focus: string[]; // e.g. ["contenido","claridad","originalidad","ortografía"]
  tone: FeedbackTone;
  instructions: string; // free-text extra guidance
}

export const DEFAULT_AI_CRITERIA: AiCriteria = {
  enabled: false,
  strictness: "equilibrado",
  focus: [],
  tone: "neutral",
  instructions: "",
};

/** Cuándo se le muestra la respuesta correcta a quien se equivocó.
 *  - `always`: apenas ve su corrección.
 *  - `onClose`: recién cuando la encuesta ya no admite respuestas. Evita que
 *    quien terminó primero le pase la clave a quien todavía no rindió.
 *  - `never`: nunca. */
export type RevealMode = "always" | "onClose" | "never";

/** Antes esto era un booleano. Lo guardado con versiones anteriores lo sigue
 *  teniendo así y se lee sin migrar nada (el backend hace lo mismo). */
export function toRevealMode(v: unknown): RevealMode | undefined {
  if (typeof v === "boolean") return v ? "always" : "never";
  return v === "always" || v === "onClose" || v === "never" ? v : undefined;
}

export interface EvaluationSettings {
  enabled: boolean;
  feedbackTiming: "immediate" | "onComplete" | "never";
  passingScore: number;
  showScoreToRespondent: boolean;
  // Cuándo mostrar la respuesta correcta a quien se equivocó. Vale como valor
  // por defecto: cada pregunta puede elegir otro (ver revealCorrect).
  revealCorrect: RevealMode;
  // "on" retiene el comentario que redacta la IA hasta que un corrector lo
  // aprueba o lo reescribe. Lo que escribió el autor nunca se retiene.
  feedbackReview: "off" | "on";
  doublePass: boolean;
  reviewThreshold: number;
  aiCriteria: AiCriteria;
  integrity: {
    shuffleQuestions: boolean;
    shuffleChoices: boolean;
    timeLimitSec: number | null;
    maxAttempts: number;
    // Sorteo: de cada grupo (encGroup de las preguntas), cuántas se muestran.
    groups?: Record<string, number>;
    // Registrar señales de integridad (pestaña, pegado, fuera de tiempo).
    signals?: boolean;
    // Formas fijas (A, B, …): 0 = orden al azar por persona.
    forms?: number;
  };
}

export const DEFAULT_EVALUATION: EvaluationSettings = {
  enabled: false,
  feedbackTiming: "onComplete",
  passingScore: 60,
  showScoreToRespondent: true,
  revealCorrect: "never",
  feedbackReview: "off",
  doublePass: false,
  reviewThreshold: 0.6,
  aiCriteria: { ...DEFAULT_AI_CRITERIA },
  integrity: {
    shuffleQuestions: false,
    shuffleChoices: false,
    timeLimitSec: null,
    maxAttempts: 1,
  },
};

export interface AudioSettings {
  url: string;
  loop: boolean;
  autoplay: boolean; // best-effort; browsers may require a tap first
  volume: number; // 0..1
}

// Visual design of the survey: typography, colors, media and music. Persisted
// inside the SurveyJS theme object (native fields + an `_encuestum` block).
export type PageTransition =
  | "none"
  | "fade"
  | "slide" // desliza desde abajo
  | "slide-left" // desliza lateral
  | "zoom"
  | "flip" // voltea levemente en 3D
  | "blur"; // entra desenfocado

export const PAGE_TRANSITIONS: { id: PageTransition; label: string }[] = [
  { id: "none", label: "Ninguna" },
  { id: "fade", label: "Fundido" },
  { id: "slide", label: "Deslizar ↑" },
  { id: "slide-left", label: "Deslizar ←" },
  { id: "zoom", label: "Zoom" },
  { id: "flip", label: "Voltear" },
  { id: "blur", label: "Desenfoque" },
];

// ── Modo conversacional (chat) ───────────────────────────────────────────────
// Skins de apariencia del chat. Cada uno define un punto de partida (colores,
// forma de burbuja, fondo, layout) que después se puede retocar.
export type ChatSkin =
  | "encuestum"
  | "whatsapp"
  | "telegram"
  | "imessage"
  | "messenger"
  | "slack"
  | "discord"
  | "terminal"
  | "minimal";

export const CHAT_SKINS: { id: ChatSkin; label: string }[] = [
  { id: "encuestum", label: "Encuestum" },
  { id: "whatsapp", label: "WhatsApp" },
  { id: "telegram", label: "Telegram" },
  { id: "imessage", label: "iMessage" },
  { id: "messenger", label: "Messenger" },
  { id: "slack", label: "Slack" },
  { id: "discord", label: "Discord" },
  { id: "terminal", label: "Terminal" },
  { id: "minimal", label: "Minimal" },
];

// Toda la personalización del chat. Se guarda en theme._encuestum.chatOptions.
export interface ChatOptions {
  skin: ChatSkin;
  // Identidad del "bot" / header del chat
  showHeader?: boolean;
  botName?: string;
  botAvatar?: string; // emoji, o URL de asset (imagen)
  botStatus?: string; // subtítulo ("en línea", "responde al instante"…)
  // Burbujas (overrides sobre el skin)
  botBubbleColor?: string;
  userBubbleColor?: string;
  bubbleRadius?: number; // px (0-24)
  tails?: boolean; // colita en las burbujas
  density?: "compact" | "cozy";
  timestamps?: boolean;
  readReceipts?: boolean; // tildes ✓✓
  // Cómo se muestra una pregunta de escala/NPS en el chat.
  ratingStyle?: "scale" | "slider" | "chips";
  // Comportamiento
  quickReplies?: boolean; // opciones/puntaje como chips tocables (no dropdown)
  typingIndicator?: boolean;
  typeOn?: boolean; // efecto de tipeo letra por letra
  autoAdvance?: boolean;
  autoAdvanceMs?: number; // delay del auto-avance (300-1500)
  sound?: boolean; // sonido al llegar cada mensaje
  enterToSend?: boolean;
}

export const DEFAULT_CHAT: ChatOptions = {
  skin: "encuestum",
  showHeader: true,
  botName: "",
  botAvatar: "",
  botStatus: "",
  tails: true,
  density: "cozy",
  ratingStyle: "scale",
  quickReplies: true,
  typingIndicator: true,
  typeOn: false,
  autoAdvance: true,
  autoAdvanceMs: 520,
  sound: false,
  timestamps: false,
  readReceipts: false,
  enterToSend: true,
};

// ── Pantalla de agradecimiento (al completar) ────────────────────────────────
// Íconos predefinidos; también se puede usar un emoji o una imagen (asset URL).
export type ThankYouIcon = "check" | "heart" | "star" | "party" | "trophy" | "none";

export const THANKYOU_ICONS: ThankYouIcon[] = ["check", "heart", "star", "party", "trophy", "none"];

export interface ThankYouCta {
  label: string;
  url: string;
}

// Efecto de festejo al aparecer la pantalla de gracias.
export type CelebrationEffect =
  | "none"
  | "confetti"
  | "emoji"
  | "fireworks"
  | "balloons"
  | "car";

export const CELEBRATIONS: CelebrationEffect[] = [
  "none",
  "confetti",
  "emoji",
  "fireworks",
  "balloons",
  "car",
];

export interface ThankYouConfig {
  title?: string; // encabezado arriba del mensaje (admite tokens {pregunta})
  icon?: string; // ThankYouIcon | emoji | asset URL de imagen
  confetti?: boolean; // LEGACY: si true y no hay `celebration`, equivale a "confetti"
  celebration?: CelebrationEffect; // efecto de festejo al completar
  celebrationEmoji?: string; // emoji para la lluvia (celebration="emoji")
  layout?: "card" | "minimal" | "hero";
  // Colores propios (opcionales; si faltan, hereda el tema de la encuesta)
  bgColor?: string;
  cardColor?: string;
  textColor?: string;
  iconColor?: string;
  image?: string; // imagen/GIF arriba del mensaje (asset URL)
  ctas?: ThankYouCta[]; // botones de acción
  share?: boolean; // fila de "compartir"
  shareText?: string;
  redirectCountdown?: number; // seg. de cuenta regresiva antes de redirigir (0 = salto directo)
  chatMode?: "bubble" | "screen"; // en modo chat: última burbuja o pantalla completa
}

export const DEFAULT_THANKYOU: ThankYouConfig = {
  title: "",
  icon: "check",
  confetti: false,
  celebration: "none",
  celebrationEmoji: "🎉",
  layout: "card",
  ctas: [],
  share: false,
  redirectCountdown: 0,
  chatMode: "bubble",
};

// Pantalla de estado personalizable (analizando / cerrada). Todo opcional: lo
// que quede vacío usa el default (mensaje traducido, colores del tema).
export interface StateScreenConfig {
  title?: string; // encabezado grande (opcional)
  message?: string; // texto principal
  emoji?: string; // emoji/ícono grande (opcional)
  bgColor?: string; // color de fondo (pisa el del tema)
  bgImage?: string; // imagen de fondo a pantalla completa (asset URL)
  textColor?: string; // color del texto (auto por fondo si se omite)
  spinner?: boolean; // "analizando": mostrar el spinner (default true)
  showReason?: boolean; // "cerrada": mostrar además el motivo automático (default true)
}

export interface DesignSettings {
  fontFamily: string; // fuente base (one of FONT_OPTIONS ids)
  // Fuentes por rol (opcionales): si están vacías usan la base. Permiten una
  // tipografía distinta para títulos, preguntas y botones.
  titleFont?: string;
  questionFont?: string;
  buttonFont?: string;
  // Alineación por rol (opcional): vacío = usa la alineación base (`alignment`).
  titleAlign?: "left" | "center";
  questionAlign?: "left" | "center";
  buttonAlign?: "left" | "center";
  mode?: "light" | "dark"; // color scheme of the survey (default light)
  textColor?: string; // question title/description/main text color (overrides mode default)
  transparentQuestions?: boolean; // remove the white card behind questions so the background shows through
  // Surface (color + opacity) of the question/input boxes — for glass looks.
  questionColor?: string; // hex color of the boxes (default white/dark by mode)
  questionOpacity?: number; // 0..1 opacity of the boxes (default 1)
  glass?: boolean; // frosted-glass blur behind the boxes
  // Text typed inside inputs/textareas. Default: auto-readable on the box color
  // (so a white glass box gets dark text even if the question titles are white).
  inputTextColor?: string;
  buttonColor?: string; // navigation buttons color (default: the accent)
  buttonShadow?: boolean; // drop shadow under the navigation buttons
  // Draw a subtle framed container around each question (great separator when
  // the boxes are transparent over a background).
  questionSeparator?: boolean;
  alignment?: "left" | "center"; // title/questions/buttons alignment
  pageTransition?: PageTransition; // screen transition in one-question-per-page
  chat?: boolean; // conversational (Typebot-style) chat skin for the respondent
  chatOptions?: ChatOptions; // customización del modo chat (skin, bot, comportamiento)
  thankYou?: ThankYouConfig; // pantalla de agradecimiento (ícono, confeti, CTAs, colores…)
  grading?: StateScreenConfig; // pantalla mientras se procesa/corrige (evaluaciones con IA)
  closed?: StateScreenConfig; // pantalla cuando la encuesta está cerrada (fecha/cupo/manual)
  backgroundColor?: string;
  backgroundImage?: string; // asset URL (relative /assets/…)
  backgroundOpacity: number; // 0..1
  coverImage?: string; // header/cover image (asset URL)
  logo?: string; // logo shown above the title (asset URL)
  audio?: AudioSettings | null; // background music
}

export const DEFAULT_DESIGN: DesignSettings = {
  fontFamily: "system",
  mode: "light",
  backgroundOpacity: 1,
  audio: null,
};

export interface FontOption {
  id: string;
  label: string;
  css: string; // CSS font-family value
  google?: string; // Google Fonts CSS2 spec (family:wght@...) for curated fonts
  family?: string; // raw Google family name for arbitrary (searched) fonts
  category: "sans" | "serif" | "display" | "mono" | "handwriting";
}

// A broad catalog of Google Fonts families the user can search and apply. Loaded
// on demand (see loadFont) via the tolerant v1 CSS API so missing weights never
// break the stylesheet. The curated FONT_OPTIONS above stay as quick picks.
export const GOOGLE_FONT_FAMILIES: string[] = [
  "Inter", "Roboto", "Open Sans", "Lato", "Montserrat", "Poppins", "Raleway",
  "Nunito", "Nunito Sans", "Work Sans", "DM Sans", "Rubik", "Manrope", "Karla",
  "Mulish", "Quicksand", "Josefin Sans", "Barlow", "Barlow Condensed", "Oswald",
  "Bebas Neue", "Anton", "Archivo", "Archivo Black", "Space Grotesk", "Sora",
  "Outfit", "Figtree", "Plus Jakarta Sans", "Lexend", "Public Sans", "Red Hat Display",
  "Red Hat Text", "IBM Plex Sans", "IBM Plex Serif", "IBM Plex Mono", "Fira Sans",
  "Fira Code", "Source Sans 3", "Source Serif 4", "Source Code Pro", "PT Sans",
  "PT Serif", "Noto Sans", "Noto Serif", "Cabin", "Hind", "Titillium Web",
  "Dosis", "Comfortaa", "Kanit", "Prompt", "Mukta", "Heebo", "Assistant",
  "Signika", "Exo 2", "Teko", "Chivo", "Jost", "Urbanist", "Epilogue", "Onest",
  "Schibsted Grotesk", "Bricolage Grotesque", "Instrument Sans", "Hanken Grotesk",
  "Albert Sans", "Be Vietnam Pro", "Overpass", "Saira", "Saira Condensed",
  "Lora", "Merriweather", "Playfair Display", "PT Serif Caption", "Bitter",
  "Crimson Text", "Crimson Pro", "EB Garamond", "Cormorant", "Cormorant Garamond",
  "Libre Baskerville", "Libre Franklin", "Spectral", "Zilla Slab", "Roboto Slab",
  "Arvo", "Domine", "Frank Ruhl Libre", "Newsreader", "Fraunces", "Petrona",
  "Alegreya", "Alegreya Sans", "Vollkorn", "Cardo", "Neuton", "Gelasio",
  "DM Serif Display", "DM Serif Text", "Abril Fatface", "Bodoni Moda",
  "Marcellus", "Cinzel", "Philosopher", "Yeseva One", "Prata", "Rozha One",
  "Oxygen", "Muli", "Questrial", "Varela Round", "Baloo 2", "Fredoka",
  "Righteous", "Pacifico", "Lobster", "Caveat", "Dancing Script", "Satisfy",
  "Great Vibes", "Sacramento", "Kalam", "Shadows Into Light", "Indie Flower",
  "Permanent Marker", "Amatic SC", "Patrick Hand", "Gochi Hand", "Courgette",
  "Cookie", "Parisienne", "Allura", "Yellowtail", "Cabin Sketch",
  "Space Mono", "JetBrains Mono", "Roboto Mono", "Inconsolata", "Ubuntu Mono",
  "Ubuntu", "Rajdhani", "Orbitron", "Michroma", "Audiowide", "Russo One",
  "Chakra Petch", "Syne", "Unbounded", "Clash Display", "Gantari", "Geist",
  "Playpen Sans", "Gloock", "Della Respira", "Big Shoulders Display",
];

// Build a FontOption for an arbitrary Google family the user searched for.
function _familyFallback(css: string): string {
  const l = css.toLowerCase();
  if (/(display|black|fat|one$| one$)/.test(l)) return "sans-serif";
  return "sans-serif";
}

export function fontFromFamily(family: string): FontOption {
  return {
    id: family,
    label: family,
    css: `"${family}", ${_familyFallback(family)}`,
    family,
    category: "sans",
  };
}

// Curated typefaces. "system" needs no network; the rest load from Google Fonts.
export const FONT_OPTIONS: FontOption[] = [
  { id: "system", label: "Sistema", css: 'ui-sans-serif, system-ui, -apple-system, "Segoe UI", Roboto, sans-serif', category: "sans" },
  { id: "inter", label: "Inter", css: '"Inter", sans-serif', google: "Inter:wght@400;500;600;700", category: "sans" },
  { id: "poppins", label: "Poppins", css: '"Poppins", sans-serif', google: "Poppins:wght@400;500;600;700", category: "sans" },
  { id: "montserrat", label: "Montserrat", css: '"Montserrat", sans-serif', google: "Montserrat:wght@400;500;600;700", category: "sans" },
  { id: "nunito", label: "Nunito", css: '"Nunito", sans-serif', google: "Nunito:wght@400;600;700;800", category: "sans" },
  { id: "dmsans", label: "DM Sans", css: '"DM Sans", sans-serif', google: "DM+Sans:wght@400;500;700", category: "sans" },
  { id: "spacegrotesk", label: "Space Grotesk", css: '"Space Grotesk", sans-serif', google: "Space+Grotesk:wght@400;500;700", category: "sans" },
  { id: "lora", label: "Lora", css: '"Lora", serif', google: "Lora:wght@400;500;600;700", category: "serif" },
  { id: "merriweather", label: "Merriweather", css: '"Merriweather", serif', google: "Merriweather:wght@400;700", category: "serif" },
  { id: "playfair", label: "Playfair Display", css: '"Playfair Display", serif', google: "Playfair+Display:wght@400;600;700", category: "display" },
  { id: "caveat", label: "Caveat", css: '"Caveat", cursive', google: "Caveat:wght@400;600;700", category: "handwriting" },
  { id: "jetbrains", label: "JetBrains Mono", css: '"JetBrains Mono", monospace', google: "JetBrains+Mono:wght@400;500;700", category: "mono" },
];

export function fontById(id: string): FontOption {
  const curated = FONT_OPTIONS.find((f) => f.id === id);
  if (curated) return curated;
  // An arbitrary Google family (searched by the user) → synthesize its option.
  if (id && id !== "system") return fontFromFamily(id);
  return FONT_OPTIONS[0];
}

export function fontCssFamily(id: string): string {
  return fontById(id).css;
}

// One-click complete looks: accent + font + background. Applied over the current
// design, preserving any uploaded media (cover/logo/background image/audio).
export interface ThemePreset {
  id: string;
  name: string;
  accent: string;
  fontFamily: string;
  backgroundColor: string;
  mode?: "light" | "dark";
}

export const THEME_PRESETS: ThemePreset[] = [
  { id: "coral", name: "Coral", accent: "#e25a4e", fontFamily: "inter", backgroundColor: "#fff7f5" },
  { id: "editorial", name: "Editorial", accent: "#1f2937", fontFamily: "playfair", backgroundColor: "#faf6ef" },
  { id: "vibrante", name: "Vibrante", accent: "#ec4899", fontFamily: "poppins", backgroundColor: "#fdf2f8" },
  { id: "corporativo", name: "Corporativo", accent: "#1d4ed8", fontFamily: "inter", backgroundColor: "#f5f8ff" },
  { id: "naturaleza", name: "Naturaleza", accent: "#10b981", fontFamily: "nunito", backgroundColor: "#f0fdf4" },
  { id: "atardecer", name: "Atardecer", accent: "#f59e0b", fontFamily: "montserrat", backgroundColor: "#fffbeb" },
  { id: "indigo", name: "Índigo", accent: "#4f46e5", fontFamily: "dmsans", backgroundColor: "#f5f5ff" },
  { id: "menta", name: "Menta", accent: "#14b8a6", fontFamily: "spacegrotesk", backgroundColor: "#f0fdfa" },
  { id: "grafito", name: "Grafito", accent: "#334155", fontFamily: "inter", backgroundColor: "#f8fafc" },
  { id: "creativo", name: "Creativo", accent: "#8b5cf6", fontFamily: "caveat", backgroundColor: "#faf5ff" },
  { id: "medianoche", name: "Medianoche", accent: "#6366f1", fontFamily: "inter", backgroundColor: "#12151b", mode: "dark" },
  { id: "neon", name: "Neón", accent: "#22d3ee", fontFamily: "spacegrotesk", backgroundColor: "#0f1117", mode: "dark" },
  { id: "carbon", name: "Carbón", accent: "#f97316", fontFamily: "montserrat", backgroundColor: "#17181c", mode: "dark" },
];

export function applyThemePreset(design: DesignSettings, preset: ThemePreset): DesignSettings {
  return {
    ...design,
    fontFamily: preset.fontFamily,
    backgroundColor: preset.backgroundColor,
    mode: preset.mode ?? "light",
    // A preset defines its own scheme; clear any manual text-color override so
    // the mode's readable default applies.
    textColor: undefined,
  };
}

export interface BuilderState {
  title: string;
  description: string;
  accent: string;
  onePerPage: boolean; // Typeform-style one question per screen
  showProgress: boolean; // show "Pregunta X de Y" (only meaningful with onePerPage)
  opensAt: string | null; // ISO datetime; la encuesta no abre hasta este momento
  closesAt: string | null; // ISO datetime; auto-close after this moment
  maxResponses: number | null; // auto-close after this many responses
  maxAttempts: number | null; // intentos por persona (null = sin límite)
  thankyouMessage: string; // mensaje de agradecimiento al terminar (vacío = por defecto)
  gradingMessage: string; // texto mientras se procesa/corrige la respuesta (vacío = por defecto)
  redirectUrl: string; // al enviar, se redirige a esta URL (vacío = sin redirección)
  questions: BuilderQuestion[];
  evaluation: EvaluationSettings;
  design: DesignSettings;
  // SurveyJS elements the visual builder can't represent (e.g. matrix, panel,
  // file upload). Carried verbatim and re-appended on save so opening a survey
  // in the visual editor never silently drops advanced JSON.
  passthrough: Record<string, any>[];
  // Propiedades de la encuesta que el editor no maneja (variables calculadas,
  // saltos escritos a mano, final propio…): se devuelven intactas al guardar.
  schemaExtra?: Record<string, any>;
}

export interface QuestionTypeMeta {
  type: QuestionType;
  label: string;
  hint: string;
  hasChoices: boolean;
}

// Order here is the order shown in the "add question" palette.
export const QUESTION_TYPES: QuestionTypeMeta[] = [
  { type: "text", label: "Texto corto", hint: "Una línea", hasChoices: false },
  { type: "comment", label: "Texto largo", hint: "Párrafo", hasChoices: false },
  { type: "email", label: "Email", hint: "Con validación", hasChoices: false },
  { type: "radiogroup", label: "Opción única", hint: "Elegir una", hasChoices: true },
  { type: "checkbox", label: "Opción múltiple", hint: "Elegir varias", hasChoices: true },
  { type: "dropdown", label: "Desplegable", hint: "Lista larga", hasChoices: true },
  { type: "rating", label: "Escala / NPS", hint: "0 a 10", hasChoices: false },
  { type: "boolean", label: "Sí / No", hint: "Booleano", hasChoices: false },
  { type: "imagepicker", label: "Opción con imágenes", hint: "Elegir por imagen", hasChoices: true },
  { type: "videoresponse", label: "Respuesta en video", hint: "Grabar o subir", hasChoices: false },
  // La matriz maneja su propio editor de filas/columnas, así que hasChoices: false.
  { type: "matrix", label: "Matriz", hint: "Grilla de opción única", hasChoices: false },
  { type: "ranking", label: "Ranking", hint: "Ordenar opciones", hasChoices: true },
  { type: "date", label: "Fecha", hint: "Selector de fecha", hasChoices: false },
  { type: "fileupload", label: "Subir archivo", hint: "Adjuntar archivo", hasChoices: false },
  { type: "number", label: "Número", hint: "Con mínimo y máximo", hasChoices: false },
  { type: "slider", label: "Deslizador", hint: "Elegir un valor", hasChoices: false },
  { type: "phone", label: "Teléfono", hint: "Con validación", hasChoices: false },
  { type: "signature", label: "Firma", hint: "Dibujar a mano", hasChoices: false },
  { type: "consent", label: "Consentimiento", hint: "Casilla obligatoria", hasChoices: false },
  { type: "section", label: "Sección", hint: "Agrupa preguntas", hasChoices: false },
];

export const QUESTION_TYPE_LABEL: Record<QuestionType, string> = Object.fromEntries(
  QUESTION_TYPES.map((q) => [q.type, q.label])
) as Record<QuestionType, string>;

/** Al cambiar las opciones, arrastra las marcas de "respuesta correcta" y las
 *  explicaciones de cada opción.
 *
 *  Las correctas se guardan por TEXTO, no por id. Si después se renombra una
 *  opción, el texto viejo queda marcado como correcto para siempre y ya no
 *  aparece en ninguna lista: nadie puede elegirlo nunca más. Con crédito parcial
 *  eso divide el puntaje por un total que incluye respuestas imposibles, y un
 *  examen contestado perfecto da menos de 100%.
 *
 *  Las opciones sí tienen id estable, así que una renombrada se puede seguir: la
 *  marca la acompaña. Una borrada pierde su marca, que es lo correcto. */
export function arrastrarCorrectas(
  q: BuilderQuestion,
  nuevas: Choice[]
): Partial<BuilderQuestion> {
  const anteriores = q.choices ?? [];
  const vigentes = new Set(nuevas.map((c) => c.text));
  // El texto nuevo de una marca, o undefined si su opción se borró.
  const seguir = (marca: string): string | undefined => {
    if (vigentes.has(marca)) return marca; // la opción sigue igual
    const antes = anteriores.find((c) => c.text === marca);
    return antes && nuevas.find((c) => c.id === antes.id)?.text;
  };
  const lista = (marcas: string[]) => [
    ...new Set(marcas.map(seguir).filter((x): x is string => x !== undefined)),
  ];

  const out: Partial<BuilderQuestion> = {};
  if (q.correctChoices?.length) out.correctChoices = lista(q.correctChoices);
  // Opción única y desplegable guardan la correcta en correctText.
  if (q.correctText?.length) out.correctText = lista(q.correctText);
  if (q.correctOrder?.length) out.correctOrder = lista(q.correctOrder);
  if (q.explanations && Object.keys(q.explanations).length)
    out.explanations = Object.fromEntries(
      Object.entries(q.explanations).flatMap(([k, v]) => {
        const nueva = seguir(k);
        return nueva === undefined ? [] : [[nueva, v]];
      })
    );
  return out;
}

/** El tipo de pregunta en castellano, para mostrarle a una persona.
 *  `radiogroup` no le dice nada a quien corrige; "Opción única", sí.
 *
 *  Si el tipo no está en el catálogo -- una encuesta importada puede traer
 *  tipos de SurveyJS que el editor no ofrece -- devuelve el tipo crudo: es feo,
 *  pero menos inútil que una celda vacía. */
export function questionTypeLabel(type?: string | null): string {
  if (!type) return "";
  return QUESTION_TYPE_LABEL[type as QuestionType] ?? type;
}

export function typeHasChoices(type: QuestionType): boolean {
  return QUESTION_TYPES.find((q) => q.type === type)?.hasChoices ?? false;
}

// Acento de marca de Encuestum (oliva-limón). Es también el default de las
// encuestas nuevas; el usuario puede elegir cualquier color de la paleta.
const ESCRIBA_CORAL = "#8faf0e";

// Curated palette (Encuestum accent first) + neutral-diverse options.
export const ACCENT_PALETTE: { name: string; value: string }[] = [
  { name: "Oliva Encuestum", value: ESCRIBA_CORAL },
  { name: "Coral", value: "#e25a4e" },
  { name: "Terracota", value: "#e06a3a" },
  { name: "Salmón", value: "#ef8175" },
  { name: "Violeta", value: "#8b5cf6" },
  { name: "Índigo", value: "#4f46e5" },
  { name: "Azul", value: "#3b82f6" },
  { name: "Esmeralda", value: "#10b981" },
  { name: "Ámbar", value: "#f59e0b" },
  { name: "Rosa", value: "#ec4899" },
  { name: "Grafito", value: "#334155" },
];

let _seq = 0;
function uid(prefix: string): string {
  _seq += 1;
  try {
    if (typeof crypto !== "undefined" && crypto.randomUUID) {
      return `${prefix}_${crypto.randomUUID().slice(0, 8)}`;
    }
  } catch {
    /* fall through */
  }
  return `${prefix}_${_seq.toString(36)}_${Math.floor(Math.random() * 1e6).toString(36)}`;
}

export function newChoice(text: string): Choice {
  return { id: uid("c"), text };
}

export function newRubricItem(label: string, points: number): RubricItem {
  return { id: uid("r"), label, points };
}

// A fresh question with sensible, immediately-usable defaults per type.
export function createQuestion(type: QuestionType, index: number): BuilderQuestion {
  const base: BuilderQuestion = {
    id: uid("q"),
    type,
    name: `${type}_${index + 1}`,
    title: defaultTitle(type),
    isRequired: false,
  };

  if (typeHasChoices(type)) {
    // imagepicker arranca con 2 (cada opción lleva imagen, dos alcanzan para
    // empezar); el resto de los tipos de opción, con 3.
    base.choices =
      type === "imagepicker"
        ? [newChoice("Opción 1"), newChoice("Opción 2")]
        : [newChoice("Opción 1"), newChoice("Opción 2"), newChoice("Opción 3")];
  }
  if (type === "rating") {
    base.rateMin = 0;
    base.rateMax = 10;
    base.minRateDescription = "Nada probable";
    base.maxRateDescription = "Muy probable";
  }
  if (type === "boolean") {
    base.labelTrue = "Sí";
    base.labelFalse = "No";
  }
  if (type === "comment") {
    base.placeholder = "Escribí tu respuesta…";
  }
  if (type === "matrix") {
    base.matrixRows = [newChoice("Fila 1"), newChoice("Fila 2")];
    base.matrixColumns = [
      newChoice("Columna 1"),
      newChoice("Columna 2"),
      newChoice("Columna 3"),
    ];
  }
  if (type === "ranking") {
    base.choices = [newChoice("Opción 1"), newChoice("Opción 2"), newChoice("Opción 3")];
  }
  if (type === "slider") {
    base.numMin = 0;
    base.numMax = 100;
    base.numStep = 1;
  }
  if (type === "consent") {
    base.isRequired = true;
  }
  if (type === "fileupload") {
    base.fileMultiple = false;
    base.fileAccept = "";
  }
  return base;
}

// Convert an AI-generated question into a builder question, wiring its answer
// key / rubric so it's gradable out of the box (author reviews before saving).
export function generatedToQuestion(gen: any, index: number): BuilderQuestion {
  const rawType = String(gen?.type || "comment");
  const type: QuestionType = (
    ["radiogroup", "checkbox", "dropdown", "comment", "text", "boolean", "rating", "ranking", "matrix"].includes(rawType)
      ? rawType
      : "comment"
  ) as QuestionType;

  const q = createQuestion(type, index);
  q.title = gen?.title || q.title;
  q.gradable = true;
  q.points = Number(gen?.points) || 1;

  const choiceTexts: string[] = Array.isArray(gen?.choices) ? gen.choices.map(String) : [];
  if (typeHasChoices(type) && choiceTexts.length) {
    q.choices = choiceTexts.map((t) => newChoice(t));
  }

  const correctIdx: number[] = Array.isArray(gen?.correctIndices)
    ? gen.correctIndices
    : [];

  if (type === "ranking") {
    // La IA devuelve los elementos en el orden correcto: se muestran
    // corridos (rotación) para no regalar la respuesta, y el orden correcto
    // queda en la clave.
    q.grader = "auto";
    q.correctOrder = [...choiceTexts];
    const k = choiceTexts.length > 1 ? 1 + (index % (choiceTexts.length - 1)) : 0;
    q.choices = [...choiceTexts.slice(k), ...choiceTexts.slice(0, k)].map((x) => newChoice(x));
    q.partialCredit = true;
  } else if (type === "matrix") {
    const filas: string[] = Array.isArray(gen?.rows) ? gen.rows.map(String) : [];
    const cols: string[] = Array.isArray(gen?.columns) ? gen.columns.map(String) : [];
    const idx: number[] = Array.isArray(gen?.correctColumns) ? gen.correctColumns : [];
    q.matrixRows = filas.map((x) => newChoice(x));
    q.matrixColumns = cols.map((x) => newChoice(x));
    q.grader = "auto";
    q.partialCredit = true;
    q.correctMatrix = Object.fromEntries(
      filas.map((f, i) => [f, cols[idx[i]]]).filter(([, c]) => c !== undefined)
    );
  } else if (type === "radiogroup" || type === "dropdown") {
    q.grader = "auto";
    q.correctText = correctIdx.length ? [choiceTexts[correctIdx[0]]].filter(Boolean) : [];
  } else if (type === "checkbox") {
    q.grader = "auto";
    q.correctChoices = correctIdx.map((i) => choiceTexts[i]).filter(Boolean);
  } else if (type === "boolean") {
    q.grader = "auto";
    q.correctBool = String(gen?.modelAnswer).toLowerCase().includes("true");
  } else if (type === "rating") {
    q.grader = "auto";
    q.correctNumber = Number(gen?.modelAnswer) || undefined;
  } else if (type === "text" && Array.isArray(gen?.acceptableAnswers) && gen.acceptableAnswers.length) {
    // Respuesta corta: corrección automática contra las formas aceptables.
    q.grader = "auto";
    q.correctText = gen.acceptableAnswers.map(String).filter((s: string) => s.trim() !== "");
  } else {
    q.grader = "llm";
    q.modelAnswer = gen?.modelAnswer || "";
    q.keyConcepts = Array.isArray(gen?.keyConcepts) ? gen.keyConcepts : [];
    q.rubric = Array.isArray(gen?.rubric)
      ? gen.rubric.map((r: any) => newRubricItem(r.label ?? "", Number(r.points) || 0))
      : [];
  }
  // Por qué cada distractor es incorrecto, generado en la misma llamada.
  if (Array.isArray(gen?.explanations) && gen.explanations.length) {
    const expl: { option?: unknown; why_wrong?: unknown }[] = gen.explanations;
    q.explanations = Object.fromEntries(
      expl.filter((e) => e?.option && e?.why_wrong).map((e) => [String(e.option), String(e.why_wrong)])
    );
  }
  return q;
}

function defaultTitle(type: QuestionType): string {
  switch (type) {
    case "section":
      return "Nueva sección";
    case "text":
      return "¿Cuál es tu respuesta?";
    case "email":
      return "¿Cuál es tu email?";
    case "comment":
      return "Contanos más";
    case "radiogroup":
      return "Elegí una opción";
    case "checkbox":
      return "Elegí las que apliquen";
    case "dropdown":
      return "Seleccioná una opción";
    case "rating":
      return "¿Qué tan probable es que nos recomiendes?";
    case "boolean":
      return "¿Estás de acuerdo?";
    case "imagepicker":
      return "Elegí una imagen";
    case "videoresponse":
      return "Grabá o subí tu respuesta en video";
    case "matrix":
      return "Valorá cada fila";
    case "ranking":
      return "Ordená las opciones por preferencia";
    case "date":
      return "Elegí una fecha";
    case "fileupload":
      return "Subí un archivo";
    case "number":
      return "Ingresá un número";
    case "slider":
      return "Elegí un valor";
    case "phone":
      return "Tu teléfono";
    case "signature":
      return "Firmá acá";
    case "consent":
      return "Leí y acepto los términos y condiciones";
    default:
      return "Pregunta";
  }
}

// ---- Serialization: builder → SurveyJS JSON --------------------------------

// Turn a visibility rule into a SurveyJS `visibleIf` expression.
export function ruleToExpr(rule: VisibilityRule): string {
  const q = `{${rule.questionName}}`;
  const esc = (v: string) => String(v).replace(/'/g, "\\'");
  const num = (v: string) => (Number.isFinite(Number(v)) ? Number(v) : 0);
  switch (rule.operator) {
    case "empty":
      return `${q} empty`;
    case "notempty":
      return `${q} notempty`;
    case "contains":
      return `${q} contains '${esc(rule.value)}'`;
    case ">":
      return `${q} > ${num(rule.value)}`;
    case "<":
      return `${q} < ${num(rule.value)}`;
    case "<>":
      return `${q} <> '${esc(rule.value)}'`;
    default:
      return `${q} = '${esc(rule.value)}'`;
  }
}

// Translate our RatePresentation into SurveyJS rating props. "stars"/"smileys"
// ignore rateMin/ratemax labels but keep the numeric scale.
function applyRatePresentation(el: Record<string, any>, p: RatePresentation): void {
  switch (p) {
    case "buttons":
      el.displayMode = "buttons";
      break;
    case "buttons-color":
      el.displayMode = "buttons";
      el.rateColorMode = "scale";
      break;
    case "stars":
      el.rateType = "stars";
      break;
    case "smileys":
      el.rateType = "smileys";
      break;
    case "smileys-color":
      el.rateType = "smileys";
      el.scaleColorMode = "colored";
      break;
    case "numbers":
    default:
      break;
  }
}

// Read SurveyJS rating props back into our RatePresentation.
function ratePresentationOf(el: Record<string, any>): RatePresentation {
  if (el.rateType === "stars") return "stars";
  if (el.rateType === "smileys") {
    return el.scaleColorMode === "colored" ? "smileys-color" : "smileys";
  }
  if (el.displayMode === "buttons") {
    return el.rateColorMode === "scale" ? "buttons-color" : "buttons";
  }
  return "numbers";
}

// ---- Opciones: el editor usa el texto; lo guardado, el valor ----------------

const textoAValor = (choices: Choice[] | undefined, texto: string) => {
  const c = (choices ?? []).find((x) => x.text === texto);
  return c?.value ?? texto;
};

const valorATexto = (choices: Choice[] | undefined, valor: unknown): string => {
  const c = (choices ?? []).find((x) => x.value !== undefined && String(x.value) === String(valor));
  return c ? c.text : String(valor);
};

const conValores = (choices: Choice[] | undefined) =>
  (choices ?? []).some((c) => c.value !== undefined);

/** Una opción de SurveyJS: el texto solo, o el objeto si trae algo más. */
function choiceToItem(c: Choice): string | Record<string, any> {
  if (c.value === undefined && !c.extra) return c.text;
  return { value: c.value ?? c.text, text: c.text, ...c.extra };
}

function itemToChoice(item: any): Choice {
  if (!item || typeof item !== "object") return newChoice(String(item ?? ""));
  const { value, text, ...extra } = item;
  const c = newChoice(String(text ?? value ?? ""));
  if (value !== undefined && value !== c.text) c.value = value;
  if (Object.keys(extra).length) c.extra = extra;
  return c;
}

/** La expresión de una regla, con el valor guardado de la opción elegida. */
function reglaAExpr(rule: VisibilityRule, questions: BuilderQuestion[]): string {
  if (rule.expr) return rule.expr;
  const ref = questions.find((x) => x.name === rule.questionName);
  return ruleToExpr({ ...rule, value: String(textoAValor(ref?.choices, rule.value)) });
}

const EXPR_SIMPLE =
  /^\s*\{([^{}]+)\}\s*(?:(empty|notempty)|(<>|!=|==?|>|<|contains)\s*('(?:[^'\\]|\\.)*'|"(?:[^"\\]|\\.)*"|-?\d+(?:\.\d+)?|true|false))\s*$/i;

/** Lee una condición de una sola comparación. Null si es más compleja. */
function exprARegla(expr: string, questions: BuilderQuestion[]): VisibilityRule | null {
  const m = EXPR_SIMPLE.exec(expr);
  if (!m) return null;
  const ref = questions.find((x) => x.name === m[1].trim());
  if (!ref || ref.type === "section") return null;
  const op = (m[2] ?? m[3]).toLowerCase();
  const literal = m[4] ?? "";
  const valor = /^['"]/.test(literal) ? literal.slice(1, -1).replace(/\\(.)/g, "$1") : literal;
  const rule: VisibilityRule = {
    questionName: ref.name,
    operator: (op === "!=" ? "<>" : op === "==" ? "=" : op) as LogicOperator,
    value: m[2] ? "" : valorATexto(ref.choices, valor),
  };
  if (reglaAExpr(rule, questions) !== expr) rule.expr = expr;
  return rule;
}

/** Al renombrar una opción, las condiciones que la usan la siguen: si no,
 *  quedaban esperando un texto que ya nadie puede elegir. */
export function seguirRenombradas(
  questions: BuilderQuestion[],
  q: BuilderQuestion,
  nuevas: Choice[]
): BuilderQuestion[] {
  const cambio = new Map<string, string>();
  for (const c of q.choices ?? []) {
    const n = nuevas.find((x) => x.id === c.id);
    const repetida = (q.choices ?? []).some((x) => x.id !== c.id && x.text === c.text);
    if (n && n.text !== c.text && !repetida) cambio.set(c.text, n.text);
  }
  if (!cambio.size) return questions;
  return questions.map((x) => {
    const regla = x.visibilityRule;
    const nuevoValor = regla?.questionName === q.name ? cambio.get(regla.value) : undefined;
    const saltos =
      x.id === q.id && x.branching?.some((b) => cambio.has(b.value))
        ? x.branching.map((b) => ({ ...b, value: cambio.get(b.value) ?? b.value }))
        : undefined;
    if (nuevoValor === undefined && !saltos) return x;
    return {
      ...x,
      ...(nuevoValor !== undefined ? { visibilityRule: { ...regla!, value: nuevoValor } } : {}),
      ...(saltos ? { branching: saltos } : {}),
    };
  });
}

/** Lo que el editor escribe para cada tipo. El resto de las propiedades de un
 *  elemento se conserva en `extra`. */
const CLAVES_COMUNES = [
  "type", "name", "title", "description", "isRequired", "placeholder", "visibleIf",
  "encVisibility", "encBranching", "encGroup", "encBankId", "encBoxOpacity", "encAlign",
];
const CLAVES_POR_TIPO: Partial<Record<QuestionType, string[]>> = {
  text: ["maxLength"],
  comment: ["maxLength"],
  email: ["inputType"],
  radiogroup: ["choices"],
  checkbox: ["choices"],
  dropdown: ["choices"],
  ranking: ["choices"],
  imagepicker: ["choices", "multiSelect"],
  rating: ["rateMin", "rateMax", "rateCount", "minRateDescription", "maxRateDescription",
    "displayMode", "rateType", "rateColorMode", "scaleColorMode"],
  boolean: ["labelTrue", "labelFalse"],
  matrix: ["rows", "columns"],
  date: ["inputType", "min", "max"],
  number: ["inputType", "min", "max", "step"],
  slider: ["min", "max", "step"],
  phone: ["inputType", "encType"],
  consent: ["renderAs", "titleLocation", "label", "encConsent"],
  fileupload: ["_encFile", "allowMultiple", "acceptedTypes", "storeDataAsText"],
};

/** Lo que sólo tiene sentido en el "file" con que se guardaban los videos viejos:
 *  al abrirse pasan a "videoresponse", que no lo usa. */
const CLAVES_VIDEO_VIEJO = [
  "_encVideo", "sourceType", "acceptedTypes", "storeDataAsText", "allowMultiple", "maxSize",
  "needConfirmRemoveFile",
];

function extrasDe(
  el: Record<string, any>,
  type: QuestionType,
  ajenas: string[] = []
): Record<string, any> | undefined {
  const propias = new Set([...CLAVES_COMUNES, ...(CLAVES_POR_TIPO[type] ?? []), ...ajenas]);
  const extra = Object.fromEntries(Object.entries(el).filter(([k]) => !propias.has(k)));
  return Object.keys(extra).length ? extra : undefined;
}

function questionToElement(q: BuilderQuestion, questions: BuilderQuestion[]): Record<string, any> {
  // email y date se serializan como un "text" de SurveyJS con inputType propio;
  // fileupload es el "file" nativo de SurveyJS.
  const surveyType =
    q.type === "email" || q.type === "date" || q.type === "number" || q.type === "phone"
      ? "text"
      : q.type === "fileupload"
        ? "file"
        : q.type === "signature"
          ? "signaturepad"
          : q.type === "consent"
            ? "boolean"
            : q.type;
  const el: Record<string, any> = {
    type: surveyType,
    name: q.name,
    title: q.title,
  };
  // "videoresponse" is our custom SurveyJS question (webcam recorder + upload);
  // its renderer stores the uploaded video's public URL as the answer.
  // Registered in VideoResponseQuestion.tsx.
  if (q.visibilityRule && q.visibilityRule.questionName) {
    el.visibleIf = reglaAExpr(q.visibilityRule, questions);
    // Kept so the visual builder can round-trip the structured rule.
    const { questionName, operator, value } = q.visibilityRule;
    el.encVisibility = { questionName, operator, value };
  } else if (q.visibleIf) {
    el.visibleIf = q.visibleIf;
  }
  if (q.description) el.description = q.description;
  if (q.isRequired) el.isRequired = true;
  if (q.type === "email") {
    el.inputType = "email";
    el.autocomplete = "email";
    el.validators = [{ type: "email" }];
  }
  if (q.placeholder) el.placeholder = q.placeholder;
  // Character cap on free-text answers (SurveyJS shows a live counter).
  if ((q.type === "text" || q.type === "comment") && q.maxLength && q.maxLength > 0) {
    el.maxLength = Math.floor(q.maxLength);
  }
  // Per-question style overrides (custom keys; read back from the raw JSON).
  if (typeof q.boxOpacity === "number") {
    el.encBoxOpacity = Math.max(0, Math.min(1, q.boxOpacity));
  }
  if (q.align === "left" || q.align === "center") {
    el.encAlign = q.align;
  }
  // Branching rules round-trip (los triggers reales se generan a nivel survey).
  if (q.branching && q.branching.length) {
    el.encBranching = q.branching;
  }
  if (q.group && q.group.trim()) el.encGroup = q.group.trim();
  if (q.bankId) el.encBankId = q.bankId;
  if (q.type === "imagepicker") {
    el.choices = (q.choices ?? [])
      .map((c) => ({ ...c.extra, value: c.value ?? c.text, text: c.text, imageLink: c.imageUrl || undefined }))
      .filter((c) => c.text.trim() !== "" || c.imageLink);
    el.multiSelect = !!q.multiSelect;
    el.showLabel = true;
    el.imageFit = "cover";
    el.contentMode = "image";
  } else if (typeHasChoices(q.type)) {
    el.choices = (q.choices ?? []).filter((c) => c.text.trim() !== "").map(choiceToItem);
  }
  if (q.type === "rating") {
    el.rateMin = q.rateMin ?? 0;
    el.rateMax = q.rateMax ?? 10;
    if (q.minRateDescription) el.minRateDescription = q.minRateDescription;
    if (q.maxRateDescription) el.maxRateDescription = q.maxRateDescription;
    applyRatePresentation(el, q.ratePresentation ?? "numbers");
  }
  if (q.type === "boolean") {
    el.labelTrue = q.labelTrue ?? "Sí";
    el.labelFalse = q.labelFalse ?? "No";
  }
  if (q.type === "matrix") {
    // Grilla de opción única: filas evaluadas contra columnas (opciones).
    el.rows = (q.matrixRows ?? [])
      .map((r) => ({ value: r.value ?? r.text, text: r.text, ...r.extra }))
      .filter((r) => r.text.trim() !== "");
    el.columns = (q.matrixColumns ?? [])
      .map((c) => ({ value: c.value ?? c.text, text: c.text, ...c.extra }))
      .filter((c) => c.text.trim() !== "");
  }
  if (q.type === "number") {
    el.inputType = "number";
    if (typeof q.numMin === "number") el.min = q.numMin;
    if (typeof q.numMax === "number") el.max = q.numMax;
    if (typeof q.numStep === "number" && q.numStep > 0) el.step = q.numStep;
  }
  if (q.type === "slider") {
    el.min = q.numMin ?? 0;
    el.max = q.numMax ?? 100;
    el.step = q.numStep && q.numStep > 0 ? q.numStep : 1;
    el.sliderType = "single";
  }
  if (q.type === "phone") {
    el.inputType = "tel";
    el.autocomplete = "tel";
    // Dígitos, espacios, guiones, paréntesis y un "+" inicial; 7 a 20 caracteres.
    el.validators = [
      { type: "regex", regex: "^\\+?[0-9 ()\\-]{7,20}$", text: "Ingresá un teléfono válido." },
    ];
    el.encType = "phone";
  }
  if (q.type === "signature") {
    el.signatureWidth = 500;
    el.signatureHeight = 180;
    el.penColor = "#111827";
    el.dataFormat = "png";
  }
  if (q.type === "consent") {
    // Consentimiento = boolean como casilla y obligatorio: no se puede enviar
    // sin marcarla. Qué texto aceptó la persona queda en la versión de la
    // encuesta que contestó (ver backend: survey_versions).
    // SurveyJS sólo muestra el texto junto a la casilla con el título oculto:
    // la frase del título ("Leí y acepto…") pasa a ser el texto de la casilla.
    el.renderAs = "checkbox";
    el.titleLocation = "hidden";
    el.label = q.title;
    el.isRequired = true;
    el.requiredErrorText = "Tenés que aceptar para continuar.";
    el.encConsent = true;
  }
  if (q.type === "date") {
    // Fecha: text de SurveyJS con inputType date (+ min/max opcionales).
    el.inputType = "date";
    if (q.dateMin) el.min = q.dateMin;
    if (q.dateMax) el.max = q.dateMax;
  }
  if (q.type === "fileupload") {
    // Archivo genérico (NO video): marca propia para distinguirlo del video legacy.
    el._encFile = true;
    el.allowMultiple = !!q.fileMultiple;
    if (q.fileAccept && q.fileAccept.trim() !== "") {
      el.acceptedTypes = q.fileAccept.trim();
    }
    el.storeDataAsText = false;
  }
  return { ...el, ...q.extra };
}

// A decorative image element rendered right above its question. Named
// `<question>__img` so deserialization can re-attach it to the question.
function imageCompanion(q: BuilderQuestion): Record<string, any> {
  return {
    type: "image",
    name: `${q.name}__img`,
    imageLink: q.imageUrl,
    imageFit: "cover",
    imageHeight: 200,
    imageWidth: "100%",
  };
}

// Turn a video URL (YouTube / Vimeo / direct file or uploaded asset) into
// responsive embed HTML.
export function buildVideoEmbed(url: string): string {
  const u = (url || "").trim();
  if (!u) return "";
  // Constrained, centered player so the video never dominates the question.
  const frame = (src: string) =>
    `<div style="max-width:440px;margin:4px auto 8px">` +
    `<div style="position:relative;padding-bottom:56.25%;height:0;overflow:hidden;border-radius:12px">` +
    `<iframe src="${src}" style="position:absolute;top:0;left:0;width:100%;height:100%;border:0" ` +
    `allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture" allowfullscreen></iframe></div></div>`;
  const yt = u.match(/(?:youtube\.com\/(?:watch\?v=|embed\/)|youtu\.be\/)([\w-]{11})/);
  if (yt) return frame(`https://www.youtube.com/embed/${yt[1]}`);
  const vimeo = u.match(/vimeo\.com\/(?:video\/)?(\d+)/);
  if (vimeo) return frame(`https://player.vimeo.com/video/${vimeo[1]}`);
  // Direct file or uploaded asset.
  return `<div style="max-width:440px;margin:4px auto 8px"><video controls playsinline preload="metadata" style="width:100%;border-radius:12px;max-height:300px" src="${u}"></video></div>`;
}

// A video element rendered above its question. We keep the original URL in
// `videoLink` so deserialization can recover it (the html is just the embed).
function videoCompanion(q: BuilderQuestion): Record<string, any> {
  return {
    type: "html",
    name: `${q.name}__vid`,
    videoLink: q.videoUrl,
    html: buildVideoEmbed(q.videoUrl || ""),
  };
}

// A question plus its own media (image/video), kept together so per-question
// media renders ONLY with that question.
function questionBlock(q: BuilderQuestion, questions: BuilderQuestion[]): Record<string, any>[] {
  const els: Record<string, any>[] = [];
  if (q.imageUrl) els.push(imageCompanion(q));
  if (q.videoUrl) els.push(videoCompanion(q));
  els.push(questionToElement(q, questions));
  return els;
}

/** Reglas de salto de cada pregunta → triggers de SurveyJS (skip/complete). */
function triggersDeSaltos(questions: BuilderQuestion[]): Record<string, any>[] {
  const triggers: Record<string, any>[] = [];
  for (const q of questions) {
    if (q.type === "section") continue;
    for (const r of q.branching ?? []) {
      if (!r?.target) continue;
      if (!r.value && r.operator !== "empty" && r.operator !== "notempty") continue;
      const expression = reglaAExpr(
        { questionName: q.name, operator: r.operator, value: r.value },
        questions
      );
      if (r.target === BRANCH_END) {
        triggers.push({ type: "complete", expression });
      } else {
        triggers.push({ type: "skip", expression, gotoName: r.target });
      }
    }
  }
  return triggers;
}

export function builderToSchema(state: BuilderState): Record<string, any> {
  // Agrupar la lista plana en secciones (cada marcador "section" abre un grupo).
  type Group = { section: BuilderQuestion | null; items: BuilderQuestion[] };
  const groups: Group[] = [];
  let current: Group = { section: null, items: [] };
  for (const q of state.questions) {
    if (q.type === "section") {
      if (current.section || current.items.length) groups.push(current);
      current = { section: q, items: [] };
    } else {
      current.items.push(q);
    }
  }
  groups.push(current);
  const hasSections = groups.some((g) => g.section);

  const sectionPageMeta = (s: BuilderQuestion) => ({
    ...s.extra,
    title: s.title || undefined,
    description: s.description || undefined,
    // Claves propias para reconstruir los marcadores al reabrir en el builder.
    encSectionTitle: s.title || "",
    encSectionDesc: s.description || "",
  });

  let pages: Record<string, any>[];
  if (state.onePerPage) {
    // One explicit page per question (media travels inside its page). Cada
    // sección agrega una página de portada (título + descripción).
    pages = [];
    let pi = 0;
    for (const g of groups) {
      if (g.section) {
        pi += 1;
        pages.push({
          name: `s${pi}`,
          ...sectionPageMeta(g.section),
          // Un html vacío para que la portada de sección sea una página visible.
          elements: [{ type: "html", name: `${g.section.name}__intro`, html: " " }],
        });
      }
      for (const q of g.items) {
        pi += 1;
        pages.push({ name: `p${pi}`, elements: questionBlock(q, state.questions) });
      }
    }
    if ((state.passthrough ?? []).length) {
      pages.push({ name: "extra", elements: state.passthrough });
    }
    if (pages.length === 0) pages = [{ name: "page1", elements: [] }];
  } else if (hasSections) {
    // Una página por sección (estilo Google Forms: Siguiente entre secciones).
    pages = groups
      .filter((g) => g.section || g.items.length)
      .map((g, i) => ({
        name: `page${i + 1}`,
        ...(g.section ? sectionPageMeta(g.section) : {}),
        elements: g.items.flatMap((q) => questionBlock(q, state.questions)),
      }));
    if ((state.passthrough ?? []).length) {
      if (pages.length === 0) pages = [{ name: "page1", elements: [] }];
      pages[pages.length - 1].elements.push(...(state.passthrough ?? []));
    }
    if (pages.length === 0) pages = [{ name: "page1", elements: [] }];
  } else {
    const elements: Record<string, any>[] = [];
    for (const q of state.questions) elements.push(...questionBlock(q, state.questions));
    elements.push(...(state.passthrough ?? []));
    pages = [{ name: "page1", elements }];
  }

  // Bifurcación: reglas por pregunta → triggers de SurveyJS (skip/complete).
  // Los escritos fuera del editor van primero, como estaban.
  const { triggers: triggersPropios, ...schemaExtra } = state.schemaExtra ?? {};
  const triggers = [...(triggersPropios ?? []), ...triggersDeSaltos(state.questions)];

  const schema: Record<string, any> = {
    title: state.title || undefined,
    description: state.description || undefined,
    showQuestionNumbers: "off",
    showProgressBar: state.onePerPage && state.showProgress ? "top" : "off",
    progressBarType: "pages",
    widthMode: "responsive",
    completedHtml: "<h3>¡Gracias por responder! 🙌</h3>",
    // Con secciones hay varias páginas aunque NO sea una-pregunta-por-pantalla;
    // guardamos el modo explícito para no inferirlo mal al reabrir.
    encOnePerPage: !!state.onePerPage,
    ...schemaExtra,
    pages,
  };
  if (triggers.length) schema.triggers = triggers;
  if (state.design?.logo) {
    schema.logo = state.design.logo;
    schema.logoPosition = "left";
    schema.logoFit = "contain";
    schema.logoHeight = "56px";
  }
  return schema;
}

// ---- Deserialization: SurveyJS JSON → builder ------------------------------

function elementToQuestion(el: Record<string, any>, index: number): BuilderQuestion | null {
  const rawType = el?.type as string;
  const isEmail = rawType === "text" && el?.inputType === "email";
  const isDate = rawType === "text" && el?.inputType === "date";
  // Un "file" de SurveyJS es video legacy SOLO si trae la marca `_encVideo` o
  // acceptedTypes con "video"; en cualquier otro caso es un fileupload genérico.
  const isLegacyVideo =
    rawType === "file" &&
    (el?._encVideo === true ||
      (typeof el?.acceptedTypes === "string" && el.acceptedTypes.includes("video")));
  const isFileUpload = rawType === "file" && !isLegacyVideo;
  const isNumber = rawType === "text" && el?.inputType === "number";
  const isPhone = rawType === "text" && (el?.inputType === "tel" || el?.encType === "phone");
  // Sólo con la marca propia: un sí/no de otra herramienta dibujado como casilla
  // no es un consentimiento, y tratarlo así lo volvía obligatorio.
  const isConsent = rawType === "boolean" && el?.encConsent === true;
  const type: QuestionType = (
    rawType === "videoresponse" || isLegacyVideo
      ? "videoresponse"
      : isFileUpload
        ? "fileupload"
        : isEmail
          ? "email"
          : isDate
            ? "date"
            : isNumber
              ? "number"
              : isPhone
                ? "phone"
                : isConsent
                  ? "consent"
                  : rawType === "signaturepad"
                    ? "signature"
                    : rawType
  ) as QuestionType;

  const supported: QuestionType[] = [
    "text",
    "email",
    "comment",
    "radiogroup",
    "checkbox",
    "dropdown",
    "rating",
    "boolean",
    "imagepicker",
    "videoresponse",
    "matrix",
    "ranking",
    "date",
    "fileupload",
    "number",
    "slider",
    "phone",
    "signature",
    "consent",
  ];
  if (!supported.includes(type)) return null;

  const q: BuilderQuestion = {
    id: uid("q"),
    type,
    name: el.name || `${type}_${index + 1}`,
    title: el.title || el.name || `Pregunta ${index + 1}`,
    description: el.description || undefined,
    isRequired: !!el.isRequired,
    placeholder: el.placeholder || undefined,
    maxLength:
      typeof el.maxLength === "number" && el.maxLength > 0 ? el.maxLength : undefined,
    boxOpacity:
      typeof el.encBoxOpacity === "number" ? el.encBoxOpacity : undefined,
    align: el.encAlign === "left" || el.encAlign === "center" ? el.encAlign : undefined,
    group: typeof el.encGroup === "string" && el.encGroup ? el.encGroup : undefined,
    bankId: typeof el.encBankId === "string" && el.encBankId ? el.encBankId : undefined,
  };

  q.extra = extrasDe(el, type, isLegacyVideo ? CLAVES_VIDEO_VIEJO : []);
  if (Array.isArray(el.encBranching) && el.encBranching.length) {
    q.branching = el.encBranching as BranchRule[];
  }

  if (type === "imagepicker" && Array.isArray(el.choices)) {
    q.choices = el.choices.map((c: any) => {
      const { imageLink, ...resto } = c && typeof c === "object" ? c : { value: c };
      const ch = itemToChoice(resto);
      if (imageLink) ch.imageUrl = imageLink;
      return ch;
    });
    q.multiSelect = !!el.multiSelect;
  } else if (typeHasChoices(type) && Array.isArray(el.choices)) {
    q.choices = el.choices.map(itemToChoice);
  }
  if (type === "rating") {
    // Sin límites escritos valen los de SurveyJS (1 a 5), que es lo que ve quien
    // responde.
    q.rateMin = typeof el.rateMin === "number" ? el.rateMin : 1;
    q.rateMax =
      typeof el.rateMax === "number"
        ? el.rateMax
        : typeof el.rateCount === "number"
          ? q.rateMin + el.rateCount - 1
          : Math.max(5, q.rateMin + 1);
    q.minRateDescription = el.minRateDescription || undefined;
    q.maxRateDescription = el.maxRateDescription || undefined;
    q.ratePresentation = ratePresentationOf(el);
  }
  if (type === "boolean") {
    q.labelTrue = el.labelTrue || "Sí";
    q.labelFalse = el.labelFalse || "No";
  }
  if (type === "matrix") {
    q.matrixRows = Array.isArray(el.rows) ? el.rows.map(itemToChoice) : [];
    q.matrixColumns = Array.isArray(el.columns) ? el.columns.map(itemToChoice) : [];
  }
  if (type === "date") {
    q.dateMin = typeof el.min === "string" ? el.min : undefined;
    q.dateMax = typeof el.max === "string" ? el.max : undefined;
  }
  if (type === "fileupload") {
    q.fileMultiple = !!el.allowMultiple;
    q.fileAccept = typeof el.acceptedTypes === "string" ? el.acceptedTypes : "";
  }
  if (type === "number" || type === "slider") {
    q.numMin = typeof el.min === "number" ? el.min : undefined;
    q.numMax = typeof el.max === "number" ? el.max : undefined;
    q.numStep = typeof el.step === "number" ? el.step : undefined;
  }
  if (type === "consent") {
    q.isRequired = true;
  }
  return q;
}

/** Las condiciones de una página suelta pasan a su contenido, porque al guardar
 *  las páginas se arman de nuevo. Se ve o se edita si lo permiten las dos; es
 *  obligatoria si lo pide cualquiera. */
function heredarDePagina(page: Record<string, any>, el: Record<string, any>): Record<string, any> {
  const out = { ...el };
  for (const [clave, op] of [["visibleIf", "and"], ["enableIf", "and"], ["requiredIf", "or"]]) {
    const dePagina = page[clave];
    if (typeof dePagina !== "string" || !dePagina) continue;
    out[clave] = el[clave] ? `(${dePagina}) ${op} (${el[clave]})` : dePagina;
  }
  return out;
}

export function schemaToBuilder(
  schema: Record<string, any> | null | undefined,
  fallbackTitle: string,
  accent: string,
  evaluation?: Record<string, any> | null
): BuilderState {
  const s = schema && typeof schema === "object" ? schema : {};
  const pages = Array.isArray(s.pages) ? s.pages : [];
  const elements: any[] = pages.flatMap((p: any) =>
    Array.isArray(p?.elements) ? p.elements : []
  );

  const named = (el: any) => (typeof el?.name === "string" ? el.name : "");
  const isImageCompanion = (el: any) => el?.type === "image" && named(el).endsWith("__img");
  const isVideoCompanion = (el: any) => el?.type === "html" && named(el).endsWith("__vid");

  // First pass: collect per-question media links from companion elements.
  const imageByBase: Record<string, string> = {};
  const videoByBase: Record<string, string> = {};
  elements.forEach((el) => {
    if (isImageCompanion(el) && el.imageLink) {
      imageByBase[named(el).slice(0, -"__img".length)] = el.imageLink;
    } else if (isVideoCompanion(el) && el.videoLink) {
      videoByBase[named(el).slice(0, -"__vid".length)] = el.videoLink;
    }
  });

  const isSectionIntro = (el: any) =>
    el?.type === "html" && named(el).endsWith("__intro");

  const contenido = (page: any): any[] =>
    (Array.isArray(page?.elements) ? page.elements : []).filter(
      (el: any) => el && !isImageCompanion(el) && !isVideoCompanion(el) && !isSectionIntro(el)
    );
  // Varias páginas armadas fuera del editor, con más de una pregunta o con
  // título propio: son secciones, no «una pregunta por pantalla».
  // También las que piden contestar al menos una de varias (`requiredIf` en la
  // página): repartido entre las preguntas, las volvería obligatorias a todas.
  const paginasAjenas =
    (typeof s.encOnePerPage !== "boolean" &&
      pages.length > 1 &&
      pages.some((p: any) => contenido(p).length > 1 || p?.title || p?.description)) ||
    pages.some(
      (p: any) => p?.requiredIf && typeof p.encSectionTitle !== "string" && contenido(p).length > 1
    );

  const questions: BuilderQuestion[] = [];
  const passthrough: Record<string, any>[] = [];
  const condiciones = new Map<string, { visibleIf?: string; regla?: VisibilityRule }>();
  let sectionSeq = 0;
  let elIndex = 0;
  for (const page of pages) {
    const esSeccion = typeof page?.encSectionTitle === "string" || paginasAjenas;
    // Página marcada como sección → reinsertamos el marcador en la lista plana.
    if (esSeccion) {
      sectionSeq += 1;
      const { name: _n, title: _t, description: _d, elements: _e, encSectionTitle: _st, encSectionDesc: _sd, ...extra } =
        page;
      questions.push({
        id: uid("q"),
        type: "section",
        name: `section_${sectionSeq}`,
        title: page.encSectionTitle || page.title || "",
        description: page.encSectionDesc || page.description || undefined,
        isRequired: false,
        extra: Object.keys(extra).length ? extra : undefined,
      });
    }
    for (const original of Array.isArray(page?.elements) ? page.elements : []) {
      elIndex += 1;
      if (isImageCompanion(original) || isVideoCompanion(original) || isSectionIntro(original)) continue;
      const el =
        !esSeccion && original && typeof original === "object" ? heredarDePagina(page, original) : original;
      const q = elementToQuestion(el, elIndex);
      if (q) {
        condiciones.set(q.id, { visibleIf: el.visibleIf || undefined, regla: el.encVisibility });
        if (imageByBase[q.name]) q.imageUrl = imageByBase[q.name];
        if (videoByBase[q.name]) q.videoUrl = videoByBase[q.name];
        questions.push(q);
      } else if (el && typeof el === "object") {
        passthrough.push(el);
      }
    }
  }

  // Las condiciones se leen con todas las preguntas ya cargadas: hace falta
  // saber a cuál apuntan y qué opciones tiene.
  for (const q of questions) {
    const { visibleIf, regla } = condiciones.get(q.id) ?? {};
    if (!visibleIf) continue;
    const { expr: _x, ...propia } = regla ?? ({} as VisibilityRule);
    if (propia.questionName && reglaAExpr(propia, questions) === visibleIf) {
      q.visibilityRule = propia;
    } else {
      const leida = exprARegla(visibleIf, questions);
      if (leida) q.visibilityRule = leida;
      else q.visibleIf = visibleIf;
    }
  }

  hydrateGrading(questions, evaluation);

  // Modo explícito si el schema lo trae (los guardados nuevos); si no, la
  // heurística vieja (varias páginas ≈ una-por-pantalla).
  const onePerPage = paginasAjenas
    ? false
    : typeof s.encOnePerPage === "boolean"
      ? s.encOnePerPage
      : pages.length > 1 ||
        s.showProgressBar === "top" ||
        s.questionsOnPageMode === "questionPerPage";
  const showProgress =
    s.showProgressBar === undefined ? true : s.showProgressBar !== "off";

  const {
    title: _t, description: _d, pages: _p, encOnePerPage: _o, showProgressBar: _pb,
    logo: _l, logoPosition: _lp, logoFit: _lf, logoHeight: _lh, triggers: _tr,
    ...schemaExtra
  } = s;
  const generados = new Set(
    triggersDeSaltos(questions).map((x) => `${x.type}|${x.expression}|${x.gotoName ?? ""}`)
  );
  const ajenos = (Array.isArray(s.triggers) ? s.triggers : []).filter(
    (x: any) => !generados.has(`${x?.type}|${x?.expression}|${x?.gotoName ?? ""}`)
  );
  if (ajenos.length) schemaExtra.triggers = ajenos;

  return {
    title: s.title || fallbackTitle || "",
    description: s.description || "",
    accent,
    onePerPage,
    showProgress,
    opensAt: null,
    closesAt: null,
    maxResponses: null,
    maxAttempts: null,
    thankyouMessage: "",
    gradingMessage: "",
    redirectUrl: "",
    questions,
    evaluation: hydrateEvaluationSettings(evaluation),
    design: { ...DEFAULT_DESIGN },
    passthrough,
    schemaExtra,
  };
}

function hydrateEvaluationSettings(
  evaluation?: Record<string, any> | null
): EvaluationSettings {
  if (!evaluation || typeof evaluation !== "object") {
    return { ...DEFAULT_EVALUATION, integrity: { ...DEFAULT_EVALUATION.integrity } };
  }
  const ai = evaluation.aiCriteria || {};
  return {
    enabled: !!evaluation.enabled,
    feedbackTiming: evaluation.feedbackTiming ?? "onComplete",
    passingScore: evaluation.passingScore ?? 60,
    showScoreToRespondent: evaluation.showScoreToRespondent ?? true,
    revealCorrect: toRevealMode(evaluation.revealCorrect) ?? "never",
    feedbackReview: evaluation.feedbackReview === "on" ? "on" : "off",
    doublePass: !!evaluation.doublePass,
    reviewThreshold: evaluation.reviewThreshold ?? 0.6,
    aiCriteria: {
      enabled: !!ai.enabled,
      strictness: ai.strictness ?? "equilibrado",
      focus: Array.isArray(ai.focus) ? ai.focus : [],
      tone: ai.tone ?? "neutral",
      instructions: ai.instructions ?? "",
    },
    integrity: {
      shuffleQuestions: !!evaluation.integrity?.shuffleQuestions,
      shuffleChoices: !!evaluation.integrity?.shuffleChoices,
      timeLimitSec: evaluation.integrity?.timeLimitSec ?? null,
      maxAttempts: evaluation.integrity?.maxAttempts ?? 1,
      groups: evaluation.integrity?.groups ?? {},
      signals: !!evaluation.integrity?.signals,
      forms: Number(evaluation.integrity?.forms) || 0,
    },
  };
}

// Copy saved per-question grading config back onto the builder questions.
/** La clave de corrección se guarda por VALOR y el editor la muestra por texto. */
function correccionConTextos(q: BuilderQuestion, c: any): any {
  return c && traducirCorreccion(q, c, valorATexto);
}

function traducirCorreccion(
  q: BuilderQuestion,
  c: Record<string, any>,
  pasar: (choices: Choice[] | undefined, x: string) => unknown
): Record<string, any> {
  const matriz = conValores(q.matrixRows) || conValores(q.matrixColumns);
  if (!conValores(q.choices) && !matriz) return c;
  const una = (x: unknown) => pasar(q.choices, String(x));
  const correct = c.correct;
  return {
    ...c,
    ...(Array.isArray(correct)
      ? { correct: correct.map(una) }
      : q.type === "matrix" && correct && typeof correct === "object"
        ? {
            correct: Object.fromEntries(
              Object.entries(correct).map(([f, x]) => [
                String(pasar(q.matrixRows, f)),
                pasar(q.matrixColumns, String(x)),
              ])
            ),
          }
        : typeof correct === "string"
          ? { correct: una(correct) }
          : {}),
    ...(c.explanations && typeof c.explanations === "object"
      ? {
          explanations: Object.fromEntries(
            Object.entries(c.explanations).map(([k, x]) => [String(una(k)), x])
          ),
        }
      : {}),
  };
}

function hydrateGrading(
  questions: BuilderQuestion[],
  evaluation?: Record<string, any> | null
) {
  const cfgs = evaluation?.questions;
  if (!cfgs || typeof cfgs !== "object") return;
  for (const q of questions) {
    const c = correccionConTextos(q, cfgs[q.name]);
    if (!c) continue;
    q.gradable = !!c.gradable;
    q.points = c.points ?? 1;
    q.grader = c.grader ?? "auto";
    q.caseSensitive = !!c.caseSensitive;
    q.partialCredit = !!c.partialCredit;
    q.tolerance = c.tolerance ?? 0;
    const correct = c.correct;
    if (q.type === "imagepicker") {
      q.correctChoices = Array.isArray(correct) ? correct.map(String) : [];
      q.multiSelect = !!c.multiSelect;
      q.partialCredit = !!c.partialCredit;
    } else if (q.type === "checkbox") {
      q.correctChoices = Array.isArray(correct) ? correct.map(String) : [];
    } else if (q.type === "ranking") {
      q.correctOrder = Array.isArray(correct) ? correct.map(String) : [];
    } else if (q.type === "matrix") {
      q.correctMatrix =
        correct && typeof correct === "object" && !Array.isArray(correct)
          ? Object.fromEntries(Object.entries(correct).map(([k, v]) => [k, String(v)]))
          : {};
    } else if (q.type === "boolean") {
      q.correctBool = !!correct;
    } else if (q.type === "rating" || q.type === "number" || q.type === "slider") {
      q.correctNumber = typeof correct === "number" ? correct : undefined;
      q.tolerance = typeof c.tolerance === "number" ? c.tolerance : undefined;
    } else {
      q.correctText = Array.isArray(correct)
        ? correct.map(String)
        : correct != null
        ? [String(correct)]
        : [];
    }
    q.modelAnswer = c.modelAnswer ?? "";
    q.explanations = c.explanations && typeof c.explanations === "object" ? c.explanations : {};
    q.explanation = c.explanation ?? "";
    q.revealCorrect = toRevealMode(c.revealCorrect);
    q.keyConcepts = Array.isArray(c.keyConcepts) ? c.keyConcepts : [];
    q.rubric = Array.isArray(c.rubric)
      ? c.rubric.map((r: any) => newRubricItem(r.label ?? "", Number(r.points) || 0))
      : [];
  }
}

/** El orden correcto de un ranking: el configurado, limitado a las opciones
 *  que existen (una opción borrada no puede seguir siendo parte de la clave) y
 *  completado con las nuevas al final. */
export function rankingCorrectOrder(q: BuilderQuestion): string[] {
  const textos = (q.choices ?? []).map((c) => c.text).filter((x) => x.trim());
  const base = (q.correctOrder ?? []).filter((x) => textos.includes(x));
  return [...base, ...textos.filter((x) => !base.includes(x))];
}

// Build the server-side evaluation payload (answer keys + rubrics + settings).
export function builderToEvaluation(
  state: BuilderState
): Record<string, any> | null {
  // Con el examen apagado se guarda igual la corrección ya cargada: el servidor
  // no la usa ni la muestra si `enabled` es falso, y vaciarla acá hacía que
  // apagar y volver a prender perdiera las respuestas correctas y los puntajes.
  const questions: Record<string, any> = {};
  for (const q of state.questions) {
    if (!q.gradable) continue;
    const cfg: Record<string, any> = {
      gradable: true,
      title: q.title,
      points: q.points ?? 1,
      grader: q.grader ?? "auto",
      required: q.isRequired,
    };
    if (q.grader === "llm") {
      cfg.modelAnswer = q.modelAnswer ?? "";
      cfg.keyConcepts = q.keyConcepts ?? [];
      cfg.rubric = (q.rubric ?? []).map((r) => ({
        id: r.id,
        label: r.label,
        points: r.points,
      }));
    } else {
      if (q.type === "imagepicker") {
        cfg.correct = q.correctChoices ?? [];
        cfg.multiSelect = !!q.multiSelect;
        if (q.multiSelect) cfg.partialCredit = !!q.partialCredit;
      } else if (q.type === "checkbox") {
        cfg.correct = q.correctChoices ?? [];
        cfg.partialCredit = !!q.partialCredit;
      } else if (q.type === "ranking") {
        cfg.correct = rankingCorrectOrder(q);
        cfg.partialCredit = !!q.partialCredit;
      } else if (q.type === "matrix") {
        cfg.correct = q.correctMatrix ?? {};
        cfg.partialCredit = !!q.partialCredit;
      } else if (q.type === "boolean") {
        cfg.correct = !!q.correctBool;
      } else if (q.type === "rating" || q.type === "number" || q.type === "slider") {
        cfg.correct = q.correctNumber ?? null;
        cfg.tolerance = q.tolerance ?? 0;
      } else {
        cfg.correct = q.correctText ?? [];
        cfg.caseSensitive = !!q.caseSensitive;
      }
    }
    // Explicaciones y revelado: valen para cualquier tipo de pregunta.
    const expl = Object.fromEntries(
      Object.entries(q.explanations ?? {}).filter(([, v]) => (v ?? "").trim() !== "")
    );
    if (Object.keys(expl).length) cfg.explanations = expl;
    if ((q.explanation ?? "").trim()) cfg.explanation = q.explanation!.trim();
    if (q.revealCorrect !== undefined) cfg.revealCorrect = q.revealCorrect;
    questions[q.name] = traducirCorreccion(q, cfg, textoAValor);
  }
  return { ...state.evaluation, questions };
}

// ---- Accent → SurveyJS theme ------------------------------------------------

function clampByte(n: number): number {
  return Math.max(0, Math.min(255, Math.round(n)));
}

function parseHex(hex: string): { r: number; g: number; b: number } | null {
  const m = /^#?([0-9a-f]{6})$/i.exec((hex || "").trim());
  if (!m) return null;
  const int = parseInt(m[1], 16);
  return { r: (int >> 16) & 255, g: (int >> 8) & 255, b: int & 255 };
}

function shade(hex: string, percent: number): string {
  const rgb = parseHex(hex);
  if (!rgb) return hex;
  const f = percent / 100;
  const t = percent < 0 ? 0 : 255;
  const p = Math.abs(f);
  const r = clampByte((t - rgb.r) * p + rgb.r);
  const g = clampByte((t - rgb.g) * p + rgb.g);
  const b = clampByte((t - rgb.b) * p + rgb.b);
  return `#${((1 << 24) + (r << 16) + (g << 8) + b).toString(16).slice(1)}`;
}

function rgba(hex: string, alpha: number): string {
  const rgb = parseHex(hex);
  if (!rgb) return hex;
  return `rgba(${rgb.r}, ${rgb.g}, ${rgb.b}, ${alpha})`;
}

/** Letra blanca u oscura sobre el acento: blanca mientras se lea (3:1, lo que
 *  se pide a un rótulo de botón); si no, oscura. El oliva de fábrica va oscuro. */
export function readableForeground(hex: string): string {
  const rgb = parseHex(hex);
  if (!rgb) return "#ffffff";
  return contraste([rgb.r, rgb.g, rgb.b], [255, 255, 255]) < 3 ? "#1f2937" : "#ffffff";
}

// A compact SurveyJS theme derived from a single accent color. Applied both in
// the builder preview and in the public renderer (which calls applyTheme).
// Fondos de base de cada modo. No son una elección de quien diseña: al releer
// un diseño guardado se descartan (ver `themeToDesign`), porque si no el gris
// claro quedaba "elegido" y, al pasar a Oscuro, el texto claro caía sobre fondo
// claro y las preguntas no se leían.
const FONDO_CLARO = "#f6f6f7";
export const FONDO_OSCURO = "#181c24";

export function accentToTheme(accent: string): Record<string, any> {
  const fore = readableForeground(accent);
  return {
    themeName: "escriba",
    colorPalette: "light",
    isPanelless: true,
    cssVariables: {
      "--sjs-primary-backcolor": accent,
      "--sjs-primary-backcolor-dark": shade(accent, -12),
      "--sjs-primary-backcolor-light": rgba(accent, 0.1),
      "--sjs-primary-forecolor": fore,
      "--sjs-primary-forecolor-light": rgba(fore, 0.35),
      "--sjs-general-backcolor-dim": FONDO_CLARO,
      "--sjs-corner-radius": "12px",
      "--sjs-base-unit": "8px",
    },
  };
}

// Full theme = accent theme + typography + background + an `_encuestum` block
// carrying the bits SurveyJS doesn't model (cover, logo, audio). Persisted as-is.
export function designToTheme(accent: string, design: DesignSettings): Record<string, any> {
  const t = accentToTheme(accent);
  const dark = design.mode === "dark";
  const v = t.cssVariables as Record<string, string>;
  v["--sjs-font-family"] = fontCssFamily(design.fontFamily);

  // Dark scheme: flip SurveyJS surfaces + text to a dark palette.
  if (dark) {
    t.colorPalette = "dark";
    Object.assign(v, {
      "--sjs-general-backcolor": "#252b36",
      "--sjs-general-backcolor-dark": "#1b2029",
      "--sjs-general-backcolor-dim": design.backgroundColor || FONDO_OSCURO,
      "--sjs-general-backcolor-dim-light": "#252b36",
      "--sjs-general-backcolor-dim-dark": "#12151b",
      "--sjs-general-forecolor": "#f2f4f8",
      "--sjs-general-forecolor-light": "rgba(242,244,248,0.62)",
      "--sjs-general-dim-forecolor": "#f2f4f8",
      "--sjs-general-dim-forecolor-light": "rgba(242,244,248,0.62)",
      "--sjs-border-default": "rgba(255,255,255,0.16)",
      "--sjs-border-light": "rgba(255,255,255,0.09)",
      "--sjs-editorpanel-backcolor": "#2d3441",
      "--sjs-editorpanel-hovercolor": "#333b4a",
    });
  }
  if (!dark && design.backgroundColor) {
    v["--sjs-general-backcolor-dim"] = design.backgroundColor;
  }

  // Explicit question text color (title + description + main text).
  if (design.textColor) {
    v["--sjs-general-forecolor"] = design.textColor;
    v["--sjs-general-dim-forecolor"] = design.textColor;
    v["--sjs-font-questiontitle-color"] = design.textColor;
    v["--sjs-font-questiondescription-color"] = rgba(design.textColor, 0.72);
  }

  // Surface (color + opacity) of the question/input boxes. Opacity < 1 lets the
  // background show through (glass). `transparentQuestions` is the legacy toggle
  // = opacity 0.
  const defaultSurface = dark ? "#252b36" : "#ffffff";
  const surfaceColor = design.questionColor || defaultSurface;
  let op = design.questionOpacity;
  if (op == null) op = design.transparentQuestions ? 0 : 1;
  op = Math.max(0, Math.min(1, op));
  if (design.questionColor || op < 1 || design.transparentQuestions) {
    const surface = op >= 1 ? surfaceColor : rgba(surfaceColor, op);
    v["--sjs-question-background"] = surface;
    v["--sjs-general-backcolor"] = surface;
    // Inputs stay a touch more opaque so text is always readable.
    const inputOp = Math.min(1, op + 0.12);
    v["--sjs-editorpanel-backcolor"] = inputOp >= 1 ? surfaceColor : rgba(surfaceColor, inputOp);
  }

  // Text typed INSIDE inputs: independent from the question-title color. Default
  // is auto-readable on the box surface (dark text on a light glass box, even if
  // the titles are white over a dark background).
  const inputText = design.inputTextColor || readableForeground(surfaceColor);
  v["--sjs-font-editorfont-color"] = inputText;
  v["--sjs-font-editorfont-placeholdercolor"] = rgba(inputText, 0.5);

  if (design.backgroundImage) {
    t.backgroundImage = design.backgroundImage;
    t.backgroundImageFit = "cover";
    t.backgroundImageAttachment = "fixed";
    t.backgroundOpacity = design.backgroundOpacity ?? 1;
  }
  t._encuestum = {
    fontFamily: design.fontFamily,
    titleFont: design.titleFont ?? null,
    questionFont: design.questionFont ?? null,
    buttonFont: design.buttonFont ?? null,
    titleAlign: design.titleAlign ?? null,
    questionAlign: design.questionAlign ?? null,
    buttonAlign: design.buttonAlign ?? null,
    mode: design.mode ?? "light",
    textColor: design.textColor ?? null,
    transparentQuestions: !!design.transparentQuestions,
    questionColor: design.questionColor ?? null,
    questionOpacity: op,
    glass: !!design.glass,
    inputTextColor: design.inputTextColor ?? null,
    buttonColor: design.buttonColor ?? null,
    buttonShadow: !!design.buttonShadow,
    questionSeparator: !!design.questionSeparator,
    alignment: design.alignment ?? "left",
    pageTransition: design.pageTransition ?? "none",
    chat: !!design.chat,
    chatOptions: design.chatOptions ?? null,
    thankYou: design.thankYou ?? null,
    grading: design.grading ?? null,
    closed: design.closed ?? null,
    backgroundColor: design.backgroundColor ?? null,
    backgroundImage: design.backgroundImage ?? null,
    backgroundOpacity: design.backgroundOpacity ?? 1,
    coverImage: design.coverImage ?? null,
    logo: design.logo ?? null,
    audio: design.audio ?? null,
  };
  return t;
}

export function themeToDesign(theme: Record<string, any> | null | undefined): DesignSettings {
  const e = theme?._encuestum || {};
  const font = typeof e.fontFamily === "string" && fontById(e.fontFamily).id === e.fontFamily
    ? e.fontFamily
    : "system";
  const roleFont = (v: any) =>
    typeof v === "string" && v ? v : undefined;
  const roleAlign = (v: any) =>
    v === "left" || v === "center" ? v : undefined;
  const mode = e.mode === "dark" || theme?.colorPalette === "dark" ? "dark" : "light";
  const fondo = e.backgroundColor || theme?.cssVariables?.["--sjs-general-backcolor-dim"];
  const deBase = fondo === FONDO_CLARO || (mode === "dark" && fondo === FONDO_OSCURO);
  return {
    fontFamily: font,
    titleFont: roleFont(e.titleFont),
    questionFont: roleFont(e.questionFont),
    buttonFont: roleFont(e.buttonFont),
    titleAlign: roleAlign(e.titleAlign),
    questionAlign: roleAlign(e.questionAlign),
    buttonAlign: roleAlign(e.buttonAlign),
    mode,
    textColor: e.textColor || theme?.cssVariables?.["--sjs-font-questiontitle-color"] || undefined,
    transparentQuestions: !!e.transparentQuestions,
    questionColor: e.questionColor || undefined,
    questionOpacity: typeof e.questionOpacity === "number" ? e.questionOpacity : 1,
    glass: !!e.glass,
    inputTextColor: e.inputTextColor || undefined,
    buttonColor: e.buttonColor || undefined,
    buttonShadow: !!e.buttonShadow,
    questionSeparator: !!e.questionSeparator,
    alignment: e.alignment === "center" ? "center" : "left",
    pageTransition: e.pageTransition || "none",
    chat: !!e.chat,
    chatOptions:
      e.chatOptions && typeof e.chatOptions === "object"
        ? { ...DEFAULT_CHAT, ...e.chatOptions }
        : { ...DEFAULT_CHAT },
    thankYou:
      e.thankYou && typeof e.thankYou === "object"
        ? { ...DEFAULT_THANKYOU, ...e.thankYou }
        : { ...DEFAULT_THANKYOU },
    grading: e.grading && typeof e.grading === "object" ? e.grading : undefined,
    closed: e.closed && typeof e.closed === "object" ? e.closed : undefined,
    backgroundColor: (!deBase && fondo) || undefined,
    backgroundImage: e.backgroundImage || theme?.backgroundImage || undefined,
    backgroundOpacity: typeof e.backgroundOpacity === "number" ? e.backgroundOpacity : 1,
    coverImage: e.coverImage || undefined,
    logo: e.logo || undefined,
    audio: e.audio && typeof e.audio === "object" && e.audio.url ? e.audio : null,
  };
}

// CSS with the per-question style overrides (transparencia `encBoxOpacity` y
// alineación `encAlign` en el JSON). SurveyJS pone data-name en la raíz de cada
// pregunta, así que scopeamos las variables/reglas ahí y el resto hereda del
// tema o de la alineación global.
export function perQuestionStyleCss(
  schema: Record<string, any> | null | undefined,
  design: DesignSettings
): string {
  const dark = design.mode === "dark";
  const surfaceColor = design.questionColor || (dark ? "#252b36" : "#ffffff");
  let css = "";
  for (const page of (schema?.pages as any[]) ?? []) {
    for (const el of (page?.elements as any[]) ?? []) {
      if (!el?.name) continue;
      const name = String(el.name).replace(/["\\]/g, "");
      const sel = `.enc-scope [data-name="${name}"]`;

      if (typeof el.encBoxOpacity === "number") {
        const op = Math.max(0, Math.min(1, el.encBoxOpacity));
        const surface = op >= 1 ? surfaceColor : rgba(surfaceColor, op);
        // Opacidad 0 = totalmente limpio (también los controles internos).
        const inputOp = op === 0 ? 0 : Math.min(1, op + 0.12);
        const input = inputOp >= 1 ? surfaceColor : rgba(surfaceColor, inputOp);
        css +=
          `${sel} { --sjs-question-background: ${surface}; ` +
          `--sjs-general-backcolor: ${surface}; ` +
          `--sjs-editorpanel-backcolor: ${input}; }\n`;
      }

      if (el.encAlign === "center") {
        css +=
          `${sel} .sd-question__header, ${sel} .sd-question__title, ${sel} .sd-question__description { text-align: center; justify-content: center; }\n` +
          `${sel} .sd-rating, ${sel} .sd-selectbase, ${sel} .sd-imagepicker { margin-left: auto; margin-right: auto; width: fit-content; }\n`;
      } else if (el.encAlign === "left") {
        css +=
          `${sel} .sd-question__header, ${sel} .sd-question__title, ${sel} .sd-question__description { text-align: left; justify-content: flex-start; }\n` +
          `${sel} .sd-rating, ${sel} .sd-selectbase, ${sel} .sd-imagepicker { margin-left: 0; margin-right: auto; width: auto; }\n`;
      }
    }
  }
  return css;
}

export interface Palette {
  accent: string;
  fg: string; // readable text color on the accent
  dark: string; // darker accent (hover / emphasis)
  strong: string; // strongest shade (headings on tint)
  light: string; // very light tint (backgrounds)
  soft: string; // soft border / divider
  ring: string; // subtle ring
}

// A full, cohesive palette derived from a single accent — used by the reports
// and insights so everything tracks "the color chosen from the deck".
export function derivePalette(accent: string): Palette {
  const safe = parseHex(accent) ? accent : ESCRIBA_CORAL;
  return {
    accent: safe,
    fg: readableForeground(safe),
    dark: shade(safe, -14),
    strong: shade(safe, -30),
    light: rgba(safe, 0.08),
    soft: rgba(safe, 0.18),
    ring: rgba(safe, 0.32),
  };
}

export function themeToAccent(theme: Record<string, any> | null | undefined): string {
  const v = theme?.cssVariables?.["--sjs-primary-backcolor"];
  if (typeof v === "string" && parseHex(v)) return v;
  return ESCRIBA_CORAL;
}
