/**
 * Tests unitarios de frontend/app.js (panel principal).
 * Ejecutar:  node --test tests/frontend/
 */
import assert from "node:assert/strict";
import { describe, test } from "node:test";

import { cargarScripts, jwtFalso, respuesta } from "./entorno.mjs";

const ahora = () => Math.floor(Date.now() / 1000);
const TOKEN_VALIDO = jwtFalso({ sub: "1", exp: ahora() + 3600, tipo: "access" });
const USUARIO = (rol) => JSON.stringify({ id: 1, nombre: "Ana", email: "ana@x.test", rol });

/** Panel con sesión iniciada (si no, app.js redirige al login al cargar). */
function panel(opciones = {}) {
  return cargarScripts(["app.js"], {
    storage: {
      ludoteca_token: TOKEN_VALIDO,
      ludoteca_refresh: "refresh-viejo",
      ludoteca_usuario: USUARIO("usuario"),
      ...opciones.storage,
    },
    ...opciones,
  });
}

describe("Protección de la página", () => {
  test("sin tokens redirige al login nada más cargar", () => {
    const nav = cargarScripts(["app.js"], { storage: {} });
    assert.deepEqual([...nav.redirecciones], ["/panel/login.html"]);
  });

  test("con access token no redirige", () => {
    assert.equal(panel().redirecciones.length, 0);
  });

  test("solo con refresh token tampoco redirige (renovará la sesión)", () => {
    const nav = cargarScripts(["app.js"], { storage: { ludoteca_refresh: "r" } });
    assert.equal(nav.redirecciones.length, 0);
  });

  test("abierto como archivo local apunta al login local", () => {
    const nav = cargarScripts(["app.js"], { storage: {}, protocol: "file:" });
    assert.deepEqual([...nav.redirecciones], ["login.html"]);
  });
});

describe("Escapado de HTML (protección XSS)", () => {
  test("esc() escapa los cinco caracteres peligrosos", () => {
    const nav = panel();
    assert.equal(nav.evaluar(`esc('<a href="x">\\'&')`), "&lt;a href=&quot;x&quot;&gt;&#39;&amp;");
  });

  test("esc() convierte null/undefined en cadena vacía", () => {
    const nav = panel();
    assert.equal(nav.evaluar("esc(null)"), "");
    assert.equal(nav.evaluar("esc(undefined)"), "");
    assert.equal(nav.evaluar("esc(0)"), "0");
  });

  test("una tarjeta con título malicioso no inyecta HTML", () => {
    const nav = panel();
    const html = nav.evaluar(`tarjetaJuego({
      id: 1, titulo: '<img src=x onerror=alert(1)>', anio_lanzamiento: 2024,
      caratula_url: 'javascript:alert(2)" onload="x', puntuacion: 9,
      generos: [{ nombre: '<script>robar()</script>' }], clasificacion: 'PEGI 12' })`);
    assert.ok(!html.includes("<img src=x"), "el título no debe convertirse en etiqueta");
    assert.ok(!html.includes("<script>"), "el género no debe convertirse en etiqueta");
    assert.ok(html.includes("&lt;img src=x onerror=alert(1)&gt;"));
    assert.ok(!html.includes('" onload="x'), "la URL no puede cerrar el atributo src");
  });
});

describe("Tokens JWT en el navegador", () => {
  test("datosToken() decodifica el payload (base64url)", () => {
    const nav = panel();
    const token = jwtFalso({ sub: "42", nombre: "José ~?>", exp: 123 });
    assert.equal(nav.evaluar(`datosToken(${JSON.stringify(token)}).sub`), "42");
    assert.equal(nav.evaluar(`datosToken(${JSON.stringify(token)}).exp`), 123);
  });

  test("datosToken() devuelve null con un token roto", () => {
    const nav = panel();
    assert.equal(nav.evaluar("datosToken('no-es-un-jwt')"), null);
    assert.equal(nav.evaluar("datosToken('')"), null);
  });

  test("accessPorCaducar(): falso si queda tiempo, cierto si caduca pronto o no hay token", () => {
    assert.equal(panel().evaluar("accessPorCaducar()"), false);
    const casiCaducado = jwtFalso({ sub: "1", exp: ahora() + 30 });
    assert.equal(panel({ storage: { ludoteca_token: casiCaducado } }).evaluar("accessPorCaducar()"), true);
    const sinToken = cargarScripts(["app.js"], { storage: { ludoteca_refresh: "r" } });
    assert.equal(sinToken.evaluar("accessPorCaducar()"), true);
  });

  test("cabeceraAuth() añade el Bearer solo si hay token", () => {
    assert.equal(panel().evaluar("cabeceraAuth().Authorization"), `Bearer ${TOKEN_VALIDO}`);
    const sinToken = cargarScripts(["app.js"], { storage: { ludoteca_refresh: "r" } });
    assert.equal(sinToken.evaluar("Object.keys(cabeceraAuth()).length"), 0);
  });
});

describe("Permisos según el rol", () => {
  for (const [rol, admin, gestiona, etiqueta] of [
    ["usuario", false, false, "Usuario"],
    ["gestor", false, true, "Gestor"],
    ["admin", true, true, "Administrador"],
  ]) {
    test(`rol ${rol}: esAdmin=${admin}, puedeGestionar=${gestiona}`, () => {
      const nav = panel({ storage: { ludoteca_usuario: USUARIO(rol) } });
      assert.equal(nav.evaluar("esAdmin()"), admin);
      assert.equal(nav.evaluar("puedeGestionar()"), gestiona);
      assert.equal(nav.evaluar(`etqRol("${rol}")`), etiqueta);
    });
  }

  test("etqRol() con un rol desconocido lo devuelve tal cual", () => {
    assert.equal(panel().evaluar('etqRol("superjefe")'), "superjefe");
  });
});

describe("Construcción de consultas a la API", () => {
  test("queryCatalogo() incluye solo los filtros rellenos", () => {
    const nav = panel();
    assert.equal(nav.evaluar("queryCatalogo()"), "orden=recientes&pagina=1&por_pagina=12");
    nav.evaluar(`Object.assign(state.catalogo, { q: "mario kart", genero: "Plataformas", pagina: 2 })`);
    const q = new URLSearchParams(nav.evaluar("queryCatalogo()"));
    assert.equal(q.get("q"), "mario kart");
    assert.equal(q.get("genero"), "Plataformas");
    assert.equal(q.get("pagina"), "2");
    assert.equal(q.get("plataforma"), null);
  });

  test("queryColeccion() manda favorito=true solo si está marcado", () => {
    const nav = panel();
    assert.equal(new URLSearchParams(nav.evaluar("queryColeccion()")).get("favorito"), null);
    nav.evaluar(`Object.assign(state.coleccion, { favorito: true, estado: "digital" })`);
    const q = new URLSearchParams(nav.evaluar("queryColeccion()"));
    assert.equal(q.get("favorito"), "true");
    assert.equal(q.get("estado"), "digital");
  });

  test("queryUsuarios() filtra por rol y búsqueda", () => {
    const nav = panel();
    nav.evaluar(`Object.assign(state.usuarios, { q: "ana", rol: "gestor" })`);
    assert.equal(nav.evaluar("queryUsuarios()"), "q=ana&rol=gestor&pagina=1&por_pagina=10");
  });
});

describe("Utilidades de interfaz", () => {
  test("badgeNota() redondea a un decimal y no pinta nada sin nota", () => {
    const nav = panel();
    assert.match(nav.evaluar("badgeNota(8.46)"), /★ 8\.5</);
    assert.equal(nav.evaluar("badgeNota(null)"), "");
  });

  test("debounce() solo ejecuta la última llamada de una ráfaga", async () => {
    const nav = panel();
    nav.evaluar("var llamadas = []; var f = debounce((x) => llamadas.push(x), 30); f(1); f(2); f(3);");
    await new Promise((r) => setTimeout(r, 80));
    assert.equal(nav.evaluar("llamadas.join(',')"), "3");
  });

  test("usuarioGuardado() tolera JSON corrupto", () => {
    const nav = panel({ storage: { ludoteca_usuario: "{roto" } });
    assert.equal(nav.evaluar("usuarioGuardado()"), null);
  });
});

describe("Sesión: renovación automática y errores de la API", () => {
  test("renovarSesion() hace una sola petición aunque la pidan varias a la vez", async () => {
    let refrescos = 0;
    const nav = panel({
      fetch: async (url) => {
        if (url.endsWith("/api/auth/refresh")) {
          refrescos++;
          await new Promise((r) => setTimeout(r, 20));
          return respuesta(200, { access_token: "nuevo-access", refresh_token: "nuevo-refresh",
                                  usuario: { id: 1, nombre: "Ana", rol: "usuario" } });
        }
        return respuesta(404, {});
      },
    });
    const resultados = await nav.evaluar("Promise.all([renovarSesion(), renovarSesion(), renovarSesion()])");
    assert.deepEqual([...resultados], [true, true, true]);
    assert.equal(refrescos, 1);
    assert.equal(nav.localStorage.getItem("ludoteca_token"), "nuevo-access");
    assert.equal(nav.localStorage.getItem("ludoteca_refresh"), "nuevo-refresh");
  });

  test("api(): un 401 renueva el token y repite la petición", async () => {
    let intentos = 0;
    const nav = panel({
      fetch: async (url) => {
        if (url.endsWith("/api/auth/refresh")) {
          return respuesta(200, { access_token: "nuevo-access", refresh_token: "nuevo-refresh" });
        }
        intentos++;
        return intentos === 1 ? respuesta(401, { detail: "caducado" }) : respuesta(200, { total: 10 });
      },
    });
    const datos = await nav.evaluar('api("/api/videojuegos")');
    assert.equal(datos.total, 10);
    assert.equal(intentos, 2);
    const ultima = nav.llamadasFetch.at(-1);
    assert.equal(ultima.headers.Authorization, "Bearer nuevo-access");
  });

  test("api(): si el refresh también falla, cierra la sesión y manda al login", async () => {
    const nav = panel({ fetch: async () => respuesta(401, { detail: "no" }) });
    await assert.rejects(nav.evaluar('api("/api/colecciones")'), /Sesión caducada/);
    assert.equal(nav.localStorage.getItem("ludoteca_token"), null);
    assert.equal(nav.localStorage.getItem("ludoteca_refresh"), null);
    assert.deepEqual([...nav.redirecciones], ["/panel/login.html"]);
    assert.match(nav.sessionStorage.getItem("ludoteca_aviso"), /caducado/);
  });

  test("api(): convierte los errores de validación (422) en un mensaje legible", async () => {
    const nav = panel({
      fetch: async () => respuesta(422, { detail: [{ msg: "título obligatorio" }, { msg: "año no válido" }] }),
    });
    await assert.rejects(nav.evaluar('api("/api/videojuegos", { method: "POST", body: {} })'),
      { message: "título obligatorio · año no válido" });
  });

  test("api(): usa el detail de la API como mensaje (403)", async () => {
    const nav = panel({ fetch: async () => respuesta(403, { detail: "Necesitas rol gestor o admin" }) });
    await assert.rejects(nav.evaluar('api("/api/videojuegos", { method: "DELETE" })'),
      { message: "Necesitas rol gestor o admin" });
  });

  test("api(): un 204 sin cuerpo devuelve null", async () => {
    const nav = panel({ fetch: async () => respuesta(204) });
    assert.equal(await nav.evaluar('api("/api/colecciones/1", { method: "DELETE" })'), null);
  });
});
