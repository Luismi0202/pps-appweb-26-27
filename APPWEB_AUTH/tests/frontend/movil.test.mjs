/**
 * La app móvil (Capacitor) sirve el panel desde dentro del APK, así que no
 * puede usar rutas relativas: define window.LUDOTECA_API con la URL de la
 * API. Estos tests comprueban que los scripts del panel la respetan y que,
 * sin ella, la web se comporta igual que siempre.
 * Ejecutar:  node --test "tests/frontend/*.test.mjs"
 */
import assert from "node:assert/strict";
import { describe, test } from "node:test";

import { cargarScripts, ElementoFalso, jwtFalso, respuesta } from "./entorno.mjs";

const API_RENDER = "https://pps-appweb-26-27-sju7.onrender.com";
const TOKEN = jwtFalso({ sub: "1", exp: Math.floor(Date.now() / 1000) + 3600 });

describe("Dirección de la API en la app móvil (window.LUDOTECA_API)", () => {
  test("web normal: sin LUDOTECA_API las peticiones son relativas", async () => {
    const nav = cargarScripts(["app.js"], { storage: { ludoteca_token: TOKEN } });
    await nav.evaluar('api("/api/salud")');
    assert.equal(nav.llamadasFetch[0].url, "/api/salud");
  });

  test("app móvil: app.js manda las peticiones a la API configurada", async () => {
    const nav = cargarScripts(["app.js"], {
      storage: { ludoteca_token: TOKEN }, apiMovil: API_RENDER,
      fetch: async () => respuesta(200, { total: 10 }),
    });
    await nav.evaluar('api("/api/videojuegos")');
    assert.equal(nav.llamadasFetch[0].url, `${API_RENDER}/api/videojuegos`);
  });

  test("app móvil: el refresh del token también va a la API configurada", async () => {
    const nav = cargarScripts(["app.js"], {
      storage: { ludoteca_refresh: "r" }, apiMovil: API_RENDER,
      fetch: async () => respuesta(200, { access_token: "a", refresh_token: "r2" }),
    });
    await nav.evaluar("renovarSesion()");
    assert.equal(nav.llamadasFetch[0].url, `${API_RENDER}/api/auth/refresh`);
  });

  test("app móvil: el login (auth.js) va a la API configurada", async () => {
    const nav = cargarScripts(["auth.js"], { pathname: "/panel/login.html", apiMovil: API_RENDER });
    await nav.evaluar('api("/api/auth/login", { method: "POST", body: {} })');
    assert.equal(nav.llamadasFetch[0].url, `${API_RENDER}/api/auth/login`);
  });

  test("app móvil: oauth.js pregunta los proveedores a la API configurada", async () => {
    const elementos = { "auth-social": new ElementoFalso("auth-social", { hidden: true }) };
    const nav = cargarScripts(["oauth.js"], {
      pathname: "/panel/login.html", apiMovil: API_RENDER, elementos,
      fetch: async () => respuesta(200, { google: false, github: false }),
    });
    await nav.disparar("DOMContentLoaded");
    assert.equal(nav.llamadasFetch[0].url, `${API_RENDER}/api/auth/oauth/proveedores`);
  });

  test("una cadena vacía también se respeta (mismo origen)", async () => {
    const nav = cargarScripts(["app.js"], { storage: { ludoteca_token: TOKEN }, apiMovil: "" });
    await nav.evaluar('api("/api/salud")');
    assert.equal(nav.llamadasFetch[0].url, "/api/salud");
  });
});
