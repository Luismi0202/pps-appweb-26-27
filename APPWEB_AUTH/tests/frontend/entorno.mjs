/**
 * Entorno de navegador simulado para probar los scripts del panel con Node.
 *
 * Los archivos de frontend/ (app.js, auth.js, oauth.js) son scripts clásicos
 * de navegador, no módulos. En vez de cambiarlos, se cargan tal cual dentro
 * de un contexto aislado de `node:vm` que tiene lo mínimo del navegador que
 * usan: localStorage, sessionStorage, location, history, document (eventos y
 * elementos por id) y fetch. Todo es falso y controlable desde la prueba.
 */
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import vm from "node:vm";

const FRONTEND = join(dirname(fileURLToPath(import.meta.url)), "..", "..", "frontend");

/** Almacenamiento tipo localStorage respaldado por un Map. */
export class AlmacenFalso {
  constructor(inicial = {}) { this.datos = new Map(Object.entries(inicial)); }
  getItem(k) { return this.datos.has(k) ? this.datos.get(k) : null; }
  setItem(k, v) { this.datos.set(k, String(v)); }
  removeItem(k) { this.datos.delete(k); }
  clear() { this.datos.clear(); }
}

/** Elemento HTML mínimo: lo justo para lo que tocan los scripts. */
export class ElementoFalso {
  constructor(id = "", { dataset = {}, hidden = false, hijos = [] } = {}) {
    this.id = id;
    this.dataset = dataset;
    this.hidden = hidden;
    this.textContent = "";
    this.href = "";
    this.hijos = hijos;
  }
  querySelectorAll(selector) {
    return selector === "[data-proveedor]" ? this.hijos.filter((h) => h.dataset.proveedor) : [];
  }
}

/** Respuesta de fetch falsa. */
export function respuesta(status, cuerpo) {
  return {
    status,
    ok: status >= 200 && status < 300,
    async json() {
      if (cuerpo === undefined) throw new SyntaxError("sin cuerpo");
      return cuerpo;
    },
  };
}

/** Codifica un objeto como el payload de un JWT (base64url, sin firma real). */
export function jwtFalso(payload) {
  const b64 = (o) => Buffer.from(JSON.stringify(o)).toString("base64url");
  return `${b64({ alg: "HS256", typ: "JWT" })}.${b64(payload)}.firma`;
}

/**
 * Crea un "navegador" y carga en él los scripts indicados.
 *
 * @param {string[]} scripts  nombres de archivo dentro de frontend/
 * @param {object} opciones   localStorage inicial, URL (pathname/hash), fetch y elementos
 */
export function cargarScripts(scripts, {
  storage = {}, pathname = "/panel/", hash = "", protocol = "http:",
  fetch = async () => respuesta(200, {}), elementos = {},
  apiMovil = undefined,   // simula la app móvil, que define window.LUDOTECA_API
} = {}) {
  const eventos = {};
  const nav = {
    localStorage: new AlmacenFalso(storage),
    sessionStorage: new AlmacenFalso(),
    redirecciones: [],
    historial: [],
    llamadasFetch: [],
    elementos,
  };
  const location = {
    protocol, pathname, hash, search: "",
    href: `${protocol}//localhost${pathname}${hash}`,
    replace(url) { nav.redirecciones.push(url); },
  };
  const contexto = {
    console,
    setTimeout, clearTimeout, Promise, Date, JSON, Math, Number, String, Array, Object,
    URLSearchParams, TextDecoder, Uint8Array, SyntaxError, Error,
    atob: (s) => Buffer.from(s, "base64").toString("latin1"),
    btoa: (s) => Buffer.from(s, "latin1").toString("base64"),
    localStorage: nav.localStorage,
    sessionStorage: nav.sessionStorage,
    location,
    history: { replaceState: (_estado, _titulo, url) => { nav.historial.push(url); location.hash = ""; } },
    fetch: async (url, opciones = {}) => {
      nav.llamadasFetch.push({ url, ...opciones });
      return fetch(url, opciones);
    },
    document: {
      addEventListener: (tipo, fn) => { (eventos[tipo] ||= []).push(fn); },
      getElementById: (id) => elementos[id] ?? null,
      querySelector: (sel) => (sel.startsWith("#") ? elementos[sel.slice(1)] ?? null : null),
      querySelectorAll: () => [],
    },
    window: { scrollTo() {} },
  };
  contexto.window.localStorage = contexto.localStorage;
  if (apiMovil !== undefined) contexto.window.LUDOTECA_API = apiMovil;
  vm.createContext(contexto);

  for (const nombre of scripts) {
    const codigo = readFileSync(join(FRONTEND, nombre), "utf8");
    vm.runInContext(codigo, contexto, { filename: `frontend/${nombre}` });
  }

  /** Evalúa una expresión dentro del "navegador" (ve las const/let de los scripts). */
  nav.evaluar = (expresion) => vm.runInContext(expresion, contexto);
  /** Dispara un evento de document (p. ej. DOMContentLoaded) y espera a sus manejadores. */
  nav.disparar = async (tipo) => { for (const fn of eventos[tipo] ?? []) await fn(); };
  nav.contexto = contexto;
  return nav;
}
