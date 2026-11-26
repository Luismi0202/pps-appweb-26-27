# Ejercicio 4 – Dockerizar la aplicación: Dockerfile y Docker Compose (APPWEB_AUTH)

**Autor:** Luis Miguel Gomila Domínguez
**Aplicación:** API Colección de Videojuegos + panel web "Ludoteca" ([`APPWEB_AUTH`](./APPWEB_AUTH))
**Fecha:** 26 de noviembre de 2026

Este documento explica cómo se ha **contenedorizado** la aplicación con
**Docker**, para poder levantarla en local con un solo comando y sin instalar
Python ni dependencias: qué archivos se han creado, por qué están hechos así,
cómo levantarla paso a paso y qué resultados ha dado al probarla.

> 📄 **Apuntes en PDF:** la misma guía, con capturas y en formato de apuntes, está en
> [`APUNTES_DOCKER_LUDOTECA.pdf`](./APUNTES_DOCKER_LUDOTECA.pdf).

---

## Dónde está cada cosa

| Qué | Archivo | Sección |
|-----|---------|---------|
| Receta de la imagen | [`APPWEB_AUTH/Dockerfile`](./APPWEB_AUTH/Dockerfile) | [§3.1](#31-dockerfile) |
| Cómo se ejecuta (puertos, volumen, variables) | [`APPWEB_AUTH/docker-compose.yml`](./APPWEB_AUTH/docker-compose.yml) | [§3.2](#32-docker-composeyml) |
| Script de arranque del contenedor | [`APPWEB_AUTH/docker/arranque.py`](./APPWEB_AUTH/docker/arranque.py) | [§3.3](#33-dockerarranquepy) |
| Lo que no entra en la imagen | [`APPWEB_AUTH/.dockerignore`](./APPWEB_AUTH/.dockerignore) | [§3.4](#34-dockerignore) |
| Plantilla de configuración | [`APPWEB_AUTH/.env.example`](./APPWEB_AUTH/.env.example) | [§6](#6-configuración-con-el-archivo-env) |
| Paso a paso para levantarla | — | [§4](#4-cómo-levantar-la-aplicación-paso-a-paso) |
| Pruebas y resultados | — | [§7](#7-pruebas-y-resultados) |
| Apuntes en PDF | [`APUNTES_DOCKER_LUDOTECA.pdf`](./APUNTES_DOCKER_LUDOTECA.pdf) | — |

---

## Índice

1. [Objetivo](#1-objetivo)
2. [Conceptos básicos](#2-conceptos-básicos)
3. [Archivos creados](#3-archivos-creados)
4. [Cómo levantar la aplicación (paso a paso)](#4-cómo-levantar-la-aplicación-paso-a-paso)
5. [Comandos del día a día](#5-comandos-del-día-a-día)
6. [Configuración con el archivo .env](#6-configuración-con-el-archivo-env)
7. [Pruebas y resultados](#7-pruebas-y-resultados)
8. [Solución de problemas](#8-solución-de-problemas)
9. [Conclusiones](#9-conclusiones)

---

## 1. Objetivo

Hasta ahora, para ejecutar la app en local había que instalar Python, crear el
entorno, instalar `requirements.txt` y lanzar Uvicorn a mano (ver el
[README de la app](./APPWEB_AUTH/README.md)). Con Docker:

- **Un solo comando** (`docker compose up --build -d`) la construye y la arranca.
- **Funciona igual en cualquier equipo** con Docker: misma versión de Python y
  de librerías, sin depender de lo que haya instalado.
- **Los datos se conservan** aunque se borre o se reconstruya el contenedor.
- **No se modifica el código de la aplicación**: solo se han añadido archivos.

---

## 2. Conceptos básicos

| Concepto | Qué es | En este proyecto |
|----------|--------|------------------|
| **Imagen** | Plantilla de solo lectura con el sistema, las librerías y el código | `ludoteca:local` (274 MB) |
| **Contenedor** | Una imagen en ejecución; se puede parar, borrar y recrear | `ludoteca` |
| **Dockerfile** | La "receta" para construir la imagen | `APPWEB_AUTH/Dockerfile` |
| **Volumen** | Almacenamiento fuera del contenedor: sobrevive a borrarlo | `ludoteca_datos` (la BD SQLite) |
| **Puerto publicado** | Une un puerto del equipo con uno del contenedor | `8000:8000` → <http://localhost:8000> |
| **Docker Compose** | Describe en YAML cómo arrancar todo y lo levanta con un comando | `APPWEB_AUTH/docker-compose.yml` |
| **Docker Desktop** | Programa de Windows que ejecuta el motor de Docker (sobre WSL 2) | Tiene que estar abierto |

> **Idea clave:** el **Dockerfile** dice *cómo se construye* la imagen; el
> **docker-compose.yml** dice *cómo se ejecuta* (puertos, datos,
> configuración).

```
  APPWEB_AUTH/                                  Docker
  ├── Dockerfile ──── docker compose build ──►  imagen ludoteca:local
  ├── docker-compose.yml ── docker compose up ─► contenedor "ludoteca"
  │                                               ├─ Uvicorn :8000 ◄── http://localhost:8000
  │                                               └─ /app/data ◄────── volumen ludoteca_datos
  └── .env (opcional) ─────── variables ───────►    (coleccion_videojuegos.db)
```

---

## 3. Archivos creados

Todos dentro de [`APPWEB_AUTH`](./APPWEB_AUTH). Además se ha añadido `.env` al
`.gitignore`, para que los secretos de configuración nunca se suban a Git.

### 3.1 Dockerfile

```dockerfile
# Imagen de la Ludoteca (API FastAPI + panel web) para ejecutarla en local.
#
#   docker compose up --build        (recomendado, ver docker-compose.yml)
#   docker build -t ludoteca:local . (solo la imagen)

# Imagen base oficial de Python, versión "slim" (Debian mínimo, ~50 MB).
FROM python:3.12-slim

# No generar .pyc y que los print/logs salgan al momento en `docker logs`.
ENV PYTHONDONTWRITEBYTECODE=1 \
    PYTHONUNBUFFERED=1 \
    PIP_NO_CACHE_DIR=1 \
    PIP_DISABLE_PIP_VERSION_CHECK=1

WORKDIR /app

# 1) Dependencias primero: esta capa se reutiliza (caché) mientras
#    requirements.txt no cambie, aunque cambie el código.
COPY requirements.txt .
RUN pip install -r requirements.txt

# 2) Usuario sin privilegios: si alguien explotara la app, no sería root.
#    /app/data es donde vivirá la base de datos (volumen).
RUN useradd --create-home --uid 1000 ludoteca \
    && mkdir -p /app/data \
    && chown ludoteca:ludoteca /app/data

# 3) Código de la aplicación (lo que no hace falta lo excluye .dockerignore).
COPY app/ ./app/
COPY frontend/ ./frontend/
COPY coleccion_videojuegos.db ./coleccion_videojuegos.db
COPY docker/arranque.py ./docker/arranque.py

USER ludoteca

# Puerto en el que escucha Uvicorn dentro del contenedor.
EXPOSE 8000

# Docker comprueba cada 30 s que la API responde (estado "healthy").
HEALTHCHECK --interval=30s --timeout=5s --start-period=20s --retries=3 \
    CMD python -c "import urllib.request,sys; sys.exit(0 if urllib.request.urlopen('http://127.0.0.1:8000/api/salud', timeout=4).status == 200 else 1)"

CMD ["python", "/app/docker/arranque.py"]
```

Decisiones de diseño:

| Línea / bloque | Por qué |
|----------------|---------|
| `FROM python:3.12-slim` | Imagen oficial de Python, versión mínima (Debian *slim*): menos tamaño y menos superficie de ataque. |
| `COPY requirements.txt` + `pip install` **antes** que el código | Docker cachea cada capa: si solo cambia el código, no reinstala las librerías y reconstruir tarda segundos. |
| `useradd … ludoteca` + `USER ludoteca` | La app **no corre como root**. Si alguien la explotara, tendría permisos mínimos dentro del contenedor. |
| `mkdir /app/data` + `chown` | Carpeta de la BD, propiedad del usuario sin privilegios; ahí se monta el volumen. |
| `ENV PYTHONDONTWRITEBYTECODE / PYTHONUNBUFFERED` | Sin `.pyc` basura y con los logs saliendo al momento en `docker logs`. |
| `HEALTHCHECK` | Cada 30 s Docker llama a `/api/salud`: el contenedor aparece como `healthy` o `unhealthy`. |
| `CMD ["python", "/app/docker/arranque.py"]` | Arranca con el script que prepara la BD (§3.3). |

### 3.2 docker-compose.yml

```yaml
# Ludoteca en local con Docker Compose.
#
#   docker compose up --build -d     construir y arrancar en segundo plano
#   docker compose logs -f           ver los logs
#   docker compose down              parar (los datos se conservan en el volumen)
#   docker compose down -v           parar y BORRAR los datos (vuelve a la BD de demo)
#
# Panel:   http://localhost:8000/panel
# Swagger: http://localhost:8000/docs

name: ludoteca

services:
  ludoteca:
    build:
      context: .
      dockerfile: Dockerfile
    image: ludoteca:local
    container_name: ludoteca
    ports:
      # equipo:contenedor -> http://localhost:8000
      - "${LUDOTECA_PUERTO:-8000}:8000"
    # Variables de entorno (clave JWT, Google/GitHub...). El archivo .env es
    # opcional: si no existe se usan los valores por defecto de la app.
    env_file:
      - path: .env
        required: false
    environment:
      # En local no hay proxy delante: se usa la IP de la conexión.
      LUDOTECA_PROXIES_CONFIABLES: "0"
    volumes:
      # La BD SQLite vive en un volumen: sobrevive a parar y reconstruir.
      - ludoteca_datos:/app/data
    restart: unless-stopped

volumes:
  ludoteca_datos:
```

| Clave | Qué hace |
|-------|----------|
| `build` + `image` | Construye la imagen con el Dockerfile de la carpeta y la etiqueta como `ludoteca:local`. |
| `ports` | Publica el 8000 del contenedor en el 8000 del equipo (cambiable con `LUDOTECA_PUERTO`). |
| `env_file` (`required: false`) | Lee el `.env` si existe; si no, la app usa sus valores por defecto. |
| `environment` | `LUDOTECA_PROXIES_CONFIABLES=0`: en local no hay proxy delante (ver la protección anti-DDoS del [ejercicio 3](./DEVOPS_Y_PRUEBAS.md#7-protección-y-pruebas-anti-ddos)). |
| `volumes` | Monta el volumen `ludoteca_datos` en `/app/data`, donde vive la BD. |
| `restart: unless-stopped` | Si el contenedor se cae o se reinicia el equipo, Docker lo vuelve a levantar (salvo que lo hayas parado tú). |

### 3.3 docker/arranque.py

La app abre la BD con una **ruta relativa** (`sqlite:///./coleccion_videojuegos.db`),
así que el script se sitúa en `/app/data` (el volumen) antes de lanzar Uvicorn:

1. **Primera vez** (volumen vacío): copia la BD de demostración del repositorio
   (la misma que se despliega en Render: cuentas de ejemplo y 10 juegos). Con
   `LUDOTECA_BD_VACIA=1` no la copia y la app crea una nueva con el *seed*.
2. **Siguientes veces**: usa la BD que ya hay en el volumen, con todos los cambios.
3. Lanza `uvicorn app.main:app --app-dir /app --host 0.0.0.0 --port 8000`
   con `os.execv`, para que Uvicorn sea el proceso principal del contenedor y
   reciba bien las señales de parada.

> ¿Por qué en Python y no en un `entrypoint.sh`? En Windows, Git puede convertir
> los saltos de línea a CRLF, y un script de shell con CRLF falla dentro de un
> contenedor Linux (`/bin/sh^M: not found`). Python no tiene ese problema.

### 3.4 .dockerignore

Excluye de la imagen lo que no hace falta para ejecutar la app: `.git`,
cachés de Python, **las pruebas** (`tests/`, `pytest.ini`,
`requirements-test.txt`), la documentación (`*.md`), la colección de Postman y,
sobre todo, **el `.env`**: los secretos se pasan al arrancar, nunca se meten en
la imagen. Resultado: imagen más pequeña, construcción más rápida y sin datos
sensibles dentro.

---

## 4. Cómo levantar la aplicación (paso a paso)

### Requisitos

- **Docker Desktop** para Windows (trae Docker y Docker Compose), con WSL 2.
  En este equipo: Docker 28.5.1 y Docker Compose v2.40.
- **No hace falta Python**: va dentro de la imagen.

### Paso 1 – Abrir Docker Desktop

Ábrelo desde el menú Inicio y espera a que ponga **Engine running**. Comprueba
que responde:

```powershell
docker info
```

### Paso 2 – Ir a la carpeta de la aplicación

```powershell
cd C:\Users\maicr\Documents\Git\pps-ciberseguridad-trabajos-pps-26-27-luismi0202\APPWEB_AUTH
```

### Paso 3 – (Opcional) Crear el `.env`

Sin él funciona con los valores por defecto. Sirve para poner una clave JWT
propia o activar el login con Google/GitHub (§6).

```powershell
Copy-Item .env.example .env
```

### Paso 4 – Construir la imagen y arrancar

```powershell
docker compose up --build -d
```

`--build` construye la imagen (la primera vez descarga Python, ~1 minuto) y
`-d` la deja en segundo plano. Al final debe salir:

```
 ludoteca:local  Built
 Network ludoteca_default  Created
 Volume ludoteca_ludoteca_datos  Created
 Container ludoteca  Started
```

### Paso 5 – Comprobar que está en marcha

```powershell
docker compose ps
```

```
NAME       IMAGE            STATUS                    PORTS
ludoteca   ludoteca:local   Up 30 seconds (healthy)   0.0.0.0:8000->8000/tcp
```

La clave es **`(healthy)`**: los primeros segundos pone `(health: starting)`,
es normal. Los logs:

```powershell
docker compose logs -f
```

```
[ludoteca] Primera ejecución: copiada la BD de demostración a /app/data/coleccion_videojuegos.db
INFO:     Application startup complete.
INFO:     Uvicorn running on http://0.0.0.0:8000 (Press CTRL+C to quit)
```

### Paso 6 – Abrir la aplicación

| Dirección | Qué hay |
|-----------|---------|
| <http://localhost:8000/panel> | Panel web "Ludoteca" |
| <http://localhost:8000/docs> | Swagger (documentación interactiva) |
| <http://localhost:8000/redoc> | ReDoc |
| <http://localhost:8000/api/salud> | Debe responder `{"estado":"ok"}` |

| Cuenta de ejemplo | Contraseña | Rol |
|-------------------|------------|-----|
| `admin@ludoteca.local` | `admin123` | admin |
| `tester@ludoteca.local` | `secreto123` | usuario |

### Para pararla

```powershell
docker compose down
```

Borra el contenedor pero **conserva los datos** en el volumen. La próxima vez,
`docker compose up -d` (sin `--build` si no ha cambiado el código).

---

## 5. Comandos del día a día

Desde la carpeta `APPWEB_AUTH`:

| Quiero… | Comando |
|---------|---------|
| Arrancar la 1.ª vez o tras cambiar código | `docker compose up --build -d` |
| Arrancar sin cambios | `docker compose up -d` |
| Ver si está en marcha | `docker compose ps` |
| Ver los logs en directo | `docker compose logs -f` |
| Parar sin borrar nada / reanudar | `docker compose stop` / `docker compose start` |
| Parar y borrar el contenedor (datos intactos) | `docker compose down` |
| Parar y **borrar también los datos** | `docker compose down -v` |
| Entrar dentro del contenedor | `docker compose exec ludoteca bash` |
| Ver CPU y RAM | `docker stats ludoteca` |
| Copia de seguridad de la BD | `docker compose cp ludoteca:/app/data/coleccion_videojuegos.db .\copia.db` |

> **"He cambiado el código y no veo el cambio":** el código va *copiado dentro
> de la imagen*, hay que reconstruirla con `docker compose up --build -d`. Los
> datos no se pierden.

---

## 6. Configuración con el archivo .env

`.env` es una copia de [`.env.example`](./APPWEB_AUTH/.env.example). **No se sube
a Git** (`.gitignore`) **ni entra en la imagen** (`.dockerignore`).

| Variable | Para qué | Por defecto |
|----------|----------|-------------|
| `LUDOTECA_SECRET_KEY` | Clave de firma de los JWT (pon una propia, larga y aleatoria) | Clave de desarrollo |
| `LUDOTECA_PUERTO` | Puerto del equipo donde se publica la app | `8000` |
| `LUDOTECA_BD_VACIA` | `1` = empezar con una BD nueva en vez de la de demostración (solo la 1.ª vez) | `0` |
| `LUDOTECA_ANTI_DDOS` | Protección anti-DDoS (`0` la desactiva) | `1` |
| `LUDOTECA_LIMITE_GENERAL` / `LUDOTECA_LIMITE_AUTH` | Peticiones / intentos de login por minuto e IP | `300` / `20` |
| `LUDOTECA_PUBLIC_URL` | URL pública, para el login con Google/GitHub | `http://localhost:8000` |
| `GOOGLE_CLIENT_ID` / `GOOGLE_CLIENT_SECRET` | Login con Google (vacías: no sale el botón) | vacías |
| `GITHUB_CLIENT_ID` / `GITHUB_CLIENT_SECRET` | Login con GitHub | vacías |

Generar una clave aleatoria:

```powershell
python -c "import secrets; print(secrets.token_urlsafe(48))"
```

Tras editar el `.env`: `docker compose up -d` (Compose detecta el cambio y
recrea el contenedor).

---

## 7. Pruebas y resultados

Todo probado en este equipo (Windows 11, Docker Desktop 4.50 / Docker 28.5.1)
el 26/11/2026:

| Prueba | Resultado |
|--------|-----------|
| `docker compose up --build -d` desde cero | ✅ Imagen construida en **66 s** (274 MB) |
| Estado del contenedor | ✅ `running`, **`healthy`** |
| Usuario del proceso | ✅ `ludoteca` (no root) |
| `GET /api/salud` | ✅ 200 `{"estado":"ok"}` |
| `GET /panel/login.html` | ✅ 200 (7 088 bytes) |
| `GET /docs` (Swagger) | ✅ 200 |
| `GET /api/auth/oauth/proveedores` | ✅ 200 (login social cargado) |
| `POST /api/auth/login` con el admin | ✅ token JWT, rol `admin` |
| `GET /api/videojuegos` con el token | ✅ 10 juegos (Celeste, Elden Ring, God of War…) |
| Primera ejecución | ✅ Log: *"Primera ejecución: copiada la BD de demostración"* |
| **Persistencia:** registrar usuario → `down` → `up` → login | ✅ El usuario sigue ahí; log: *"Usando la base de datos existente"* |
| Panel en el navegador (Selenium headless) | ✅ Login y catálogo con los 10 juegos (capturas en el PDF) |

La prueba de persistencia, paso a paso:

```
registrado: docker_1386328310@prueba.test (id 4)
docker compose down        -> contenedor borrado
docker compose up -d
login de docker_1386328310@prueba.test -> OK, id 4
[ludoteca] Usando la base de datos existente: /app/data/coleccion_videojuegos.db
```

---

## 8. Solución de problemas

### Docker Desktop no arranca (pasó en este equipo)

Docker Desktop estaba instalado pero se cerraba nada más abrirse, con una
ventana de error. En su log
(`%LOCALAPPDATA%\Docker\log\host\com.docker.backend.exe.log`):

```
starting services: initializing Inference manager:
  listening on unix://...\Docker\run\dockerInference:
  remove ...\dockerInference: The file cannot be accessed by the system.
```

**Causa:** Docker deja archivos *socket* de ejecuciones anteriores
(`Docker\run\dockerInference`, `docker-secrets-engine\engine.sock`) que en esta
versión de Windows no se pueden borrar. Al arrancar intenta borrarlos, falla y
se cierra; y cada intento fallido deja otro, así que se repite.

**Solución** (con Docker Desktop **cerrado**): como no se pueden borrar, se
renombran las carpetas que los contienen y Docker crea otras limpias:

```powershell
$f = Get-Date -Format yyyyMMdd_HHmmss
Rename-Item "$env:LOCALAPPDATA\Docker\run" "run_roto_$f"
Rename-Item "$env:LOCALAPPDATA\docker-secrets-engine" "docker-secrets-engine_roto_$f"
New-Item -ItemType Directory "$env:LOCALAPPDATA\Docker\run" | Out-Null
New-Item -ItemType Directory "$env:LOCALAPPDATA\docker-secrets-engine" | Out-Null
Start-Process "C:\Program Files\Docker\Docker\Docker Desktop.exe"
```

Tras eso, el motor arrancó en 4 segundos. *Reset to factory defaults* (el botón
de la ventana de error) **no lo arregla** y borra imágenes y volúmenes.

### Otros problemas

| Problema | Solución |
|----------|----------|
| `error during connect … dockerDesktopLinuxEngine` | Docker Desktop no está abierto: abrirlo y esperar a *Engine running*. |
| `port is already allocated` (puerto 8000) | Otro programa usa el 8000 (p. ej. un `uvicorn` lanzado a mano): cerrarlo, o `LUDOTECA_PUERTO=8080` en el `.env`. |
| No se ven los cambios de código | `docker compose up --build -d` |
| Respuestas 429 "Demasiadas peticiones" | La protección anti-DDoS: en local todo llega con la misma IP. Esperar un minuto o `LUDOTECA_ANTI_DDOS=0` en el `.env` para pruebas de carga. |
| El contenedor sale `unhealthy` | `docker compose logs` para ver el error de arranque. |
| Empezar de cero | `docker compose down -v` y `docker compose up --build -d` |

---

## 9. Conclusiones

- La aplicación se levanta en local con **un comando** y sin instalar Python;
  funciona igual en cualquier equipo con Docker.
- La imagen sigue buenas prácticas: base *slim*, capas ordenadas para
  aprovechar la caché, **usuario sin privilegios**, *healthcheck* y
  `.dockerignore` que deja fuera pruebas y secretos.
- Los **datos persisten** en un volumen y la BD del repositorio no se toca nunca.
- La configuración (clave JWT, Google/GitHub, límites anti-DDoS) se hace con un
  `.env` que no se sube a Git ni entra en la imagen.
- **Posibles mejoras:** publicar la imagen en un registro (Docker Hub o GitHub
  Container Registry) desde el workflow de GitHub Actions del
  [ejercicio 3](./DEVOPS_Y_PRUEBAS.md#8-integración-continua-github-actions); y
  usar la misma imagen para desplegar en Render (que admite servicios con
  Dockerfile), de forma que local y producción ejecuten exactamente lo mismo.
