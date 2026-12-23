<div align="center">

<img src="frontend/app/icon.svg" width="88" height="88" alt="Encuestum" />

# Encuestum

### Encuestas y evaluaciones con corrección por IA — self-hosted, open source.

**Mejor que Google Forms y Microsoft Forms.** Formularios tipo Typeform, exámenes que se corrigen solos, control de acceso serio, analítica de embudo, video-respuestas, y un motor de IA _bring-your-own-key_. Todo tuyo, en tu servidor.

[![Licencia: MIT](https://img.shields.io/badge/Licencia-MIT-8FAF0E.svg)](LICENSE)
[![Self-hosted](https://img.shields.io/badge/Self--hosted-Docker-8FAF0E.svg)](#-instalación-rápida)
[![Backend](https://img.shields.io/badge/Backend-FastAPI-009688.svg)](#-arquitectura)
[![Frontend](https://img.shields.io/badge/Frontend-Next.js%2016-000000.svg)](#-arquitectura)
[![SurveyJS](https://img.shields.io/badge/Runtime-SurveyJS-1ab394.svg)](https://surveyjs.io/)

</div>

---

Encuestum es una **plataforma multi-tenant** de encuestas y evaluaciones. Cualquiera con el link responde en el navegador; los docentes generan preguntas desde un documento y corrigen respuestas abiertas con IA (rúbrica + LLM, con evidencia citada y resistencia a inyección de prompt); las empresas miden NPS con analítica de embudo. Se despliega como **una sola imagen Docker** y usa **tu propia API key** de IA (nunca la nuestra: no hay "nuestra").

> **TL;DR** — Un comando y tenés tu propio Typeform + Forms + corrector con IA corriendo en tu server:
> ```bash
> cp .env.example .env      # poné un ENCUESTUM_SESSION_SECRET
> docker compose -f docker-compose.prod.yml up -d
> # → http://localhost:8080
> ```

## Tabla de contenidos

- [✨ Qué hace](#-qué-hace)
- [🚀 Instalación rápida](#-instalación-rápida)
- [🐳 Deploy con Docker](#-deploy-con-docker)
- [🛟 Operación: cola de tareas, salud y backups](#-operación-cola-de-tareas-salud-y-backups)
- [🎛️ Deploy en EasyPanel](#️-deploy-en-easypanel)
- [⚙️ Configuración (variables de entorno)](#️-configuración-variables-de-entorno)
- [🗄️ Almacenamiento externo (Cloudflare R2 / S3)](#️-almacenamiento-externo-cloudflare-r2--s3)
- [✉️ Email / SMTP](#️-email--smtp)
- [🤖 Inteligencia artificial (bring-your-own-key)](#-inteligencia-artificial-bring-your-own-key)
- [🌐 Subdominio propio por organización](#-subdominio-propio-por-organización)
- [🧱 Arquitectura](#-arquitectura)
- [💻 Desarrollo local](#-desarrollo-local)
- [🔐 Seguridad](#-seguridad)
- [🤝 Contribuir](#-contribuir)
- [📄 Licencia](#-licencia)

---

## ✨ Qué hace

### 📝 Editor y tipos de pregunta
- **Editor visual** drag-and-drop con **vista previa en vivo** y **plantillas** listas (NPS, feedback, registro a evento, evaluación de curso, quiz…).
- **14 tipos de pregunta**: texto, párrafo, email, opción única/múltiple, desplegable, **escala/NPS** (con 6 presentaciones: números, rectángulos, gradiente de colores, estrellas, caritas, caritas de colores), sí/no, **opción-imagen**, **matriz** (grilla), **ranking**, **fecha**, **subir archivo**, y **respuesta en video** (grabación por webcam, estilo Typeform).
- **Secciones** para agrupar preguntas (páginas estilo Google Forms o portadas estilo Typeform).
- **Lógica condicional** (mostrar según otra respuesta), **bifurcación / saltos** (ir a otra sección o terminar según la respuesta) y **piping** (`{pregunta}` en el texto).
- **Autosave** en el editor: nunca perdés trabajo.

### 🎨 Diseño de otra liga
Panel de diseño con **temas de un clic** (claros y oscuros), **modo oscuro** de la encuesta, **buscador de Google Fonts**, color de acento/fondo/texto, **cuadros glass** (color + opacidad + desenfoque), **contenedor por pregunta**, **transiciones** entre pantallas (fundido, deslizar, zoom, voltear, desenfoque), **alineación** (izquierda/centro), color y sombra de botones, imágenes (portada, logo, fondo con opacidad, por pregunta), video embebido y **música de fondo**. Además, **estilo por pregunta**: transparencia y alineación individuales.

**💬 Modo conversacional (chat).** Un motor de chat tipo Typebot montado sobre el render: una pregunta a la vez, respuestas como **quick-reply chips**, indicador de *"escribiendo…"*, auto-avance y burbujas. Con **9 skins de un clic** (Encuestum, WhatsApp, Telegram, iMessage, Messenger, Slack, Discord, Terminal, Minimal), **identidad del bot** (avatar + nombre + estado) y comportamiento configurable.

### 🚪 Distribución y control de acceso
- Página pública `/s/{slug}` (SurveyJS en el navegador) con **link personalizado** editable por encuesta, **código QR**, **embed** por iframe, **links con prefill** (`?campo=valor`), guardar-y-retomar.
- **3 modos de acceso** por encuesta: **pública**, **con clave (PIN)**, o **lista de emails admitidos** — cada persona con su **código único** (para entrar y para ver su resultado después) y **link mágico** por email.
- **Programación**: fecha/hora de **inicio** y de **cierre** (en la zona horaria del servidor, `ENCUESTUM_TIMEZONE`) o **cupo** de respuestas; antes de la apertura la encuesta no se puede responder, y podés **reabrir** una cerrada con un clic.
- **Protección anti-bot** opcional en encuestas públicas: un **captcha proof-of-work** self-hosted (sin terceros, sin keys, invisible para la persona) que frena el spam de respuestas.
- **Pantalla de gracias totalmente customizable**: **confeti**, ícono/emoji/imagen a elección, layouts (tarjeta/minimal/hero), colores propios, **tokens** (`¡Gracias, {nombre}!`), **botones CTA**, **compartir** (WhatsApp/X/LinkedIn), **redirect con cuenta regresiva** — y en modo chat, cierre como última burbuja del bot.
- **Pantallas de estado personalizables**: la de **"analizando"** (mientras la IA corrige) y la de **"cerrada"** — con título, mensaje, emoji, **imagen o color de fondo**, color de texto y spinner. Nada de pantallas en blanco.

### 📊 Resultados y analítica
- Panel **"Resumen"** con **gráficos por pregunta** (barras, histograma NPS con promedio, respuestas abiertas, archivos/videos).
- **Embudo de conversión**: vistas → comenzaron → completaron, con **dónde abandonan**.
- **Export CSV / Excel**, **duplicar** encuesta, **notificaciones por email** al recibir respuestas, **webhooks** firmados (HMAC) para Zapier / Google Sheets / Make, y **borrado de respuesta** individual (GDPR).

### 🧠 Inteligencia artificial (BYO-key)
- **Genera** preguntas desde un tema o un **documento/markdown** que pegás o subís.
- **Corrige** respuestas abiertas con un motor híbrido (rúbrica determinística + LLM): puntaje, veredicto, feedback, **evidencia citada**, `needs_review` e `injection_flag`, con doble pasada.
- **Gestión de proveedores de IA** (OpenAI / OpenRouter / endpoint propio) por organización o globales, con listado de modelos en vivo y **rastreo de consumo** (tokens y costo aprox. por llamada).

### 🎓 Evaluaciones y educación
Modo examen con integridad (mezclar preguntas/opciones, tiempo límite, intentos), **cola de revisión**, override manual, **gradebook** (planilla de notas por alumno) y **certificado imprimible** al aprobar.

### 🏢 Plataforma
Multi-tenant (organizaciones, roles owner/admin/member), invitaciones, reset de contraseña, verificación de email, **subdominio propio por organización** con branding, panel de super-admin, **interfaz en 7 idiomas** (English, Español, Français, Português, Italiano, 中文, 日本語), y **almacenamiento de archivos directo a Cloudflare R2 / S3** con URL prefirmada (el servidor no toca los archivos grandes).

---

## 🚀 Instalación rápida

**Requisitos:** Docker (con Compose). Nada más.

```bash
git clone https://github.com/diegoparras/encuestum.git
cd encuestum
cp .env.example .env
# Editá .env y poné un secreto real:
#   ENCUESTUM_SESSION_SECRET=$(openssl rand -hex 32)
docker compose -f docker-compose.prod.yml up -d
```

Abrí **http://localhost:8080** → **Crear cuenta** → ¡a armar tu primera encuesta!

Esto levanta la app all-in-one **+ PostgreSQL** con datos persistentes. Los detalles de cada modo de deploy están abajo.

---

## 🐳 Deploy con Docker

Encuestum se empaqueta como **una sola imagen all-in-one**: nginx (puerto 80) enruta el frontend (Next.js) y `/api/` al backend (FastAPI). El frontend habla con el backend **same-origin**, así que en producción no configurás ninguna URL de API.

Imagen publicada: **`ghcr.io/diegoparras/encuestum:latest`**

### Opción A — Compose con Postgres (recomendado)

El archivo [`docker-compose.prod.yml`](docker-compose.prod.yml) levanta la app + Postgres de una:

```bash
cp .env.example .env      # poné ENCUESTUM_SESSION_SECRET
docker compose -f docker-compose.prod.yml up -d
# → http://localhost:8080  ·  datos en el volumen encuestum_pg
```

Detrás de un dominio con HTTPS, en `.env`:
```bash
ENCUESTUM_PUBLIC_URL=https://encuestas.tudominio.com
ENCUESTUM_COOKIE_SECURE=true
```
y serví el puerto 8080 detrás de tu reverse proxy (nginx/Caddy/Traefik).

### Opción B — Imagen suelta (SQLite, para probar)

```bash
docker run --rm -p 8080:80 -v encuestum_data:/app_data \
  -e ENCUESTUM_SESSION_SECRET=$(openssl rand -hex 32) \
  -e ENCUESTUM_COOKIE_SECURE=false \
  ghcr.io/diegoparras/encuestum:latest
```
Usa SQLite dentro del volumen `/app_data`. Perfecto para una prueba rápida; para producción usá Postgres (Opción A).

### Opción C — Buildear la imagen vos mismo

```bash
docker build -t encuestum:local .
```

---

## 🛟 Operación: cola de tareas, salud y backups

**Cola de tareas.** Las notas que vuelven a Moodle, los webhooks, los emails y las recorrecciones masivas pasan por una cola guardada en la propia base (tabla `jobs`). Se encolan en la misma transacción que las causa, así que un reinicio no pierde nada. Si una entrega falla, se reintenta con espera creciente (30 s → 1 h). Lo que se rinde queda en el panel (ficha de la respuesta → **Entregas**) con su error y un botón **Reintentar**. Por API: `GET /api/v1/survey/surveys/{id}/deliveries?status=failed`. No necesita Redis.

**Salud.** `GET /api/health` (proceso vivo) y `GET /api/ready` (toca la base). La imagen trae un `HEALTHCHECK` sobre `/api/ready`.

**Base de datos.** En producción usá **Postgres** (Opción A). SQLite sirve para probar o para un uso chico de un solo proceso.

**Backups (Postgres).** Un dump diario alcanza para la mayoría de las instalaciones:

```bash
# backup (comprimido, formato custom)
docker compose -f docker-compose.prod.yml exec -T db \
  pg_dump -U encuestum -Fc encuestum > encuestum-$(date +%F).dump
```

```bash
# restaurar sobre una base vacía
docker compose -f docker-compose.prod.yml exec -T db \
  pg_restore -U encuestum -d encuestum --clean --if-exists < encuestum-AAAA-MM-DD.dump
```

Guardá también el volumen `/app_data` (archivos subidos, si no usás R2/S3) y tu `.env`: sin `ENCUESTUM_SESSION_SECRET` las sesiones se invalidan y los seudónimos de IP dejan de coincidir. **Probá restaurar** al menos una vez: un backup que nunca se restauró no es un backup.

**Mantenimiento automático (cada hora).** El worker de la cola manda los **recordatorios** a invitados que no respondieron (configurables por encuesta: cada N días, hasta M veces) y aplica la **retención** (anonimizar o borrar respuestas a los N días, por encuesta o por defecto de la organización). Todo queda en la auditoría.

**Privacidad.** *Anonimato garantizado* por encuesta: el servidor no guarda email, código, IP, navegador ni visitante. Desde **Integraciones → Privacidad** un admin busca todo lo que hay de un email, lo exporta (JSON) o lo borra/anonimiza (derechos de acceso y supresión).

**API pública.** Claves por organización en **Integraciones → API pública** (lectura o escritura; se guarda sólo el hash). Documentación navegable en `/api/v1/ext/docs` y OpenAPI en `/api/v1/ext/openapi.json`. Límite: 120 pedidos/min por clave.

**Conectar un campus u otro sistema.** Con una clave de escritura puede crear encuestas en borrador, editarlas y cargar invitados; publicar queda para una persona. Para saber de quién es cada respuesta, activá **Incluir quién respondió** en su webhook: suma `response.respondent` (`email`, `name`, `verified_by`: `invitation` o `lms`, `issuer`), o `null` si no se pudo comprobar. El correo que alguien escribe dentro de una respuesta no cuenta. También se puede preguntar en `GET /api/v1/ext/surveys/{id}/responses/{id}/respondent`.

**Tope de IA.** En la sección **IA** se fija un tope mensual en USD: al 80% se avisa por email a dueños y admins; al 100% se frenan la generación y la corrección con IA (lo pendiente se reintenta solo).

**SSO por organización.** En **Integraciones → Inicio de sesión único** se conecta cualquier proveedor OpenID Connect (Google Workspace, Microsoft Entra ID, Okta, Keycloak…): emisor, client ID/secret y los dominios de email. La URI de redirección a registrar es `<ENCUESTUM_PUBLIC_API_URL>/api/v1/auth/org-sso/callback`. Opcional: alta automática con rol miembro o lector, y SSO obligatorio para esos dominios. (Distinto de la federación de plataforma con Lockatus, `AUTH_MODE=federado`.)

**Roles y alcance.** Además de dueño, admin y miembro hay **lector** (ve y comenta, no cambia nada). Un miembro o lector se puede limitar a ciertas carpetas (con sus subcarpetas) desde **Miembros**. Con **Publicar requiere aprobación**, los miembros piden publicar y un admin aprueba o devuelve con un comentario.

**Servidor MCP.** Un asistente de IA puede consultar la organización con una clave de la API: `claude mcp add --transport http encuestum https://<host>/api/v1/mcp --header "Authorization: Bearer enc_…"`. Herramientas: `list_surveys`, `get_survey`, `get_summary`, `get_responses` y `add_invitees` (clave de escritura).

**Sin conexión.** Las encuestas públicas ya abiertas se pueden volver a abrir y completar sin red (service worker en `/sw.js`); las respuestas quedan en el dispositivo y se envían solas al volver la conexión, sin duplicarse.

**Integridad.** Cada respuesta guarda una huella SHA-256 (sello "Íntegra"/"Modificada" en el panel), y cada exportación queda en el registro de actividad con la huella del archivo (también en el header `X-Encuestum-SHA256`).

---

## 🎛️ Deploy en EasyPanel

EasyPanel es la forma más cómoda de correrlo en un VPS. Encuestum es **una App** (no compose): corre la imagen y se configura por variables de entorno. Guía completa en [`docs/DEPLOY_EASYPANEL.md`](docs/DEPLOY_EASYPANEL.md); para el stack completo de la Suite (R2 + SSO Lockatus) ver [`docs/DEPLOY_EASYPANEL_SUITE.md`](docs/DEPLOY_EASYPANEL_SUITE.md). Resumen:

1. **Base de datos** → en tu proyecto de EasyPanel, creá un servicio **Postgres** (te da un host interno tipo `tuproyecto_encuestum-db`).
2. **App** → **Create** → **App** → source **Docker Image**: `ghcr.io/diegoparras/encuestum:latest`.
   > Si el package de GHCR es **público**, se pullea sin credenciales. Si lo dejaste privado, cargá un Registry con un PAT (`read:packages`).
3. **Environment** de la App:
   ```
   DATABASE_URL=postgresql://USER:PASS@HOST_INTERNO:5432/DBNAME
   ENCUESTUM_SESSION_SECRET=<openssl rand -hex 32>
   ENCUESTUM_PUBLIC_URL=https://encuestas.tudominio.com
   ENCUESTUM_COOKIE_SECURE=true
   ```
4. **Ports / Domains** → mapeá el dominio al **puerto 80** del contenedor. EasyPanel emite el certificado (Let's Encrypt) automáticamente.
5. **Deploy**. Al arrancar corre las migraciones solo y crea todo el esquema. Entrá a tu dominio → **Crear cuenta**.
6. *(Opcional)* Sumá `ENCUESTUM_SMTP_*`, `ENCUESTUM_STORAGE=s3`, `ENCUESTUM_SUPERADMIN_EMAIL`, etc. (ver abajo). Cambiar variables = **Redeploy**.

> **Volumen**: si usás SQLite en vez de Postgres, montá un volumen en `/app_data` para no perder los datos entre deploys. Con Postgres externo no hace falta.

---

## ⚙️ Configuración (variables de entorno)

Todo se configura por env con prefijo `ENCUESTUM_*`. Ver [`.env.example`](.env.example) para la lista completa y comentada. Las principales:

| Variable | Default | Para qué |
|---|---|---|
| `ENCUESTUM_SESSION_SECRET` | *(efímero)* | **Firma las sesiones. OBLIGATORIO en prod** (`openssl rand -hex 32`). Si no lo fijás, las sesiones se invalidan en cada reinicio. |
| `DATABASE_URL` | *(SQLite)* | `postgresql://user:pass@host:5432/db` para Postgres. Sin esto usa SQLite en `ENCUESTUM_DATA_DIR`. |
| `ENCUESTUM_PUBLIC_URL` | *(CORS[0])* | URL base pública (para los links de los emails). En prod, tu dominio. |
| `ENCUESTUM_PUBLIC_API_URL` | *(PUBLIC_URL)* | Dónde se llega a la API desde afuera: píxel de apertura de las invitaciones y servidor de la API pública (`/api/v1/ext/docs`). Sólo si la API vive en otro dominio. |
| `ENCUESTUM_COOKIE_SECURE` | `true` | Cookies solo-HTTPS. Poné `false` solo en http local. |
| `ENCUESTUM_ALLOW_REGISTRATION` | `true` | Auto-registro público. `false` para cerrar el alta. |
| `ENCUESTUM_REQUIRE_EMAIL_VERIFICATION` | `false` | Exigir verificar el email antes de usar la cuenta. |
| `ENCUESTUM_SUPERADMIN_EMAIL` | — | Email (verificado) que obtiene el panel de super-admin de la plataforma. |
| `ENCUESTUM_CORS_ORIGINS` | *(same-origin)* | Orígenes permitidos (solo si front y back van en dominios distintos). |
| `ENCUESTUM_TRUST_PROXY` | `false` | Poné `true` solo si estás detrás de un proxy propio (nginx) para leer bien la IP real (rate limiting). |
| `ENCUESTUM_LLM_API_KEY` | — | Key del proveedor LLM (o configurá la IA desde la pantalla **IA** de la app). |
| `ENCUESTUM_LLM_BASE_URL` | `https://openrouter.ai/api/v1` | Endpoint OpenAI-compatible. |
| `ENCUESTUM_LLM_MODEL` | `openai/gpt-4o-mini` | Modelo por defecto. |
| `ENCUESTUM_STORAGE` | `local` | `s3` para subir a Cloudflare R2 / S3 (ver abajo). |
| `ENCUESTUM_SMTP_HOST` … | — | Email para invitaciones/links/notificaciones (ver abajo). |
| `ENCUESTUM_BASE_DOMAIN` | — | Habilita subdominios por organización (`acme.tudominio.com`). |
| `ENCUESTUM_ALLOW_PRIVATE_OUTBOUND` | `false` | Permite webhooks/LLM/**LTI** (JWKS de la plataforma y token endpoint de AGS) hacia IPs internas (ej. Ollama o un Moodle en tu propia red). Dejalo en `false` si es multi-tenant. El registro dinámico de LTI igual exige que la plataforma esté en HTTPS, sin importar esta variable. |
| `LTI_ENABLED` | `false` | Prende la integración **LTI 1.3** (Moodle, Canvas, Blackboard…). Apagado por defecto: nada cambia para instalaciones que no usan un LMS. Guía de conexión completa en [`docs/MOODLE.md`](docs/MOODLE.md) (entorno de prueba con Docker en [`dev/moodle/README.md`](dev/moodle/README.md)). |
| `LTI_PRIVATE_KEY` | *(generada)* | Clave privada RSA (PEM) con la que el tool firma sus JWT. Sin definirla, se genera una al arrancar y se guarda en la base. |
| `LTI_KEY_ID` | `encuestum-lti-1` | `kid` publicado en el JWKS. Cambiarlo obliga a las plataformas ya registradas a releer las claves. |
| `ENCUESTUM_WORKERS` | `1` | Procesos del backend. Con Postgres podés subirlo (2-4); con SQLite dejalo en 1. |
| `ENCUESTUM_JOBS_WORKER` | `true` | Worker de la cola de tareas (notas al LMS, webhooks, emails, recorrecciones). Cada proceso corre el suyo y se reparten el trabajo. |
| `ENCUESTUM_STORE_IP_HASH` | `true` | Guarda con cada respuesta un seudónimo (HMAC) de la IP, nunca la IP en claro. `false` para no dejar rastro de red. |
| `LTI_FRAME_ANCESTORS` | `*` | Quién puede embeber las encuestas mientras LTI está activo. **Sin definir, cualquier sitio de internet puede meterlas en un iframe** — es lo que hace falta para no tener que saber de antemano el dominio del LMS. Si ya lo sabés, listalo: `https://moodle.escuela.edu https://aula.otro.org`. |

---

## 🗄️ Almacenamiento externo (Cloudflare R2 / S3)

> 📖 **Guía completa** (R2, S3, MinIO, CORS, migración, troubleshooting): [`docs/ALMACENAMIENTO_EXTERNO.md`](docs/ALMACENAMIENTO_EXTERNO.md).

Por defecto, los archivos que suben los respondientes (videos, adjuntos) se guardan en el **disco** del contenedor (`ENCUESTUM_DATA_DIR/assets`). Perfecto para empezar, pero **no escala** ni sobrevive a un contenedor efímero. Para producción, usá **almacenamiento de objetos**.

### Cómo funciona (por qué no te explota el servidor)
Encuestum genera una **URL prefirmada** y el navegador del respondiente **sube el archivo DIRECTO al bucket** — el servidor **nunca bufferea** el archivo grande. Para verlos, la app los **streamea same-origin** desde el bucket (`/assets/…`, con soporte de Range para el seek de video): el bucket queda **privado**, su ruta nunca llega al navegador, y los archivos de respuesta solo los ven **miembros de la organización**.

### Recomendado: Cloudflare R2 (egress gratis)
R2 no cobra por descarga (egress), ideal para servir videos. 10 GB gratis; ~$0,015/GB/mes después.

1. En Cloudflare → **R2** → creá un bucket (ej. `encuestum`).
2. Generá un **API Token** de R2 (Access Key ID + Secret) con permiso *Object Read & Write* sobre ese bucket.
3. Dejá el bucket **privado** (no actives *Public access* ni dominio r2.dev).
4. Configurá **CORS** en el bucket: permitir `PUT` desde el dominio de tu app (para la subida directa).
5. Variables:
   ```bash
   ENCUESTUM_STORAGE=s3
   ENCUESTUM_S3_ENDPOINT=https://<ACCOUNT_ID>.r2.cloudflarestorage.com
   ENCUESTUM_S3_BUCKET=encuestum
   ENCUESTUM_S3_ACCESS_KEY_ID=<r2-access-key>
   ENCUESTUM_S3_SECRET_ACCESS_KEY=<r2-secret>
   ENCUESTUM_S3_REGION=auto
   # ENCUESTUM_S3_PREFIX=            # (opcional) carpeta dentro del bucket
   # ENCUESTUM_S3_PUBLIC_URL=…       # (opcional) servir desde bucket público/CDN;
   #                                 # expone el bucket y desactiva el control de
   #                                 # acceso de responses/* — mejor dejarla vacía
   ```

### Amazon S3 (o cualquier S3-compatible)
Mismo esquema: `ENCUESTUM_S3_ENDPOINT` (el de tu región/proveedor), bucket **privado** y **CORS** que permita `PUT` desde tu dominio. Sirve para MinIO, Backblaze B2, Wasabi, DigitalOcean Spaces, etc.

> Los límites de tamaño se controlan con `ENCUESTUM_ASSET_MAX_VIDEO_MB`, `_IMAGE_MB`, `_AUDIO_MB`.

---

## ✉️ Email / SMTP

El email se usa para **invitaciones**, **reset de contraseña**, **verificación**, **links mágicos** de acceso y **notificaciones** de respuestas.

> **No es obligatorio.** Sin SMTP, Encuestum **no se rompe**: los emails se **registran en el log** (podés copiar el link de ahí) y siempre podés **descargar el CSV de códigos** de acceso y repartirlos vos.

Con SMTP configurado, se envían de verdad (STARTTLS, puerto 587):

```bash
ENCUESTUM_SMTP_HOST=smtp.tu-proveedor.com
ENCUESTUM_SMTP_PORT=587
ENCUESTUM_SMTP_USER=tu-usuario
ENCUESTUM_SMTP_PASSWORD=tu-clave-o-app-password
ENCUESTUM_SMTP_TLS=true
ENCUESTUM_EMAIL_FROM="Encuestum <no-reply@tudominio.com>"
ENCUESTUM_PUBLIC_URL=https://encuestas.tudominio.com   # para que los links del mail apunten bien
```

**Proveedores probados** (mismo esquema, puerto 587):
- **Gmail** — host `smtp.gmail.com`, usuario tu correo, password un **App Password** (requiere 2FA).
- **Brevo** (ex-Sendinblue) — 300 emails/día gratis, host `smtp-relay.brevo.com`.
- **Resend / Mailgun / SendGrid / Amazon SES** — usuario + API key como password.

---

## 🤖 Inteligencia artificial (bring-your-own-key)

Encuestum **no incluye** una API key de IA: usás la tuya. Es **provider-agnostic** (cualquier endpoint OpenAI-compatible: OpenRouter, OpenAI, Together, un LLM local…).

Dos formas de configurarla:
1. **Desde la app** (recomendado): pantalla **IA** → agregás un proveedor (OpenAI / OpenRouter / custom), pegás la key, elegís el modelo (se listan en vivo). Podés tener una key **por organización** o una **global** de la plataforma. La app **rastrea el consumo** (tokens y costo aprox.) por cada llamada.
2. **Por variables de entorno** (`ENCUESTUM_LLM_API_KEY`, `_BASE_URL`, `_MODEL`) como fallback global.

**Sin key**, todo lo demás funciona (incluida la corrección determinística de preguntas cerradas); solo quedan inactivas la corrección por rúbrica con LLM, los insights y la generación de preguntas.

> ¿LLM local (Ollama)? Apuntá `ENCUESTUM_LLM_BASE_URL` a `http://localhost:11434/v1` y poné `ENCUESTUM_ALLOW_PRIVATE_OUTBOUND=true`.

---

## 🌐 Subdominio propio por organización

Cada organización puede reclamar `acme.tudominio.com` para que sus encuestas queden bajo su propia marca. La app ya está lista; solo configurás **DNS comodín + TLS wildcard**. Guía completa en [`docs/SUBDOMINIOS.md`](docs/SUBDOMINIOS.md). En resumen: definís `ENCUESTUM_BASE_DOMAIN=tudominio.com`, apuntás un registro `*.tudominio.com` a tu app, y emitís un certificado wildcard (Cloudflare proxied lo hace solo).

---

## 🧱 Arquitectura

```
encuestum/
├── backend/          FastAPI + SQLModel + Alembic  (SQLite por defecto / Postgres)
│   ├── app/
│   │   ├── main.py            monta /api/v1/*, migra al arrancar, headers de seguridad
│   │   ├── models.py          User · Organization · Membership · Survey · Response · …
│   │   ├── routers/           auth · orgs · public · admin · evaluation · ai · webhooks · …
│   │   ├── grading.py         motor de corrección híbrido (determinístico + LLM)
│   │   ├── llm.py             cliente LLM provider-agnostic (OpenAI-compatible)
│   │   ├── net_guard.py       guard anti-SSRF (webhooks / LLM base URL)
│   │   └── storage.py         local / S3-R2 con URL prefirmada
│   ├── alembic/               migraciones idempotentes
│   └── tests/                 pytest (auth, aislamiento por org, roles, acceso, corrección…)
├── frontend/         Next.js 16 (App Router) + SurveyJS + Tailwind
│   └── app/
│       ├── page.tsx                landing pública
│       ├── (auth)/                 login · register · reset · verify
│       ├── (survey-builder)/       panel autenticado (chrome estilo Escriba)
│       └── (public)/s/[slug]/      página pública de respuesta (SurveyJS)
├── docker-compose.yml          desarrollo (backend + frontend separados)
├── docker-compose.prod.yml     producción (imagen all-in-one + Postgres)
└── Dockerfile                  imagen all-in-one (nginx + Next + FastAPI)
```

**Stack:** FastAPI · SQLModel · Alembic · asyncpg/aiosqlite · PyJWT + bcrypt · boto3 (R2/S3) · Next.js 16 · React 19 · [SurveyJS](https://surveyjs.io/) (MIT) · Tailwind. Bring-your-own-key para el LLM.

---

## 💻 Desarrollo local

**Backend**
```bash
cd backend
python -m venv .venv && source .venv/bin/activate      # Windows: .venv\Scripts\activate
pip install -r requirements-dev.txt
ENCUESTUM_SESSION_SECRET=dev ENCUESTUM_COOKIE_SECURE=false \
  ENCUESTUM_CORS_ORIGINS=http://localhost:3000 \
  uvicorn app.main:app --reload --port 8000
```

**Frontend** (otra terminal)
```bash
cd frontend
npm install
NEXT_PUBLIC_API_URL=http://localhost:8000 npm run dev
```

Abrí <http://localhost:3000> → **Crear cuenta**. O usá `docker compose up --build` (dos servicios).

**Tests**

El backend corre contra **Postgres**, el mismo motor que producción. Levantá la
base de tests una vez y queda andando:

```bash
docker compose -f dev/test-db/docker-compose.yml up -d
```

```bash
cd backend && pytest              # LLM mockeado; no necesita red
cd frontend && npx next build     # typecheck + build
```

Si el Postgres no está arriba, `pytest` falla de entrada con las instrucciones:
no hay fallback a SQLite. La razón es que SQLite **ignora toda cláusula
`ON DELETE`** salvo que se emita `PRAGMA foreign_keys=ON` en cada conexión, así
que mientras la suite corría ahí, los 25 `ondelete=` del modelo no se
verificaban. (La app sí lo emite ahora en las instalaciones con SQLite —ver
`app/db.py`— pero la cobertura vive en Postgres.)

CI (GitHub Actions) corre ambos en cada push/PR, con su propio servicio de Postgres.

---

## 🔐 Seguridad

> 📖 **Guía completa** (captcha proof-of-work, rate-limit, anti-SSRF, proxy/HSTS, checklist de producción): [`docs/SEGURIDAD.md`](docs/SEGURIDAD.md).

- Sesiones firmadas (JWT en cookie httpOnly), contraseñas con **bcrypt**.
- **Aislamiento multi-tenant** verificado (sin IDOR entre organizaciones).
- **Captcha anti-bot proof-of-work** (opcional, por encuesta) — self-hosted, sin terceros ni keys.
- **Anti-SSRF** en webhooks y en el base URL de proveedores IA.
- **Rate limiting** por IP en los endpoints públicos (submit, acceso, códigos).
- **Least-privilege**: operaciones destructivas y export solo para admin+.
- Headers de seguridad (nosniff, X-Frame-Options, Referrer-Policy), CORS configurable, límite de tamaño de body, API keys de IA **enmascaradas** al leer.
- **Fijá `ENCUESTUM_SESSION_SECRET` y `ENCUESTUM_COOKIE_SECURE=true` en producción.**

¿Encontraste una vulnerabilidad? Reportala en privado (no abras un issue público).

### 🔗 Federación con la Suite (Lockatus / SSO)
Por defecto Encuestum usa **cuentas locales**. Con `AUTH_MODE=federado` delega el login en [**Lockatus**](docs/LOCKATUS.md), el SSO OIDC de la Suite Escriba (login unificado + 2FA + roles): el hub pone la identidad y Encuestum crea al usuario + su organización en el primer ingreso. Guía completa en [`docs/LOCKATUS.md`](docs/LOCKATUS.md).

---

## 🤝 Contribuir

¡Bienvenidas las contribuciones! Issues, mejoras y PRs. Antes de un PR: `pytest` en verde (backend) y `next build` sin errores (frontend). Detalles en [CONTRIBUTING.md](CONTRIBUTING.md).

## 📄 Licencia

[MIT](LICENSE) © 2026 Diego Parras. Construido sobre [SurveyJS](https://surveyjs.io/) (MIT).

Parte del **Ecosistema Escriba** 🫒 — una familia de herramientas self-hosted.

<div align="center">

**Si te sirve, dejá una ⭐ — ayuda un montón.**

</div>
