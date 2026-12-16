/**
 * Prepara la carpeta www/ que Capacitor mete dentro de la app.
 *
 *   node scripts/preparar-web.mjs           -> producción: API de Render (HTTPS)
 *   node scripts/preparar-web.mjs --local   -> pruebas: API del PC desde el emulador
 *
 * 1. Copia el frontend de la web (../APPWEB_AUTH/frontend) a www/panel/, para
 *    que las rutas del panel (/panel/login.html, /panel/) funcionen igual que
 *    en la web. www/index.html solo redirige a /panel/.
 * 2. Genera www/panel/movil-config.js con la URL de la API
 *    (window.LUDOTECA_API) y lo carga el primero en cada página.
 * 3. Añade www/panel/movil.js: integración con Firebase (Analytics y
 *    Crashlytics) a través de los plugins nativos de Capacitor.
 * 4. Oculta el login con Google/GitHub: Google no permite su pantalla de
 *    login dentro de un WebView embebido (error "disallowed_useragent").
 * 5. Escribe capacitor.config.json para el modo elegido (en local hace falta
 *    permitir HTTP sin cifrar hacia el PC).
 *
 * El frontend original no se toca: se trabaja sobre la copia.
 */
import { cpSync, existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const RAIZ = join(dirname(fileURLToPath(import.meta.url)), "..");
const FRONTEND = join(RAIZ, "..", "APPWEB_AUTH", "frontend");
const WWW = join(RAIZ, "www");
const PANEL = join(WWW, "panel");

const LOCAL = process.argv.includes("--local");
// 10.0.2.2 es "el PC" visto desde el emulador de Android.
const API = process.env.LUDOTECA_API
  ?? (LOCAL ? "http://10.0.2.2:8000" : "https://pps-appweb-26-27-sju7.onrender.com");

if (!existsSync(FRONTEND)) {
  console.error(`No encuentro el frontend en ${FRONTEND}`);
  process.exit(1);
}

// 1. Copia limpia del frontend
rmSync(WWW, { recursive: true, force: true });
mkdirSync(PANEL, { recursive: true });
cpSync(FRONTEND, PANEL, { recursive: true });
writeFileSync(join(WWW, "index.html"),
  '<!doctype html><meta charset="utf-8"><title>Ludoteca</title>' +
  '<script>location.replace("/panel/index.html")</script>\n');

// 2. Configuración de la API
writeFileSync(join(PANEL, "movil-config.js"),
  `// Generado por scripts/preparar-web.mjs (${LOCAL ? "local" : "producción"}). No editar a mano.\n` +
  `window.LUDOTECA_API = ${JSON.stringify(API)};\n` +
  `window.LUDOTECA_MOVIL = true;\n`);

// 3. Integración con Firebase
cpSync(join(RAIZ, "movil", "movil.js"), join(PANEL, "movil.js"));
cpSync(join(RAIZ, "movil", "movil.css"), join(PANEL, "movil.css"));

// 4. Inyección en las páginas: config y Firebase antes que cualquier otro script
const CABECERA =
  '\n  <script src="movil-config.js"></script>' +
  '\n  <script src="movil.js"></script>' +
  '\n  <link rel="stylesheet" href="movil.css">';
let paginas = 0;
for (const nombre of ["index.html", "login.html", "api.html", "documentacion.html"]) {
  const ruta = join(PANEL, nombre);
  if (!existsSync(ruta)) continue;
  const html = readFileSync(ruta, "utf8");
  if (!html.includes('<meta charset="utf-8">')) throw new Error(`${nombre}: no encuentro <meta charset>`);
  writeFileSync(ruta, html.replace('<meta charset="utf-8">', '<meta charset="utf-8">' + CABECERA));
  paginas++;
}
// En la app, "/panel/" no resuelve al index: se usa la ruta del archivo.
for (const nombre of ["auth.js", "app.js"]) {
  const ruta = join(PANEL, nombre);
  const js = readFileSync(ruta, "utf8")
    .replace('"/panel/";', '"/panel/index.html";');
  writeFileSync(ruta, js);
}

// 5. capacitor.config.json según el modo
const config = {
  appId: "com.luismi0202.ludoteca",
  appName: "Ludoteca",
  webDir: "www",
  server: { androidScheme: "https" },
  android: {
    // Solo en local: el emulador habla con la API del PC por HTTP.
    allowMixedContent: LOCAL,
  },
  plugins: {
    SplashScreen: { launchShowDuration: 1200, backgroundColor: "#5B4BD6", showSpinner: false },
    StatusBar: { backgroundColor: "#5B4BD6", style: "DARK" },
  },
};
if (LOCAL) config.server.cleartext = true;
writeFileSync(join(RAIZ, "capacitor.config.json"), JSON.stringify(config, null, 2) + "\n");

console.log(`www/ preparada (${LOCAL ? "LOCAL" : "PRODUCCIÓN"}): ${paginas} páginas, API = ${API}`);
