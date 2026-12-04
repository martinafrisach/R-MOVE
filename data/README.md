# Datos de R-MOVE

> **Los datos de movilidad son propiedad de Telefónica Tech** (Mobile Data Challenge 2026) y **no se distribuyen en este repositorio** por confidencialidad. Tampoco se suben sus derivados en parquet.
>
> Todos los datos que usa el proyecto y que no están en Git se comparten en una **[carpeta de Google Drive de acceso restringido](https://drive.google.com/drive/folders/11yZ-7nVN6X3M1jrC575gSMeeTqP1MWx-?usp=sharing)**. Abre el enlace y pulsa **«Solicitar acceso»**: el equipo aprueba cada solicitud. Contacto: ver el [README principal](../README.md#equipo-y-contacto).

En Git solo están los resultados agregados que lee el Observatorio (`processed/rmove/resultados/`, `processed/rmove/observatorio/`) y la conectividad en transporte público (`processed/rmove/conectividad_municipios.parquet`, calculada a partir de GTFS).

## 1. Cómo colocar los datos

La carpeta de Google Drive tiene **la misma estructura que `data/`**. Descarga los ficheros y ponlos en la carpeta `data/` de la raíz del repo con las mismas rutas. Los notebooks y los scripts los buscan ahí, así que no hay que cambiar código.

> Si descargas una carpeta entera de Drive, Drive la entrega en uno o varios `.zip`. Descomprímelos todos y mueve su contenido a `data/` respetando las subcarpetas.

Lista completa (rutas relativas a `data/`):

```
data/
├── raw/
│   ├── rodalies/
│   │   ├── Incidencias graves Rodalies 2023–2025.xlsx
│   │   ├── incidencias_rodalies_2023_2025.csv
│   │   ├── RMOVE_Incidencias_Barcelona_Jul2024_Ago2025_v07.xlsx
│   │   └── bcn_station_neighborhoods.json
│   ├── amb/Demanda_Gestio_indirecta.xlsx        (validaciones del bus del AMB: solo para el notebook 06)
│   ├── gtfs/amb_4b14ac0d.zip                    (paradas del bus del AMB: notebook 06)
│   ├── socioeco/
│   │   ├── dgt_municipal_2023.xlsx · dgt_municipal_2024.xlsx · dgt_municipal_2025.xlsx
│   │   └── padron_08.csv · adrh_demo_08.csv · adrh_renta_08.csv
│   ├── limites/municipis_icgc.geojson           (solo para regenerar el mapa base)
│   └── telefonica/AAAA-MM/                      (opcional, 16 GB: solo para el notebook 01)
│       ├── movilidad_municipios_AAAA-MM_origen.csv
│       ├── movilidad_mun_barrios_AAAA-MM_origen.csv
│       └── movilidad_barrios_AAAA-MM_origen.csv
└── processed/
    ├── telefonica/movilidad_municipios.parquet
    └── rmove/
        ├── amb_validaciones_linea_dia.csv · amb_oferta_mensual.csv   (notebook 06)
        ├── estaciones_rodalies_municipio.csv
        ├── meteo_2023-01-01_2025-08-31.parquet
        ├── movilidad_municipio_a_barrio.parquet
        ├── movilidad_barrio_a_municipio.parquet
        └── municipios_calendario.parquet · municipios_info.parquet · municipios_tipos_dia.parquet
            municipios_dias_caos.parquet · municipios_control.parquet · municipios_panel_viajes.parquet
            municipios_averias_linea.parquet · municipios_volumen_control.parquet
```

Los ficheros de `processed/` los generan los propios notebooks (01, 03, 04 y 06). Están en el Drive para no tener que ejecutar el 01 con los 16 GB de CSV originales. Los demás ficheros de `processed/rmove/` (`conectividad_municipios.parquet`, `resultados/`, `observatorio/`) ya están en el repo.

Después, comprueba que no falta nada. El script dice, notebook a notebook, qué fichero falta y en qué ruta:

```bash
python scripts/datos.py comprobar
```

### Qué necesita cada notebook

| Notebook | Datos de Telefónica que necesita | Otros datos |
|---|---|---|
| 01 Calidad y preparación | CSV originales (`raw/telefonica/`, ≈ 16 GB) | — |
| 02 Exploración y mediana | `processed/telefonica/movilidad_municipios.parquet` | Excel de incidencias de Rodalies |
| 03 Impacto por municipios | `processed/telefonica/movilidad_municipios.parquet` | Incidencias y estaciones de Rodalies, `conectividad_municipios.parquet` (en Git); la meteorología se descarga de Open-Meteo la primera vez |
| 04 Impacto por barrios | CSV `movilidad_mun_barrios_*` o, si ya existen, sus parquet en `processed/rmove/` | Parquet del 03, `bcn_station_neighborhoods.json` |
| 05 Motorización y renta | Parquet del 03 | DGT e INE (`raw/socioeco/`) |
| 06 Cambio de medio (bus) | Parquet del 03 | Validaciones del AMB (`raw/amb/` o su caché `amb_validaciones_linea_dia.csv`), `amb_oferta_mensual.csv`, GTFS del AMB, registro oficial de incidencias. Es opcional: sin estos datos, `actualizar_dashboard.py` lo salta y el dashboard funciona sin el cambio de medio |

Con `processed/telefonica/movilidad_municipios.parquet` y los parquet de `processed/rmove/` se puede ejecutar todo menos el 01, sin necesidad de los CSV originales.

## 2. Datos de Telefónica (confidenciales)

**Origen:** Telefónica Tech, Smart Steps, cedidos para el Mobile Data Challenge 2026. **Periodo:** 01/01/2023 – 31/08/2025, con datos diarios. Faltan tres días en los tres conjuntos: 11/02/2024, 13/04/2025 y 20/05/2025.

Por privacidad, los flujos de menos de 15 viajes se publican como 0, así que `viajes` vale 0 o ≥ 15.

### 2.1 CSV originales: `raw/telefonica/AAAA-MM/`

Cada mes tiene tres ficheros, uno por conjunto:

| Fichero | Granularidad territorial | Se usa en |
|---|---|---|
| `movilidad_municipios_AAAA-MM_origen.csv` | Municipio → municipio | 01 (genera el parquet que usan 02, 03 y 05) |
| `movilidad_mun_barrios_AAAA-MM_origen.csv` | Municipio ↔ barrio de Barcelona | 01 (calidad) y 04 |
| `movilidad_barrios_AAAA-MM_origen.csv` | Barrio → barrio dentro de Barcelona | 01 (solo calidad) |

Columnas:

| Columna | Tipo | Descripción |
|---|---|---|
| `day` | fecha `AAAA-MM-DD` | Día del viaje |
| `day_of_week` | texto | Día de la semana en castellano (`Lunes` … `Domingo`) |
| `month` | texto `MM` | Mes |
| `origen` | texto | Segmento de población: `Residente`, `Regional`, `Nacional`, `Internacional`. El análisis usa `Residente` y `Regional` |
| `municipio_origen`, `municipio_destino` | texto, 5 caracteres | Código INE del municipio (por ejemplo `08019` = Barcelona). Hay que leerlo como texto para no perder el 0 inicial |
| `municipio_origen_name`, `municipio_destino_name` | texto | Nombre del municipio |
| `barrio_origen`, `barrio_destino` | texto | Código del barrio de Barcelona (9 caracteres). En `mun_barrios`, el extremo que no es Barcelona vale `-`. *No existe en `movilidad_municipios`* |
| `barrio_origen_name`, `barrio_destino_name` | texto | Nombre del barrio. *No existe en `movilidad_municipios`* |
| `viajes` | entero | Número de viajes de ese día, segmento y relación |

### 2.2 Derivados en parquet (no van a Git)

| Fichero | Lo genera | Granularidad | Columnas |
|---|---|---|---|
| `processed/telefonica/movilidad_municipios.parquet` | 01 | Día × segmento × municipio origen × municipio destino | Las mismas que el CSV de municipios, con `day` como fecha y `month` como entero |
| `processed/rmove/movilidad_municipio_a_barrio.parquet` | 04 | Día × municipio → barrio de Barcelona (Residente + Regional) | `fecha` (date), `municipio_origen`, `barrio_destino`, `barrio`, `viajes` (float) |
| `processed/rmove/movilidad_barrio_a_municipio.parquet` | 04 | Día × barrio de Barcelona → municipio (vuelta) | Las mismas |
| `processed/rmove/municipios_panel_viajes.parquet` | 03 | Día (días limpios y días analizados) × municipio | Índice: fecha. Una columna por código INE con los viajes a Barcelona |
| `processed/rmove/municipios_volumen_control.parquet` | 03 | Día | `fecha`, `vol_ctrl` (viajes del grupo de control) |

## 3. Otros datos que usa el proyecto (no confidenciales)

Los de la lista del apartado 1 están en el Drive. `estaciones_renfe_actual.csv`, `renfe_cercanias_actual.zip` y `raw/gtfs/` no hacen falta para ejecutar el análisis: son el origen de `estaciones_rodalies_municipio.csv` y de `conectividad_municipios.parquet`, que ya están calculados.

| Ruta | Contenido | Origen |
|---|---|---|
| `raw/rodalies/Incidencias graves Rodalies 2023–2025.xlsx` | Ranking de las incidencias más graves, para elegir los días de caos (notebook 03) | Elaborado por el equipo a partir de noticias de prensa |
| `raw/rodalies/incidencias_rodalies_2023_2025.csv` | Registro oficial de incidencias, para excluir días de la referencia (notebook 03) | Generalitat de Catalunya, por solicitud de información pública |
| `raw/rodalies/RMOVE_Incidencias_Barcelona_Jul2024_Ago2025_v07.xlsx` | Catálogo de incidencias del notebook 02 | Elaborado por el equipo R-MOVE |
| `raw/rodalies/estaciones_renfe_actual.csv` | Listado de estaciones de Renfe | Renfe, datos abiertos: [estaciones-listado-completo](https://data.renfe.com/dataset/estaciones-listado-completo) (`estaciones.csv`) |
| `raw/rodalies/renfe_cercanias_actual.zip` | GTFS de Cercanías / Rodalies | Renfe, datos abiertos: [horarios-cercanias](https://data.renfe.com/dataset/horarios-cercanias) (`fomento_transit.zip`) |
| `raw/rodalies/bcn_station_neighborhoods.json` | Barrio de Barcelona de cada estación | Elaborado por el equipo consultando la [API del Geoportal de Barcelona](https://geoportal.barcelona.cat/geoBCN/doc/rest/API.aspx) (Ajuntament de Barcelona), 12/11/2026. El fichero guarda cada consulta |
| `raw/gtfs/*.zip` | GTFS de Rodalies, FGC, AMB y bus interurbano | Archivo de versiones de [Transitland](https://www.transit.land/). El nombre de cada fichero lleva el inicio del SHA-1 de su versión (ver la tabla siguiente) |
| `raw/limites/municipis_icgc.geojson` | Límites municipales | Institut Cartogràfic i Geològic de Catalunya |
| `raw/amb/Demanda_Gestio_indirecta.xlsx` | Validaciones diarias por línea del bus de gestión indirecta del AMB (no incluye TMB), 2023–2025 (notebook 06). Se guarda sumado por línea y día en `processed/rmove/amb_validaciones_linea_dia.csv` | Àrea Metropolitana de Barcelona |
| `processed/rmove/amb_oferta_mensual.csv` | Expediciones programadas por línea y mes del bus del AMB (notebook 06) | Calculado por el notebook 06 a partir de las versiones históricas del GTFS del AMB en [Transitland](https://www.transit.land/) (`raw/gtfs/amb_hist/`; la descarga necesita `TRANSITLAND_API_KEY` en `.env`) |
| `raw/socioeco/dgt_municipal_AAAA.xlsx` | Turismos y conductores por municipio, 2023–2025 | DGT |
| `raw/socioeco/padron_08.csv`, `adrh_demo_08.csv`, `adrh_renta_08.csv` | Población, hogares y renta por municipio | INE (Padrón y Atlas de Distribución de Renta de los Hogares) |
| `processed/rmove/meteo_2023-01-01_2025-08-31.parquet` | Lluvia y rachas de viento diarias por municipio | [Open-Meteo](https://open-meteo.com/) (archivo histórico). Si no está, el notebook 03 lo descarga |

Versiones GTFS usadas (día de referencia del horario: 18/03/2025):

| Fichero | Red | Feed de Transitland | Versión publicada | Servicio |
|---|---|---|---|---|
| `rodalies_192f32bf.zip` | Rodalies (Renfe Cercanías) | `f-cercanías~renfe` | 18/03/2025 | 17/03/2025 – 16/04/2025 |
| `fgc_9889855e.zip` | FGC | `f-fgc~cat` | 07/03/2025 | 01/01/2023 – 31/12/2025 |
| `amb_4b14ac0d.zip` | Autobuses del AMB | `f-sp3e-authosa~mohnsl~oliverassl~rosanbussl~solerisauret~sgmt~tc` | 16/03/2025 | 16/03/2025 – 21/03/2025 |
| `bus_interurbano_0fe0793a.zip` | Bus interurbano (Generalitat) | `f-autobús~interurbano~de~cataluña` | 16/03/2025 | 01/01/2025 – 30/04/2025 |

Los demás parquet de `processed/rmove/` (`municipios_calendario`, `municipios_info`, `municipios_tipos_dia`, `municipios_dias_caos`, `municipios_control`, `municipios_averias_linea`) los genera el notebook 03 y los leen el 04 y el 05.
