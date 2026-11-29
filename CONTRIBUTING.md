# Cómo trabajar en R-MOVE (equipo 202_E)

Guía para clonar el repo, tener los datos y trabajar en los notebooks y el Observatorio (dashboard) sin pisarnos.

## 1. Primera vez (una sola vez por persona)

```bash
git clone https://github.com/martinafrisach/R-MOVE.git
cd R-MOVE

python -m venv .venv
# Windows:
.venv\Scripts\activate
# Mac/Linux:
source .venv/bin/activate

pip install -r requirements.txt
```

Hace falta Python 3.12 o superior. Abrid los notebooks con `jupyter lab` desde el entorno activado o, en VS Code, con el intérprete de `.venv`. Para ejecutarlos todos de una vez: `python scripts/actualizar_dashboard.py --desde 01`.

## 2. Datos (no están en Git)

Los datos pesan unos 17 GB y los de movilidad son de Telefónica y confidenciales, así que **no se suben a GitHub**. En el repo solo están los resultados ligeros que lee el Observatorio.

1. Descargad los datos de la [carpeta compartida de Google Drive](https://drive.google.com/drive/folders/11yZ-7nVN6X3M1jrC575gSMeeTqP1MWx-?usp=sharing) y ponedlos en la carpeta `data/` del repo con las mismas rutas. La lista completa de ficheros y dónde va cada uno está en [`data/README.md`](data/README.md).
2. Comprobad qué podéis ejecutar:

   ```bash
   python scripts/datos.py comprobar
   ```

Los CSV originales de Telefónica (`data/raw/telefonica`, 16 GB) solo hacen falta para el notebook 01, y para el 04 si no están sus parquet. Los demás usan `movilidad_municipios.parquet`, que genera el 01.

## 3. Qué hay en el repo

| Carpeta | Contenido |
|---|---|
| `notebooks/` | Análisis: 01 calidad y preparación de los datos, 02 exploración y referencia de la mediana, **03** análisis por municipios (clustering; la regresión como comprobación), 04 análisis por barrios, 05 vulnerabilidad (motorización y renta) |
| `src/analysis/` | Funciones de apoyo del notebook 02 (catálogo de incidencias y mediana), con test |
| `src/dashboard-v2/` | **Observatorio**, el dashboard del proyecto (Relato, Planificador y Laboratorio). Se publica en GitHub Pages |
| `data/processed/rmove/` | Exportaciones de los notebooks. En Git solo van los JSON y parquet que usa el Observatorio |

## 4. Ver el Observatorio en local

Desde la **raíz** del repo:

```bash
python -m http.server 8000
```

- Observatorio: <http://localhost:8000/src/dashboard-v2/>

Funciona nada más clonar, sin el paquete de datos, porque sus JSON están en Git. El mapa necesita Internet (Leaflet).

Para regenerar el Observatorio después de cambiar resultados (notebook 03, celda B.8):

```bash
python src/dashboard-v2/build_observatorio.py
python src/dashboard-v2/build_pages.py --check   # lo mismo que comprueba GitHub
```

## 5. Flujo de trabajo con Git

`main` es la versión buena: cada push a `main` despliega el Observatorio en GitHub Pages. **No trabajéis directamente en `main`.**

```bash
git checkout main
git pull                               # siempre antes de empezar
git checkout -b nombre/tarea           # ej.: laia/barrios-graficos, pau/observatorio-simulador

# ...trabajar...
git add <ficheros>
git commit -m "Barrios: gráfico de los días de huelga"
git push -u origin nombre/tarea
```

Después, en GitHub, abrid un **Pull Request** hacia `main`. GitHub ejecuta automáticamente las comprobaciones del Observatorio. Si salen en verde y otra persona lo revisa, se hace *merge*.

Si mientras tanto alguien ha cambiado `main`:

```bash
git checkout main && git pull
git checkout nombre/tarea && git merge main
```

### Notebooks: evitar conflictos

Git no sabe mezclar dos versiones de un mismo `.ipynb`. Si dos personas lo editan a la vez, una de las dos pierde su trabajo.

- **Un notebook, una persona.** Avisad en el grupo antes de tocar un notebook que no es "vuestro".
- Para probar cosas, usad una copia vuestra (`notebooks/04_impacto_barrios_laia.ipynb`) y pasad lo que funcione al original al final.
- Antes de hacer commit: *Kernel → Restart & Run All* (o *Clear All Outputs* si es muy pesado), para que el notebook guardado sea reproducible.
- Las copias de seguridad van en `notebooks/_backup/`, que no se sube.

### Si cambias resultados que lee el Observatorio

1. Ejecutad `python scripts/actualizar_dashboard.py`: ejecuta los notebooks 03, 04 y 05, regenera `observatorio.json` y lo valida (lo mismo que comprueba GitHub).
2. Subid en el mismo commit los notebooks y los JSON que han cambiado (`resultados/` y `observatorio/`).

Si falta algún fichero o algún JSON no es válido, la comprobación de GitHub falla y no se despliega.

## 6. Nunca subir

- `data/raw/`, ni datos de Telefónica o de Rodalies (están en `.gitignore`; no uséis `git add -f`).
- `.env` ni claves de API.
- Ficheros de más de 50 MB.

Antes de cada commit, mirad qué vais a subir con `git status`.
