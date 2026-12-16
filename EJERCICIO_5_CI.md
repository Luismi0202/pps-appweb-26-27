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
Además se ha añadido un **análisis de dependencias** (vulnerabilidades
conocidas y licencias de las librerías de terceros) con su propio workflow y
**Dependabot** ([§4.4](#44-análisis-de-dependencias)).

---

## Dónde está cada cosa

| Qué | Archivo | Sección |
|-----|---------|---------|
| El pipeline (workflow) | [`.github/workflows/pruebas-appweb.yml`](./.github/workflows/pruebas-appweb.yml) | [§3](#3-el-pipeline) |
| Tests de backend (API) | [`tests/probar_api.py`](./APPWEB_AUTH/tests/probar_api.py) · [`tests/oauth/`](./APPWEB_AUTH/tests/oauth/test_oauth.py) · [`tests/ddos/`](./APPWEB_AUTH/tests/ddos/test_anti_ddos.py) | [§4.1](#41-backend) |
| Tests de frontend (JavaScript) **— nuevos** | [`tests/frontend/`](./APPWEB_AUTH/tests/frontend/) | [§4.2](#42-frontend) |
| Tests funcionales end-to-end (Selenium) | [`tests/funcionales/`](./APPWEB_AUTH/tests/funcionales/) | [§4.3](#43-end-to-end) |
| Resumen de resultados en GitHub **— nuevo** | [`tests/ci/resumen_junit.py`](./APPWEB_AUTH/tests/ci/resumen_junit.py) | [§5](#5-resultados-visibles-en-github) |
| Análisis de dependencias (workflow) **— nuevo** | [`.github/workflows/dependencias.yml`](./.github/workflows/dependencias.yml) · [`tests/ci/resumen_dependencias.py`](./APPWEB_AUTH/tests/ci/resumen_dependencias.py) | [§4.4](#44-análisis-de-dependencias) |
| Actualizaciones automáticas (Dependabot) **— nuevo** | [`.github/dependabot.yml`](./.github/dependabot.yml) | [§4.4](#44-análisis-de-dependencias) |
| Cómo verlo y lanzarlo | — | [§6](#6-cómo-comprobar-que-está-automatizado) |
| Ejecutarlo en local | — | [§7](#7-ejecutar-los-mismos-tests-en-local) |
| Resultados | — | [§8](#8-resultados) |

---

## Índice

1. [Por qué GitHub Actions](#1-por-qué-github-actions)
2. [Cuándo se ejecuta](#2-cuándo-se-ejecuta)
3. [El pipeline](#3-el-pipeline)
4. [Qué prueba cada etapa](#4-qué-prueba-cada-etapa) (incluye el [análisis de dependencias](#44-análisis-de-dependencias))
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

El **análisis de dependencias** va en un workflow aparte
([`dependencias.yml`](./.github/workflows/dependencias.yml)), que se lanza al
cambiar `requirements*.txt`, a mano y **cada lunes** de forma programada
([§4.4](#44-análisis-de-dependencias)).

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
| `frontend` | Tests de frontend (JavaScript) | Node.js 22 (`node --test`) | 51 tests unitarios de `app.js`, `auth.js` y `oauth.js` (45 + 6 de la app móvil del [ejercicio 6](./EJERCICIO_6_MOVIL.md)) | — |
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

### 4.4 Análisis de dependencias

Los tests comprueban **nuestro** código, pero la app depende de **22 paquetes
de terceros** en producción (FastAPI, Starlette, PyJWT, SQLAlchemy, bcrypt…
y sus dependencias), y **69** contando las herramientas de pruebas. Si una de
esas librerías tiene una vulnerabilidad conocida, la app la hereda aunque
nuestro código sea correcto. El **análisis de dependencias** (SCA, *Software
Composition Analysis*) lo comprueba automáticamente.

#### Qué se ha añadido

| Pieza | Archivo | Qué hace |
|-------|---------|----------|
| Workflow de dependencias | [`.github/workflows/dependencias.yml`](./.github/workflows/dependencias.yml) | Pasa **pip-audit** a `requirements.txt` y `requirements-test.txt` (incluidas las dependencias transitivas) e inventaría las **licencias** de producción con **pip-licenses** en un entorno limpio |
| Política y resumen | [`tests/ci/resumen_dependencias.py`](./APPWEB_AUTH/tests/ci/resumen_dependencias.py) | Escribe la tabla en la página de la ejecución y **hace fallar el job** si hay una vulnerabilidad en producción o una licencia GPL/AGPL |
| Dependabot | [`.github/dependabot.yml`](./.github/dependabot.yml) | Cada lunes abre *pull requests* para actualizar las librerías de Python, las acciones de los workflows y la imagen base de Docker; cada PR pasa por el CI antes de fusionarse |

**Cuándo se ejecuta:** al cambiar `requirements*.txt`, en los *pull requests*
que las toquen, a mano (**Run workflow**) y **cada lunes a las 06:00 UTC**
(`schedule`). Esto último es lo importante: aunque no se toque el código, cada
semana se publican vulnerabilidades nuevas de librerías que ya usamos.

**Política:**

| Situación | Resultado |
|-----------|-----------|
| Vulnerabilidad conocida en producción (`requirements.txt`) | ❌ El job falla |
| Vulnerabilidad en una herramienta de pruebas (`requirements-test.txt`) | ⚠️ Se informa, no bloquea (no se despliega) |
| Licencia *copyleft* fuerte (GPL / AGPL) en producción | ❌ El job falla: obligaría a publicar el código con esa licencia |
| Versiones incompatibles entre sí (`pip check`) | ❌ El job falla |

#### Resultados del análisis (9/12/2026)

**1. Vulnerabilidades en las versiones que se instalan hoy: ninguna.**

| Conjunto | Paquetes analizados | Vulnerabilidades |
|----------|--------------------:|-----------------:|
| Producción (`requirements.txt`) | 22 | ✅ 0 |
| Pruebas (`requirements-test.txt`) | 69 | ✅ 0 |

**2. Hallazgo: `requirements.txt` permitía instalar versiones vulnerables.**
El resultado anterior es limpio porque pip instala la última versión, pero el
archivo solo fijaba versiones **mínimas** (`>=`). Al auditar esos mínimos,
incluidas las dependencias transitivas:

| Paquete | Mínimo permitido | Vulnerabilidades conocidas | Corregido en | Para qué lo usa la app |
|---------|------------------|---------------------------:|--------------|------------------------|
| `pyjwt` | 2.8.0 (`pyjwt>=2.8`) | **15** | 2.15.0 | Firmar y verificar los **tokens de sesión** (JWT) |
| `starlette` | 0.38.6 (la que trae `fastapi>=0.115`) | **7** | 1.3.1 | Servidor HTTP sobre el que corre FastAPI: procesa **todas las peticiones** |

Es decir: una imagen Docker, una caché de Render o un entorno instalado hace
tiempo podían cumplir `requirements.txt` y tener 22 vulnerabilidades. **Se ha
corregido** subiendo esos mínimos a las primeras versiones arregladas:

```diff
 fastapi>=0.115
+starlette>=1.3.1
 uvicorn[standard]>=0.30
 sqlalchemy>=2.0
-pyjwt>=2.8
+pyjwt>=2.15.0
 bcrypt>=4.0
```

Comprobado después del cambio: los mínimos nuevos salen limpios en pip-audit,
`pip check` no encuentra conflictos, y los tests siguen pasando (backend 30/30,
frontend 45/45), porque las versiones que ya se usaban cumplen esos mínimos.

**3. Licencias de producción: todas permisivas.**

| Licencia | Paquetes |
|----------|---------:|
| MIT | 13 |
| BSD-3-Clause | 6 |
| Apache-2.0 | 2 |
| PSF-2.0 | 1 |
| GPL / AGPL | ✅ 0 |

<details><summary>Inventario completo de las 22 dependencias de producción</summary>

| Paquete | Versión | Licencia |
|---------|---------|----------|
| annotated-doc | 0.0.7 | MIT |
| annotated-types | 0.8.0 | MIT |
| anyio | 4.16.0 | MIT |
| bcrypt | 5.1.0 | Apache-2.0 |
| click | 8.5.1 | BSD-3-Clause |
| fastapi | 0.166.0 | MIT |
| h11 | 0.16.0 | MIT |
| httptools | 0.9.0 | MIT |
| idna | 3.21 | BSD-3-Clause |
| opentelemetry-api | 1.46.1 | Apache-2.0 |
| pydantic | 2.14.4 | MIT |
| pydantic_core | 2.50.5 | MIT |
| PyJWT | 2.15.1 | MIT |
| python-dotenv | 1.2.4 | BSD-3-Clause |
| PyYAML | 6.0.4 | MIT |
| SQLAlchemy | 2.1.10 | MIT |
| starlette | 1.10.0 | BSD-3-Clause |
| typing-inspection | 0.4.5 | MIT |
| typing_extensions | 4.16.0 | PSF-2.0 |
| uvicorn | 0.56.0 | BSD-3-Clause |
| watchfiles | 1.3.0 | MIT |
| websockets | 17.4 | BSD-3-Clause |

</details>

**4. La herramienta detecta de verdad (controles positivos).** Un "todo limpio"
solo vale si la herramienta es capaz de encontrar algo, así que se probó con
casos que **deben** fallar:

| Prueba | Resultado |
|--------|-----------|
| pip-audit con `requests==2.25.1` y `pyjwt==2.3.0` (versiones antiguas) | ❌ 8 + 18 vulnerabilidades, exit 1 |
| Política con el `requirements.txt` antiguo (mínimos vulnerables) | ❌ exit 1; tabla con `pyjwt` y `starlette` y la versión que lo corrige |
| Política con una licencia GPL en producción | ❌ exit 1; *"Licencias no permitidas: libreria-gpl"* |

Así queda el resumen en la página de la ejecución cuando todo está bien:

> ### ✅ Análisis de dependencias
> | Comprobación | Paquetes | Resultado |
> |--------------|---------:|-----------|
> | Vulnerabilidades en producción (`requirements.txt`) | 22 | ✅ ninguna |
> | Vulnerabilidades en pruebas (`requirements-test.txt`) | 69 | ✅ ninguna |
> | Licencias copyleft (GPL/AGPL) en producción | 22 | ✅ ninguna |

Y cuando no (con el `requirements.txt` antiguo):

> ### ❌ Análisis de dependencias
> | Paquete | Versión | Vulnerabilidades | Corregido en |
> |---------|---------|-----------------:|--------------|
> | `pyjwt` | 2.8.0 | 15 (GHSA-pxh4-856f-4h89, PYSEC-2025-183, …) | 2.14.0, 2.15.0 |
> | `starlette` | 0.38.6 | 7 (PYSEC-2026-161, PYSEC-2026-1941, …) | 1.3.0, 1.3.1 |

#### Dependabot

[`.github/dependabot.yml`](./.github/dependabot.yml) cubre tres ecosistemas, todos
los lunes:

| Ecosistema | Carpeta | Qué actualiza |
|------------|---------|---------------|
| `pip` | `/APPWEB_AUTH` | `requirements.txt` y `requirements-test.txt` |
| `github-actions` | `/` | `actions/checkout`, `setup-python`, `setup-node`, `upload-artifact`… (de paso quita los avisos de *Node.js 20 is deprecated*) |
| `docker` | `/APPWEB_AUTH` | La imagen base `python:3.12-slim` del [ejercicio 4](./EJERCICIO_4_DOCKER.md) |

Cada PR de Dependabot lanza los dos workflows: si la versión nueva rompe un
test o trae una vulnerabilidad, se ve antes de fusionarla.

> ⚠️ Dependabot necesita estar permitido en el repositorio. En los repos de una
> organización (el del IES) puede estar desactivado por el administrador; en
> el repo personal funciona por defecto. Si tras el push no aparecen PRs de
> Dependabot en una semana, revisar *Settings → Code security* (requiere
> permisos de administrador). El workflow `dependencias.yml` funciona igual en
> cualquier caso.

### Resumen

| Tipo | Tests | Herramienta | Job |
|------|------:|-------------|-----|
| Backend | 110 + 30 | `probar_api.py` + pytest | `backend` |
| Frontend | 51 (45 + 6 del ejercicio 6) | `node --test` | `frontend` |
| End-to-end | 23 | Selenium + pytest | `e2e` |
| Carga (humo) | 20 usuarios / 45 s | Locust | `carga-humo` |
| Dependencias | 22 paquetes de producción + 69 de pruebas | pip-audit + pip-licenses | `dependencias.yml` → `auditoria` |
| **Total** | **98 tests + 110 comprobaciones + análisis de 69 paquetes** | | |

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
| Dependencias: vulnerabilidades | `pip install pip-audit` y `pip-audit -r requirements.txt` (y `-r requirements-test.txt`) |
| Dependencias: licencias | en un entorno solo con `requirements.txt`: `pip install pip-licenses` y `pip-licenses` |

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

### Análisis de dependencias (9/12/2026)

| Comprobación | Resultado |
|--------------|-----------|
| pip-audit, producción (22 paquetes) | ✅ 0 vulnerabilidades |
| pip-audit, pruebas (69 paquetes) | ✅ 0 vulnerabilidades |
| Mínimos de `requirements.txt` | ⚠️ Permitían `pyjwt 2.8` (15 vulns) y `starlette 0.38.6` (7) → **corregido** a `pyjwt>=2.15.0` y `starlette>=1.3.1` |
| Licencias de producción | ✅ 22 permisivas (MIT, BSD, Apache, PSF), 0 GPL/AGPL |
| `pip check` | ✅ Sin conflictos |
| Controles positivos (versiones vulnerables y licencia GPL) | ✅ El job falla, como debe |
| Tests tras subir los mínimos | ✅ Backend 30/30, frontend 45/45 |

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
| `requirements.txt` con solo mínimos (`>=`) permitía versiones vulnerables | Hoy se instala lo último y sale limpio, pero los mínimos tenían 22 vulnerabilidades | Subir los mínimos de `pyjwt` y `starlette`; el workflow semanal avisará de las nuevas |
| ¿Fijar todas las versiones exactas (`==`)? | Sería reproducible, pero se quedarían sin parches de seguridad si nadie las actualiza | Mínimos seguros + Dependabot que propone las subidas + pip-audit semanal |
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
- El **análisis de dependencias** (pip-audit + licencias, semanal) encontró
  que `requirements.txt` permitía instalar versiones de **PyJWT y Starlette con
  22 vulnerabilidades conocidas**; se han subido los mínimos y ahora un fallo
  así haría saltar el CI. **Dependabot** propondrá cada semana las
  actualizaciones de librerías, acciones e imagen Docker.

**Mejoras posibles:**

| Mejora | Para qué |
|--------|----------|
| Regla de protección de la rama `main` que exija el workflow en verde | Que no se pueda fusionar un *pull request* con tests rotos (lo activa el administrador del repositorio) |
| Job que construya la imagen Docker del [ejercicio 4](./EJERCICIO_4_DOCKER.md) y compruebe que arranca *healthy* | Detectar si se rompe el `Dockerfile` |
| Escanear la imagen Docker con Trivy o Grype | Vulnerabilidades del sistema operativo de la imagen (Debian), no solo de Python |
| Archivo de versiones bloqueadas (`pip-compile` con *hashes*) | Instalaciones idénticas y verificadas en local, CI, Docker y Render |
| Informe de cobertura de código (`pytest-cov`, `node --test --experimental-test-coverage`) | Saber qué parte del código queda sin probar |
| Paso final de despliegue (*Deploy Hook* de Render) solo si todo pasa | Pasar de CI a CI/CD completo |
