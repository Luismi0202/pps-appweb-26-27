# Imagen de la Ludoteca (API FastAPI + panel web) para ejecutarla en local.
#
#   docker compose up --build        (recomendado, ver docker-compose.yml)
#   docker build -t ludoteca:local . (solo la imagen)

# Imagen base oficial de Python, versión "slim" (Debian mínimo, ~50 MB).
FROM python:3.13-slim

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
