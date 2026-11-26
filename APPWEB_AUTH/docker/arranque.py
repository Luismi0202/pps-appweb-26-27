"""Arranque de la Ludoteca dentro del contenedor Docker.

1. La base de datos vive en /app/data (un volumen de Docker), para que los
   datos no se pierdan al parar, borrar o reconstruir el contenedor.
2. La primera vez (volumen vacío) copia ahí la BD de demostración que viene en
   la imagen (la misma que se despliega en Render: cuenta admin, tester y los
   juegos de ejemplo). Con LUDOTECA_BD_VACIA=1 no la copia y la app crea una
   nueva desde cero con el seed.
3. Lanza Uvicorn con el directorio de trabajo en /app/data, porque la app abre
   la BD con una ruta relativa (sqlite:///./coleccion_videojuegos.db).

Está en Python (y no en un .sh) para que no le afecten los saltos de línea
CRLF que Git puede poner en Windows.
"""
import os
import shutil
import sys
from pathlib import Path

APP = Path("/app")
DATOS = APP / "data"
BD = DATOS / "coleccion_videojuegos.db"
BD_DEMO = APP / "coleccion_videojuegos.db"

DATOS.mkdir(parents=True, exist_ok=True)

if BD.exists():
    print(f"[ludoteca] Usando la base de datos existente: {BD}", flush=True)
elif os.getenv("LUDOTECA_BD_VACIA", "0") == "1":
    print("[ludoteca] Volumen vacío: la app creará una BD nueva con los datos de ejemplo", flush=True)
else:
    shutil.copy2(BD_DEMO, BD)
    print(f"[ludoteca] Primera ejecución: copiada la BD de demostración a {BD}", flush=True)

os.chdir(DATOS)
comando = [
    sys.executable, "-m", "uvicorn", "app.main:app",
    "--app-dir", str(APP),
    "--host", "0.0.0.0",
    "--port", os.getenv("PORT", "8000"),
    "--workers", os.getenv("LUDOTECA_WORKERS", "1"),
]
print("[ludoteca] " + " ".join(comando[2:]), flush=True)
os.execv(sys.executable, comando)  # Uvicorn pasa a ser el proceso principal
