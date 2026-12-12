# Radar de Empleo

Prototipo web que busca vacantes cada día, las filtra según las condiciones del usuario (modalidad, nivel, sueldo, ubicación), calcula la afinidad con su CV y genera un CV y una carta adaptados a cada oferta. Laboratorio N.º 1 – IA para la Gestión, MBA UTalca.

## Problema empresarial
- **Usuarios:** profesionales en búsqueda activa de empleo (estudiantes y egresados MBA).
- **Necesidad:** revisar varios portales a diario, descartar ofertas que no cumplen condiciones y adaptar el CV a cada postulación toma horas.
- **Decisión que mejora:** a qué ofertas postular primero (priorización por afinidad y condiciones) y qué destacar del CV en cada una.

## Fuentes de información
| Fuente | Tipo | Formato | Actualización | Restricciones |
|---|---|---|---|---|
| Get on Board API `https://www.getonbrd.com/api/v0/search/jobs` | API pública sin clave | JSON (cargo, empresa, modalidad, nivel, sueldo USD, país, descripción) | Continua | Uso razonable; CORS abierto |
| Jobicy API `https://jobicy.com/api/v2/remote-jobs?geo=latam` | API pública sin clave | JSON (ofertas remotas) | Continua | Pide citar la fuente y enlazar a la oferta original |
| `https://www.getonbrd.com/empleos-chile` | Web scraping | HTML → JSON/CSV | Diaria (GitHub Actions) | robots.txt: `Allow: /`, `Content-Signal: search=yes` |
| mindicador.cl `https://mindicador.cl/api/dolar` | API pública | JSON | Diaria | Ninguna relevante |

## Web scraping
`scripts/scrape.ps1` descarga el listado de Get on Board Chile, extrae cargo, empresa, jornada, ubicación, categoría, beneficios, resumen y URL, y guarda `data/vacantes_scraping.json` y `data/vacantes_scraping.csv`. El workflow `.github/workflows/scraping-diario.yml` lo ejecuta todos los días a las 08:00 (Chile) y sube los datos nuevos.

Ejecutar a mano (Windows):
```powershell
powershell -ExecutionPolicy Bypass -File .\scripts\scrape.ps1
```

## Funcionalidades
1. **Perfil y condiciones** (se guardan solo en el navegador, nunca en el repositorio).
2. **Búsqueda automática** al abrir la página, en 2 APIs + datos del scraping; marca como **NUEVA** lo que no se había visto antes.
3. **Filtros duros** (modalidad, nivel, sueldo en CLP con dólar del día, ubicación) y **puntaje de afinidad** CV ↔ oferta, con habilidades que coinciden (✓) y brechas (✗).
4. **Adaptar CV**: versión automática por palabras clave o, opcionalmente, reescritura con Claude usando la API key propia del usuario (guardada solo en su navegador).
5. **Postular**: abre la oferta original y registra la postulación en un seguimiento (guardada → postulada → entrevista → descartada), exportable a CSV.

### ¿Por qué no postula automáticamente?
No existe una API pública que permita a un candidato postular en estos portales, y LinkedIn/Indeed prohíben bots en sus términos de uso. La página automatiza todo hasta el último clic y el envío final lo hace la persona en el sitio original.

## Publicar en GitHub Pages
1. Crear un repositorio público en GitHub y subir estos archivos.
2. Settings → Pages → Source: *Deploy from a branch* → `main` / `(root)`.
3. Settings → Actions → General → Workflow permissions: *Read and write*.
4. Abrir la URL `https://<usuario>.github.io/<repo>/` en una ventana privada para verificar.

## Seguridad y privacidad
- El repositorio no contiene CV, datos personales ni claves.
- La API key de Anthropic (opcional) la ingresa cada usuario y queda solo en su navegador.
- Las consultas a las APIs se limitan a 5 búsquedas × 50 resultados por visita.

## Limitaciones y riesgos
- La afinidad se calcula por palabras clave de un diccionario; no capta sinónimos ni experiencia implícita.
- Muchas ofertas no publican sueldo; el filtro de sueldo solo aplica cuando existe.
- Si el portal cambia su HTML, el scraper debe ajustarse.
- La IA puede exagerar o inventar: el prompt lo prohíbe, pero el usuario debe revisar todo antes de enviar.
- Mejoras para una versión real: más portales (Laborum, Trabajando.com con convenio), alertas por correo/Telegram, embeddings semánticos para la afinidad y un backend para guardar la API key de forma segura.
