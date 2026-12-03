/**
 * Tests unitarios de frontend/auth.js (pantalla de login / registro).
 * Ejecutar:  node --test tests/frontend/
 */
import assert from "node:assert/strict";
import { describe, test } from "node:test";

import { cargarScripts, respuesta } from "./entorno.mjs";

const login = (opciones = {}) => cargarScripts(["auth.js"], { pathname: "/panel/login.html", ...opciones });

describe("Arranque de la pantalla de login", () => {
  test("si ya hay access token, entra directamente al panel", async () => {
    const nav = login({ storage: { ludoteca_token: "t" } });
    await nav.disparar("DOMContentLoaded");
    assert.deepEqual([...nav.redirecciones], ["/panel/"]);
  });

  test("con solo refresh token válido, renueva y entra al panel", async () => {
    const nav = login({
      storage: { ludoteca_refresh: "r" },
      fetch: async () => respuesta(200, { access_token: "a", refresh_token: "r2", usuario: { id: 1 } }),
    });
    await nav.disparar("DOMContentLoaded");
    assert.deepEqual([...nav.redirecciones], ["/panel/"]);
    assert.equal(nav.localStorage.getItem("ludoteca_token"), "a");
  });

  test("con refresh caducado, borra la sesión y se queda en el login", async () => {
    const nav = login({
      storage: { ludoteca_refresh: "caducado", ludoteca_usuario: "{}" },
      fetch: async () => respuesta(401, { detail: "Refresh token caducado" }),
      elementos: new Proxy({}, { get: () => ({ addEventListener() {} }) }),
    });
    await nav.disparar("DOMContentLoaded").catch(() => {});
    assert.equal(nav.redirecciones.length, 0);
    assert.equal(nav.localStorage.getItem("ludoteca_refresh"), null);
    assert.equal(nav.localStorage.getItem("ludoteca_usuario"), null);
  });
});

describe("Gestión de la sesión", () => {
  test("guardarSesion() guarda access, refresh y usuario", () => {
    const nav = login();
    nav.evaluar(`guardarSesion({ access_token: "a", refresh_token: "r",
                                 usuario: { id: 7, nombre: "Pepe", rol: "gestor" } })`);
    assert.equal(nav.localStorage.getItem("ludoteca_token"), "a");
    assert.equal(nav.localStorage.getItem("ludoteca_refresh"), "r");
    assert.equal(JSON.parse(nav.localStorage.getItem("ludoteca_usuario")).rol, "gestor");
  });

  test("cerrarSesionLocal() borra las tres claves", () => {
    const nav = login({ storage: { ludoteca_token: "a", ludoteca_refresh: "r", ludoteca_usuario: "{}" } });
    nav.evaluar("cerrarSesionLocal()");
    assert.equal(nav.localStorage.datos.size, 0);
  });

  test("renovarSesion() sin refresh token no llama a la API", async () => {
    const nav = login();
    assert.equal(await nav.evaluar("renovarSesion()"), false);
    assert.equal(nav.llamadasFetch.length, 0);
  });
});

describe("Peticiones a la API desde el login", () => {
  test("login correcto: manda email y contraseña por POST en JSON", async () => {
    const nav = login({ fetch: async () => respuesta(200, { ok: true }) });
    await nav.evaluar(`api("/api/auth/login", { method: "POST", body: { email: "a@b.c", password: "x" } })`);
    const llamada = nav.llamadasFetch[0];
    assert.equal(llamada.url, "/api/auth/login");
    assert.equal(llamada.method, "POST");
    assert.equal(llamada.headers["Content-Type"], "application/json");
    assert.deepEqual(JSON.parse(llamada.body), { email: "a@b.c", password: "x" });
  });

  test("credenciales incorrectas: el error lleva el mensaje de la API", async () => {
    const nav = login({ fetch: async () => respuesta(401, { detail: "Email o contraseña incorrectos" }) });
    await assert.rejects(nav.evaluar(`api("/api/auth/login", { method: "POST", body: {} })`),
      { message: "Email o contraseña incorrectos" });
  });

  test("registro inválido: une los mensajes de validación", async () => {
    const nav = login({ fetch: async () => respuesta(422, { detail: [{ msg: "email no válido" }, { msg: "contraseña corta" }] }) });
    await assert.rejects(nav.evaluar(`api("/api/auth/registro", { method: "POST", body: {} })`),
      { message: "email no válido · contraseña corta" });
  });

  test("límite anti-DDoS (429): muestra el aviso de la API", async () => {
    const nav = login({ fetch: async () => respuesta(429, { detail: "Demasiados intentos de inicio de sesión. Espera un poco." }) });
    await assert.rejects(nav.evaluar(`api("/api/auth/login", { method: "POST", body: {} })`), /Demasiados intentos/);
  });

  test("error sin cuerpo JSON: mensaje genérico con el código", async () => {
    const nav = login({ fetch: async () => respuesta(502) });
    await assert.rejects(nav.evaluar(`api("/api/auth/login", { method: "POST", body: {} })`), { message: "Error 502" });
  });
});
