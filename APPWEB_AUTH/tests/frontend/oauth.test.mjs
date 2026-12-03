/**
 * Tests unitarios de frontend/oauth.js (vuelta del login con Google / GitHub).
 * Ejecutar:  node --test tests/frontend/
 */
import assert from "node:assert/strict";
import { describe, test } from "node:test";

import { cargarScripts, ElementoFalso, respuesta } from "./entorno.mjs";

const SESION = {
  access_token: "acc.ess.tok",
  refresh_token: "ref.resh.tok",
  usuario: { id: 3, nombre: "Ñandú Pérez", email: "nandu@gmail.test", rol: "usuario" },
};
const carga = (obj) => Buffer.from(JSON.stringify(obj)).toString("base64url");

function paginaLogin({ hash = "", proveedores = { google: false, github: false } } = {}) {
  const google = new ElementoFalso("btn-oauth-google", { dataset: { proveedor: "google" }, hidden: true });
  const github = new ElementoFalso("btn-oauth-github", { dataset: { proveedor: "github" }, hidden: true });
  const elementos = {
    "auth-aviso": new ElementoFalso("auth-aviso", { hidden: true }),
    "auth-social": new ElementoFalso("auth-social", { hidden: true, hijos: [google, github] }),
  };
  const nav = cargarScripts(["oauth.js"], {
    pathname: "/panel/login.html", hash, elementos,
    fetch: async (url) => (url.endsWith("/api/auth/oauth/proveedores") ? respuesta(200, proveedores) : respuesta(404)),
  });
  return { nav, google, github, ...elementos };
}

describe("Vuelta desde Google/GitHub con la sesión (#oauth=...)", () => {
  test("guarda los tokens con las mismas claves que el login normal", () => {
    const { nav } = paginaLogin({ hash: `#oauth=${carga(SESION)}` });
    assert.equal(nav.localStorage.getItem("ludoteca_token"), SESION.access_token);
    assert.equal(nav.localStorage.getItem("ludoteca_refresh"), SESION.refresh_token);
    assert.equal(JSON.parse(nav.localStorage.getItem("ludoteca_usuario")).nombre, "Ñandú Pérez");
  });

  test("borra los tokens de la barra de direcciones", () => {
    const { nav } = paginaLogin({ hash: `#oauth=${carga(SESION)}` });
    assert.deepEqual([...nav.historial], ["/panel/login.html"]);
  });

  test("con una carga corrupta no guarda nada y avisa", async () => {
    const { nav, ...el } = paginaLogin({ hash: "#oauth=esto-no-es-json" });
    assert.equal(nav.localStorage.getItem("ludoteca_token"), null);
    await nav.disparar("DOMContentLoaded");
    assert.equal(el["auth-aviso"].hidden, false);
    assert.match(el["auth-aviso"].textContent, /No se pudo completar/);
  });
});

describe("Vuelta con error (#oauth_error=...)", () => {
  test("muestra el mensaje del servidor y no guarda sesión", async () => {
    const mensaje = "Tu cuenta de GitHub no tiene un email verificado.";
    const { nav, ...el } = paginaLogin({ hash: `#oauth_error=${encodeURIComponent(mensaje)}` });
    await nav.disparar("DOMContentLoaded");
    assert.equal(el["auth-aviso"].textContent, mensaje);
    assert.equal(el["auth-aviso"].hidden, false);
    assert.equal(nav.localStorage.getItem("ludoteca_token"), null);
    assert.deepEqual([...nav.historial], ["/panel/login.html"]);
  });
});

describe("Botones «Continuar con…»", () => {
  test("sin proveedores configurados, el bloque queda oculto", async () => {
    const { nav, ...el } = paginaLogin();
    await nav.disparar("DOMContentLoaded");
    assert.equal(el["auth-social"].hidden, true);
  });

  test("solo aparece el botón del proveedor configurado, con su enlace", async () => {
    const { nav, google, github, ...el } = paginaLogin({ proveedores: { google: true, github: false } });
    await nav.disparar("DOMContentLoaded");
    assert.equal(el["auth-social"].hidden, false);
    assert.equal(google.hidden, false);
    assert.equal(google.href, "/api/auth/oauth/google/login");
    assert.equal(github.hidden, true);
  });

  test("sin hash no toca la sesión ni el historial", () => {
    const { nav } = paginaLogin();
    assert.equal(nav.localStorage.datos.size, 0);
    assert.equal(nav.historial.length, 0);
  });
});
