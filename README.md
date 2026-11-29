# R-MOVE

**¿Cuánto afectan las incidencias graves de Rodalies a la movilidad hacia Barcelona, y a quién?**

Proyecto del equipo **202_E**: <!-- COMPLETAR: nombres y apellidos del equipo -->

**🌐 Observatorio (dashboard): <https://martinafrisach.github.io/R-MOVE/>**

## Resultados principales

Periodo analizado: enero de 2023 – agosto de 2025, con datos de movilidad de Telefónica Smart Steps.

- **Solo deja de viajar quien no tiene alternativa.** En los 4 días de caos analizados, los 35 municipios que dependen de Rodalies hacen un **6,2 % menos de viajes a Barcelona** (unos 4.400 viajes menos al día). Donde hay metro o FGC, la movilidad no cambia, y en los municipios cercanos baja solo un poco.
- **Cuanto más lejos, más impacto:** +0,2 % a menos de 15 km y −7,3 % a más de 30 km de Barcelona.
- **Depende de dónde falla el tren.** En una avería cae la línea cortada (R1 Maresme, 13/05/2024). En la huelga general caen casi todos los corredores, y en las huelgas anunciadas sobre todo el Garraf (R2 Sud).
- **El efecto dura un día:** al día siguiente los viajes vuelven a la normalidad.
- **Motorización y renta:** entre los municipios dependientes, los que tienen menos coches por habitante son los que más reducen sus viajes (notebook 05).

Método: cada día de caos se compara con días limpios del mismo tipo (clustering K-means), descontando lo que hacen ese mismo día los municipios sin Rodalies (control). La significación se calcula con placebos, y como comprobación se usa una regresión de diferencias en diferencias. El detalle y las limitaciones están en el notebook 03 y en *Laboratorio → Método y límites* del Observatorio.

## Estructura del repositorio

| Carpeta | Contenido |
|---|---|
| `notebooks/` | El análisis, en orden (ver la tabla siguiente) |
| `src/analysis/` | Funciones de apoyo del notebook 02 (catálogo de incidencias y referencia de la mediana), con test |
| `src/dashboard-v2/` | **Observatorio**, el dashboard estático: Relato, Planificador y Laboratorio. Detalle en [`src/dashboard-v2/README.md`](src/dashboard-v2/README.md) |
| `scripts/` | `actualizar_dashboard.py` (ejecuta los notebooks y regenera el dashboard) y `datos.py` (comprueba o empaqueta los datos) |
| `data/processed/rmove/` | Solo los resultados ligeros que lee el Observatorio. El resto de datos no está en Git |

### Notebooks

| Notebook | Qué hace | Necesita |
|---|---|---|
| `01_calidad_y_preparacion_datos` | Calidad de los datos de Telefónica y preparación de la movilidad entre municipios | CSV brutos de Telefónica (16 GB) |
| `02_exploracion_y_referencia_mediana` | Catálogo de incidencias y primera aproximación (referencia de la mediana) | Paquete de datos |
| `03_impacto_municipios` | **Análisis principal**: impacto por municipio (clustering, placebos y regresión de comprobación). Exporta los resultados del dashboard | Paquete de datos |
| `04_impacto_barrios` | Impacto por barrio de destino en Barcelona | CSV brutos de Telefónica |
| `05_vulnerabilidad_motorizacion_renta` | Relación del impacto con la motorización (DGT) y la renta (INE) | Paquete de datos |

Los notebooks están guardados ya ejecutados, así que los resultados se pueden leer sin ejecutarlos.

## Datos y fuentes

Los datos ocupan unos 17 GB y algunos son de acceso restringido, así que **no están en el repositorio**. En Git solo hay los resultados agregados que usa el Observatorio.

| Fuente | Uso | Acceso |
|---|---|---|
| Telefónica Smart Steps | Viajes diarios entre municipios y barrios | Restringido (cedido para el proyecto) |
| Rodalies / Renfe | Incidencias graves 2023–2025 (solicitud de información pública) y estaciones | Restringido / abierto |
| GTFS (Rodalies, FGC, AMB, bus interurbano) | Alternativa en transporte público de cada municipio | Abierto |
| ICGC | Límites municipales | Abierto |
| DGT, INE (Padrón y ADRH) | Motorización y renta por municipio | Abierto |
| Open-Meteo | Lluvia, para descartar días | Abierto |

## Cómo reproducirlo

Recomendamos Python 3.12, la misma versión que usa el workflow de GitHub.

```bash
pip install -r requirements.txt
python -m http.server 8000          # Observatorio en http://localhost:8000/src/dashboard-v2/
```

El Observatorio funciona nada más clonar el repo, sin el paquete de datos. El mapa necesita Internet (Leaflet).

Para volver a ejecutar el análisis hace falta el paquete de datos (ver [CONTRIBUTING.md](CONTRIBUTING.md)). Después, un solo comando ejecuta los notebooks 03, 04 y 05, regenera el dashboard, lo valida y muestra qué cifras han cambiado:

```bash
python scripts/datos.py comprobar               # qué se puede ejecutar con los datos que tienes
python scripts/actualizar_dashboard.py          # todo
python scripts/actualizar_dashboard.py --desde 04
python scripts/actualizar_dashboard.py --solo-dashboard
```

El dashboard no tiene cifras escritas a mano. Todo sale de `resultados/dashboard_resultados.json` (notebook 03), `resultados/barrios_resultados.json` (notebook 04) y `observatorio/vulnerabilidad*.json` (notebook 05).

Tests y validación:

```bash
python -m unittest src.analysis.test_rmove_general
node --check src/dashboard-v2/observatorio.js
python src/dashboard-v2/build_pages.py --check
```

## Publicación (GitHub Pages)

El workflow `.github/workflows/deploy-dashboard.yml` valida el Observatorio en cada pull request y lo publica en cada push a `main`. Solo se publican los ficheros web del Observatorio (`index.html`, CSS, JS, favicon y red de Rodalies) y sus datos (`observatorio.json`, `municipios_mapa.geojson` y, si existen, `vulnerabilidad.json` y `catalunya_contorno.geojson`). No se publican notebooks, CSV, parquet ni datos originales, y en el despliegue no se ejecuta ningún notebook.

Cómo trabajar en equipo (ramas, notebooks y datos): [CONTRIBUTING.md](CONTRIBUTING.md).
