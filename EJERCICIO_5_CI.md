# Ejercicio 5 – Integración continua: tests de backend, frontend y end-to-end con GitHub Actions

[![Pruebas APPWEB_AUTH](https://github.com/IES-Rafael-Alberti/pps-ciberseguridad-trabajos-pps-26-27-luismi0202/actions/workflows/pruebas-appweb.yml/badge.svg)](https://github.com/IES-Rafael-Alberti/pps-ciberseguridad-trabajos-pps-26-27-luismi0202/actions/workflows/pruebas-appweb.yml)

**Autor:** Luis Miguel Gomila Domínguez
**Aplicación:** API Colección de Videojuegos + panel web "Ludoteca" ([`APPWEB_AUTH`](./APPWEB_AUTH))
**Fecha:** 3 de diciembre de 2026

> **Enunciado:** usando GitHub Actions (o cualquier otra herramienta de
> automatización de CI/CD, por ejemplo Jenkins), automatizar la ejecución de
> los tests de **backend**, **frontend** (opcionales) y **tests funcionales**
> (o *end-to-end*).

Este documento explica cómo se ha automatizado con **GitHub Actions**: el
*pipeline*, qué ejecuta cada etapa, cómo verlo y lanzarlo, y los resultados.

---

## Dónde está cada cosa

| Qué | Archivo | Sección |
|-----|---------|---------|
| El pipeline (workflow) | [`.github/workflows/pruebas-appweb.yml`](./.github/workflows/pruebas-appweb.yml) | [§3](#3-el-pipeline) |
| Tests de backend (API) | [`tests/probar_api.py`](./APPWEB_AUTH/tests/probar_api.py) · [`tests/oauth/`](./APPWEB_AUTH/tests/oauth/test_oauth.py) · [`tests/ddos/`](./APPWEB_AUTH/tests/ddos/test_anti_ddos.py) | [§4.1](#41-backend) |
| Tests de frontend (JavaScript) **— nuevos** | [`tests/frontend/`](./APPWEB_AUTH/tests/frontend/) | [§4.2](#42-frontend) |
| Tests funcionales end-to-end (Selenium) | [`tests/funcionales/`](./APPWEB_AUTH/tests/funcionales/) | [§4.3](#43-end-to-end) |
| Resumen de resultados en GitHub **— nuevo** | [`tests/ci/resumen_junit.py`](./APPWEB_AUTH/tests/ci/resumen_junit.py) | [§5](#5-resultados-visibles-en-github) |
| Cómo verlo y lanzarlo | — | [§6](#6-cómo-comprobar-que-está-automatizado) |
| Ejecutarlo en local | — | [§7](#7-ejecutar-los-mismos-tests-en-local) |
| Resultados | — | [§8](#8-resultados) |

---

## Índice

1. [Por qué GitHub Actions](#1-por-qué-github-actions)
2. [Cuándo se ejecuta](#2-cuándo-se-ejecuta)
3. [El pipeline](#3-el-pipeline)
4. [Qué prueba cada etapa](#4-qué-prueba-cada-etapa)
5. [Resultados visibles en GitHub](#5-resultados-visibles-en-github)
6. [Cómo comprobar que está automatizado](#6-cómo-comprobar-que-está-automatizado)
7. [Ejecutar los mismos tests en local](#7-ejecutar-los-mismos-tests-en-local)
8. [Resultados](#8-resultados)
9. [Incidencias y decisiones](#9-incidencias-y-decisiones)
10. [Conclusiones y mejoras](#10-conclusiones-y-mejoras)

---

## 1. Por qué GitHub Actions

| | **GitHub Actions** (elegido) | Jenkins |
|---|---|---|
| Instalación | Ninguna: viene con el repositorio | Hay que instalar y mantener un servidor (Java, plugins, actualizaciones) |
| Dónde corre | Máquinas de GitHub (*runners*) que se crean y destruyen en cada ejecución | En tu servidor o en agentes que configures |
| Configuración | Un YAML en `.github/workflows/`, versionado con el código | `Jenkinsfile` + configuración en la web de Jenkins |
| Navegador para Selenium | `ubuntu-latest` ya trae Google Chrome | Hay que instalarlo en el agente |
| Coste para este proyecto | Gratis (minutos incluidos) | El servidor donde corra |

El código ya está en GitHub, así que Actions es lo más directo: no hay
infraestructura que mantener y el pipeline viaja con el repositorio.

---

## 2. Cuándo se ejecuta

```yaml
on:
  push:
    branches: [main]
    paths: ["APPWEB_AUTH/**", ".github/workflows/pruebas-appweb.yml"]
  pull_request:
    paths: ["APPWEB_AUTH/**", ".github/workflows/pruebas-appweb.yml"]
  workflow_dispatch:
```

| Acción | ¿Se ejecuta? |
|--------|:------------:|
| `git push` a `main` con cambios en `APPWEB_AUTH/` | ✅ |
| *Pull request* que toque `APPWEB_AUTH/` | ✅ |
| Cambiar el propio workflow | ✅ |
| Botón **Run workflow** (a mano) | ✅ |
| Push que solo cambia documentación de la raíz (README, `.md`, PDF) | ❌ a propósito |

Además, con `concurrency` + `cancel-in-progress`, si haces dos push seguidos se
cancela la ejecución anterior y solo cuenta la última.

---

## 3. El pipeline

```
                ┌──────────────────────────┐
   push / PR ──►│ backend   (Python)       │──┐
                │ probar_api + pytest      │  │
                └──────────────────────────┘  │    ┌────────────────────┐    ┌──────────────────┐
                                              ├───►│ e2e  (Selenium)    │───►│ carga-humo       │
                ┌──────────────────────────┐  │    │ Chrome headless    │    │ (Locust, 45 s)   │
   push / PR ──►│ frontend  (Node.js)      │──┘    └────────────────────┘    └──────────────────┘
                │ node --test              │
                └──────────────────────────┘
       en paralelo                              solo si los dos anteriores pasan
```

| Job | Nombre en GitHub | Herramienta | Qué ejecuta | Depende de |
|-----|------------------|-------------|-------------|------------|
| `backend` | Tests de backend (API) | Python 3.12 + pytest | `probar_api.py` (110 comprobaciones HTTP) + `pytest tests/oauth tests/ddos` (30 tests) | — |
| `frontend` | Tests de frontend (JavaScript) | Node.js 22 (`node --test`) | 45 tests unitarios de `app.js`, `auth.js` y `oauth.js` | — |
| `e2e` | Tests funcionales end-to-end (Selenium) | Python + Selenium + Chrome | `pytest tests/funcionales` (23 tests en navegador real) | `backend`, `frontend` |
| `carga-humo` | Carga corta (Locust) | Locust | 20 usuarios durante 45 s; falla si alguna petición falla | `e2e` |

**Decisiones de diseño:**

- **Backend y frontend en paralelo**: son rápidos e independientes; así el fallo
  se ve antes.
- **El end-to-end después**: es el más lento (abre un navegador). Si la API o el
  JavaScript ya fallan, no merece la pena lanzarlo.
- **Cada job empieza de cero** en una máquina nueva: instala lo que necesita
  (con **caché de pip** para ir más rápido) y levanta la app con una BD
  temporal (`tests/servidor_aislado.py`), así que nunca toca datos reales.
- Cada job **publica sus informes** (JUnit XML, capturas de los fallos de
  Selenium, informe HTML de Locust) como artefactos descargables.

---

## 4. Qué prueba cada etapa

### 4.1 Backend

**a) [`tests/probar_api.py`](./APPWEB_AUTH/tests/probar_api.py)**: 110 comprobaciones contra la API levantada: CRUD de los
7 apartados, filtros y paginación, validaciones (404/409/422), autenticación
JWT (registro, login, refresh, rechazo sin token), aislamiento de la colección
por usuario, permisos por rol (403), cambio y restablecimiento de contraseña
con invalidación de tokens, y borrado de cuentas.

**b) pytest**, 30 tests:

| Archivo | Tests | Qué cubre |
|---------|------:|-----------|
| [`tests/oauth/test_oauth.py`](./APPWEB_AUTH/tests/oauth/test_oauth.py) | 18 | Login con Google/GitHub con los proveedores simulados: alta, vinculación por email, JWT válidos, `state` manipulado, CSRF, email sin verificar, cookie `Secure`… |
| [`tests/ddos/test_anti_ddos.py`](./APPWEB_AUTH/tests/ddos/test_anti_ddos.py) | 12 | Protección anti-DDoS: 429 por IP, fuerza bruta del login, IP falseada, cuerpos de más de 1 MB (413)… |

### 4.2 Frontend

**Nuevos en este ejercicio.** El panel tiene bastante lógica en JavaScript
(sesión con renovación automática del token, permisos por rol, escapado de
HTML contra XSS, vuelta del login social…) que hasta ahora solo se probaba de
forma indirecta con Selenium. Se ha añadido una batería de **tests unitarios**
con el *test runner* que trae Node.js (`node --test`): **sin dependencias, sin
`package.json` y sin navegador**.

**Cómo funcionan:** los archivos del panel son scripts clásicos de navegador, no
módulos, y no se han modificado. [`tests/frontend/entorno.mjs`](./APPWEB_AUTH/tests/frontend/entorno.mjs)
los carga tal cual dentro de un contexto aislado de `node:vm` que simula lo
mínimo del navegador: `localStorage`, `sessionStorage`, `location`, `history`,
`document` y un `fetch` falso que la prueba controla. Así se ejecuta la lógica
real del panel y se comprueba qué guarda, a dónde redirige y qué pide a la API.

| Archivo | Tests | Qué cubre |
|---------|------:|-----------|
| [`app.test.mjs`](./APPWEB_AUTH/tests/frontend/app.test.mjs) | 27 | Redirección al login sin sesión · **escapado XSS** (`esc()` y una tarjeta con título `<img onerror>`) · decodificación de JWT y caducidad · cabecera `Bearer` · permisos por rol · construcción de las consultas (catálogo, colección, usuarios) · `debounce` · **renovación de sesión** (una sola petición aunque la pidan varias a la vez; un 401 renueva y repite; si el refresh falla, cierra la sesión) · mensajes de error 403/422/204 |
| [`auth.test.mjs`](./APPWEB_AUTH/tests/frontend/auth.test.mjs) | 11 | Entrada directa al panel con token · renovación con solo refresh · refresh caducado limpia la sesión · guardar/borrar sesión · petición de login (POST JSON) · mensajes de credenciales incorrectas, validación y límite anti-DDoS (429) |
| [`oauth.test.mjs`](./APPWEB_AUTH/tests/frontend/oauth.test.mjs) | 7 | Vuelta de Google/GitHub: guarda los tokens (con tildes y eñes), los borra de la URL, carga corrupta, `#oauth_error`, botones solo de los proveedores configurados |

### 4.3 End-to-end

[`tests/funcionales/`](./APPWEB_AUTH/tests/funcionales/): 23 tests con **Selenium** que manejan un Chrome real
contra la app levantada (patrón *Page Object*): login, registro, roles en la
interfaz, cerrar sesión, cambio de contraseña, catálogo, búsqueda, filtros,
ficha, añadir a la colección, estadísticas, usuarios, crear y borrar un juego,
y la vuelta del login social. Detallados en el
[ejercicio 3, §4](./DEVOPS_Y_PRUEBAS.md#4-pruebas-funcionales-con-selenium).

### Resumen

| Tipo | Tests | Herramienta | Job |
|------|------:|-------------|-----|
| Backend | 110 + 30 | `probar_api.py` + pytest | `backend` |
| Frontend | 45 | `node --test` | `frontend` |
| End-to-end | 23 | Selenium + pytest | `e2e` |
| Carga (humo) | 20 usuarios / 45 s | Locust | `carga-humo` |
| **Total** | **98 tests + 110 comprobaciones** | | |

---

## 5. Resultados visibles en GitHub

Cada job termina con un paso **Resumen** que escribe una tabla en
`$GITHUB_STEP_SUMMARY`. GitHub la muestra en la página de la ejecución, sin
tener que abrir los logs. La genera [`tests/ci/resumen_junit.py`](./APPWEB_AUTH/tests/ci/resumen_junit.py)
a partir del informe JUnit XML que producen tanto pytest (`--junitxml`) como
Node (`--test-reporter=junit`). Así queda el resumen de la ejecución local de
hoy (§8):

> ### ✅ Backend (pytest)
> | Total | Pasan | Fallan | Omitidos | Tiempo |
> |------:|------:|-------:|---------:|-------:|
> | 30 | 30 | 0 | 0 | 9.6 s |
>
> ### ✅ Frontend (node --test)
> | Total | Pasan | Fallan | Omitidos | Tiempo |
> |------:|------:|-------:|---------:|-------:|
> | 45 | 45 | 0 | 0 | 0.2 s |
>
> ### ✅ End-to-end (Selenium)
> | Total | Pasan | Fallan | Omitidos | Tiempo |
> |------:|------:|-------:|---------:|-------:|
> | 23 | 23 | 0 | 0 | 131.9 s |
>
> ### ✅ Carga corta (Locust, 20 usuarios, 45 s)
> | Peticiones | Fallos | Mediana | p95 | req/s |
> |-----------:|-------:|--------:|----:|------:|
> | 524 | 0 | 9 ms | 210 ms | 12.0 |

Si algo falla, el resumen sale con ❌ y **nombra el test exacto** (comprobado
con un informe con un fallo a propósito):

> ### ❌ Prueba con un fallo
> | Total | Pasan | Fallan | Omitidos | Tiempo |
> |------:|------:|-------:|---------:|-------:|
> | 3 | 1 | 1 | 1 | 3.7 s |
>
> **Tests que fallan:** `tests.funcionales.test_panel::test_busqueda_por_titulo`

**Artefactos** (al final de cada ejecución, en *Artifacts*):

| Artefacto | Contenido |
|-----------|-----------|
| `resultados-backend` | JUnit XML de pytest (backend) |
| `resultados-frontend` | JUnit XML de `node --test` |
| `resultados-e2e` | JUnit XML de Selenium + **capturas de pantalla** de los tests que fallen |
| `informe-carga` | Informe HTML y CSV de Locust |

La insignia (*badge*) al principio de este documento muestra en todo momento
si el último pipeline pasó o falló.

---

## 6. Cómo comprobar que está automatizado

1. **Ver ejecuciones automáticas:** pestaña **Actions** del repositorio (no
   *Settings*) → "Pruebas APPWEB_AUTH". Cada ejecución indica el commit que la
   lanzó y *on: push*: se ejecutó sola, sin hacer nada.
2. **Abrir una ejecución:** se ve el diagrama de los 4 jobs (backend y frontend
   en paralelo, luego e2e y carga), el resumen de §5 y los artefactos.
3. **Lanzarla a mano:** Actions → "Pruebas APPWEB_AUTH" → **Run workflow** →
   rama `main`.
4. **Provocarla:** cualquier cambio dentro de `APPWEB_AUTH/` y push:

```powershell
Add-Content APPWEB_AUTH\README.md ""
```

```powershell
git commit -am "Prueba de CI"
```

```powershell
git push origin main
```

5. **Ver que detecta errores:** rompe un test a propósito (por ejemplo, en
   `tests/frontend/app.test.mjs` cambia un valor esperado), haz push y el job
   `frontend` saldrá ❌; el `e2e` ni se ejecuta, porque depende de él. Después
   deshaz el cambio.

---

## 7. Ejecutar los mismos tests en local

Desde la carpeta `APPWEB_AUTH`, con las dependencias de pruebas instaladas
(`pip install -r requirements-test.txt`) y Node.js 22 o superior:

| Tipo | Comando |
|------|---------|
| Backend (pytest) | `python -m pytest tests/oauth tests/ddos` |
| Backend (batería API) | `python tests/servidor_aislado.py --port 8000` y, en otra terminal, `python tests/probar_api.py` |
| Frontend | `node --test "tests/frontend/*.test.mjs"` |
| End-to-end | `python -m pytest tests/funcionales` |
| Todo pytest junto | `python -m pytest` |

> En Windows, `probar_api.py` va lento con `localhost` (prueba primero IPv6 y
> espera ~2 s por petición). En GitHub (Linux) no pasa.

---

## 8. Resultados

### Ejecución local de los 4 jobs (3/12/2026)

Antes de subirlo, se ejecutaron en local los mismos comandos de cada job del
workflow, en el mismo orden, con un `GITHUB_STEP_SUMMARY` simulado:

| Job | Paso | Resultado |
|-----|------|-----------|
| `backend` | `probar_api.py` | ✅ **110 / 110** comprobaciones |
| `backend` | `pytest tests/oauth tests/ddos` | ✅ **30 / 30** (10,7 s) |
| `frontend` | `node --test` | ✅ **45 / 45** (0,3 s) |
| `e2e` | `pytest tests/funcionales` | ✅ **23 / 23** (2 min 12 s) |
| `carga-humo` | Locust 20 usuarios, 45 s | ✅ **524 peticiones, 0 fallos** (mediana 9 ms) |
| todos | Paso "Resumen" | ✅ Tablas generadas (§5); con un fallo forzado sale ❌ y el nombre del test |

### En GitHub

La versión anterior del workflow (un único job con backend y Selenium, más la
carga) ya pasó en verde en GitHub con el commit `5ed3194`
([ejercicio 3, §8](./DEVOPS_Y_PRUEBAS.md#8-integración-continua-github-actions)).
Esta versión, separada por tipos de test, se ejecutará sola con el primer push
que la incluya: el resultado se ve en la pestaña **Actions** y en la insignia
del principio.

---

## 9. Incidencias y decisiones

| Incidencia | Causa | Solución |
|------------|-------|----------|
| `node --test tests/frontend/` → *Cannot find module* | Desde Node 22, `node --test` espera archivos o patrones, no una carpeta | Usar el patrón `"tests/frontend/*.test.mjs"` (en local y en el workflow) |
| El paso Resumen fallaba en Windows con `UnicodeEncodeError` | Al redirigir la salida, Python en Windows usa `cp1252`, que no tiene ✅/❌ | `sys.stdout.reconfigure(encoding="utf-8")` en `resumen_junit.py` (en Linux no pasaba, pero así es robusto en cualquier sistema) |
| Un paso Resumen podía fallar aunque los tests no | `[ -f x ] && …` devuelve error si el informe no existe | Usar `if [ -f x ]; then …; fi` |
| ¿Modificar el JavaScript del panel para poder probarlo? | Los scripts no son módulos | No: se cargan tal cual en `node:vm` con un navegador simulado (§4.2) |
| ¿Instalar Jest, Mocha o Vitest? | Añadiría `package.json`, `node_modules` y mantenimiento | `node --test` viene con Node y genera JUnit: cero dependencias |
| Las pruebas de estrés completas, contra producción y el ataque DDoS simulado | Tardan minutos, dependen de la máquina o cargan la web pública | Se quedan como pruebas manuales documentadas en el [ejercicio 3](./DEVOPS_Y_PRUEBAS.md); el CI ejecuta una carga corta de humo |

---

## 10. Conclusiones y mejoras

- Los tres tipos de test que pide el enunciado (**backend, frontend y
  end-to-end**) se ejecutan **solos en cada push y pull request**, cada uno en
  su propio job, con dependencias entre ellos, resumen visible e informes
  descargables.
- Se han añadido **45 tests de frontend** (el apartado opcional) sin tocar el
  código del panel ni añadir dependencias.
- En total el pipeline ejecuta **98 tests + 110 comprobaciones de API + una
  carga de humo**; en local pasan todos.

**Mejoras posibles:**

| Mejora | Para qué |
|--------|----------|
| Regla de protección de la rama `main` que exija el workflow en verde | Que no se pueda fusionar un *pull request* con tests rotos (lo activa el administrador del repositorio) |
| Job que construya la imagen Docker del [ejercicio 4](./EJERCICIO_4_DOCKER.md) y compruebe que arranca *healthy* | Detectar si se rompe el `Dockerfile` |
| Subir las acciones a sus versiones para Node 24 (`checkout`, `setup-python`, `setup-node`, `upload-artifact`) | Quitar los avisos de *"Node.js 20 is deprecated"* |
| Informe de cobertura de código (`pytest-cov`, `node --test --experimental-test-coverage`) | Saber qué parte del código queda sin probar |
| Paso final de despliegue (*Deploy Hook* de Render) solo si todo pasa | Pasar de CI a CI/CD completo |
