# Colectivos del Café — Registro contable de busetas

Contexto del proyecto para Claude Code. Léelo completo antes de proponer o escribir código.
El documento de requerimientos original está en `docs/requerimientos.pdf`. Donde este archivo y el PDF difieran, **manda este archivo** (aquí están las correcciones ya decididas).

## Qué es

Dashboard web para llevar la contabilidad de busetas de transporte intermunicipal (Risaralda, Colombia).
Es **solo para Colectivos del Café** (una única empresa; el soporte multi-empresa se eliminó en la migración 004).
Lo desarrollan dos personas, organizado **por módulos** (ver `docs/MODULOS.md`).

Producción: https://el-producido.netlify.app

Dos roles:
- **admin**: ve y gestiona conductores, busetas, producido, cierres y reportes.
- **conductor**: solo ve y registra lo suyo (su buseta, su producido, sus facturas). Nunca datos de otros.

Ciclo mensual: se registra día a día durante el mes y se cierra el consolidado al final del mes. Un mes cerrado no se edita.

## Stack (decidido)

- **Frontend:** React + Vite, responsive (los conductores usan celular). UI en español.
- **Backend:** Node.js + Express, desplegado como **Netlify Functions** con `serverless-http`.
- **Base de datos:** PostgreSQL en **Supabase** (plan gratis). Conectar con la cadena del **pooler en modo transacción**, no la directa.
- **Archivos:** Supabase Storage, buckets **privados** `busetas` (fotos) y `facturas` (se crean con `npm run crear-buckets`). Mostrar imágenes solo con URLs firmadas (el backend redirige a una firmada de 10 min). Acceso por `server/compartido/almacen.js` (`req.app.locals.almacen`; en pruebas, `crearAlmacenMemoria()`).
- **Hosting:** Netlify (plan gratis por créditos: 300/mes, ~15 por despliegue a producción; si se acaban se pausa el sitio). Producción se despliega desde la rama `produccion`, que solo avanza con el workflow manual "Publicar a producción", que exige la aprobación de JuanAgudelo17 (ambiente `produccion` de GitHub). `main` = ambiente de pruebas gratis (main--el-producido.netlify.app). Netlify salta el build si no cambió la app (`netlify/ignorar-build.sh`).
- **Respaldos:** `respaldo.yml` (domingos 3 a. m. Bogotá): `pg_dump` del esquema `public` **cifrado** con `BACKUP_PASSPHRASE` (gpg; el repo es público) y guardado 90 días como artifact. `mantener-activo.yml` (diario): consulta a la base para que Supabase no pause el proyecto y re-habilita los programados. Secretos de GitHub: `DATABASE_URL`, `BACKUP_PASSPHRASE`. Restaurar: `docs/RESPALDOS.md`.

No usar Vercel (su plan gratis prohíbe uso comercial).

## Estructura del repositorio

```
/
├── CLAUDE.md
├── docs/MODULOS.md        # cómo está organizado y cómo trabajar en pareja
├── frontend/src/
│   ├── compartido/        # api, sesión, layout (Panel), ui, utilidades, estilos base
│   └── modulos/           # login, dashboard, busetas, conductores, mi-buseta...
│       └── index.js       # registro de módulos por rol (menú + rutas)
├── server/
│   ├── app.js             # monta los módulos registrados en /api
│   ├── compartido/        # bd, http (errores, validación), seguridad, fecha, test/helpers
│   ├── modulos/           # salud, auth, busetas, conductores...
│   │   ├── <modulo>/      # index.js, rutas.js, repositorio.js, esquemas.js, *.test.js
│   │   └── index.js       # registro de módulos
│   └── scripts/           # migrar, crear-admin
├── netlify/functions/api.js   # envuelve server/app.js con serverless-http
├── db/migrations/         # SQL numerado: 001_inicial.sql, 002_...
├── netlify.toml
└── .github/workflows/     # ci.yml, publicar.yml, respaldo.yml, mantener-activo.yml
```

Un módulo solo usa otro a través de lo que este exporta en su `index.js` (nunca sus archivos internos).

## Modelo de datos (corregido respecto al PDF)

Dinero en pesos colombianos: usar `BIGINT` (pesos enteros) o `NUMERIC(14,2)`. **Nunca float.**

- **usuario**: id, usuario (único sin distinguir mayúsculas, para login), nombre, cedula, telefono, password_hash, rol (`admin` | `conductor` | `propietario`), buseta_id (FK única, nullable; solo conductores), activo, debe_cambiar_password, password_temporal_hasta, sesion_version, creado_en
- **solicitud_recuperacion**: usuario_id, ip, creado_en, atendida_en, atendida_por — a lo sumo una pendiente por usuario. El admin la atiende generando una temporal o con "Ya lo resolví" (`POST /api/auth/solicitudes/:id/descartar`, sin contraseña nueva)
- **buseta**: id, numero_interno (único), placa (única, mayúsculas), modelo, tiene_cupo (bool), valor_arriendo (obligatorio si no tiene cupo), activo, foto_path (bucket `busetas`; solo la sube el admin), propietario_id (FK usuario con rol `propietario`, nullable; migración 018)
- **Propietarios** (migración 018, decidido): los dueños. Un propietario puede tener **varias** busetas; cada buseta, a lo sumo un propietario (el admin lo elige en Busetas → "Propietario"; se crean en **Usuarios**, el antiguo Conductores, eligiendo el tipo). Ve **lo mismo que el conductor** (usa las mismas páginas, bajo `/conductor`): Mi buseta, Mi producido, Mis facturas, Rentabilidad, Documentos y Ranking (con todas sus busetas marcadas). **Puede registrar facturas** (a su nombre) y mantenimientos/kilometraje como el conductor; las entregas de Colpass solo las registra el conductor (el propietario las consulta). Elige la buseta con el selector de arriba (se recuerda en el celular; `?buseta=` en la dirección la cambia, la usan los avisos): el frontend manda `X-Buseta` y el backend (`usuarioDeSesion` en `middleware.js`) la acepta solo si es suya (si no, la primera); `alcance()` le da esa buseta y sin filtro de conductor. En Mi buseta ve "Tus busetas" (`GET /api/rentabilidad/mis-busetas`: producido y utilidad del mes y del año de cada una y la suma). Le llegan los avisos de sus busetas (documentos, mantenimiento, producido cargado, Colpass por entregarle y el "Avisarle" del admin), no el de kilometraje. No guarda datos sin señal (eso es solo del conductor). Si deja de ser propietario, sus busetas quedan sin dueño.
- **documento_buseta**: id, buseta_id (único), fecha_soat, fecha_tecnomecanica, fecha_tarjeta_operacion, fecha_poliza_rcc, fecha_poliza_rce, fecha_extintor (vencimiento de la recarga)
- **tipo_mantenimiento**: clave, nombre, intervalo_km, intervalo_meses, orden, activo — como `ruta`: solo para *proponer* el próximo cambio (editable por el admin). Valores iniciales por confirmar con el mecánico.
- **lectura_kilometraje**: buseta_id, fecha, kilometraje, registrado_por — único (buseta_id, fecha). **Sin validación de orden** (decidido, migración 011): se acepta un kilometraje menor que uno anterior (dato corregido u odómetro cambiado) y el próximo km/fecha de un mantenimiento se guarda como se escriba. El kilometraje actual es el del reporte más reciente.
- **mantenimiento**: buseta_id, tipo, fecha, kilometraje, proximo_km, proxima_fecha, observacion, registrado_por, creado_en — historial; el "último" de cada tipo es el más reciente. Estado: vencido / pronto (≤ 500 km o ≤ 15 días) / al día, por km o fecha, lo que llegue primero.
- **producido_diario**: id, buseta_id, conductor_id, fecha, ingreso (= producido, valor de las planillas del día), peajes, salidas, acpm (lo paga el conductor del efectivo del día), acpm_credito (tanqueado a crédito en la bomba La Guaca; lo paga el dueño después), mantenimiento, otros, relevo (bool), observacion, creado_por, creado_en — único (buseta_id, fecha). Un día en cero se borra.
- **ruta**: nombre, peaje_trayecto, salida_ida, salida_regreso, activo — tarifas para *proponer* peajes y salidas según las vueltas (vuelta = 2 peajes + salida ida + salida regreso). Pereira–Cartago: 21.200 / 7.100 / 0. Pereira–Manizales: 23.500 / 14.100 / 17.100. Lo guardado en producido_diario son los valores finales (editables).
- **ajuste_mensual**: buseta_id, anio, mes, tipo (`bono` | `prestamo` | `mantenimiento`), descripcion, valor — varios por mes; restan del neto.
- **colpass**: buseta_id (PK), desde — busetas con Colpass (tag de peajes) y desde cuándo. La empresa le da al conductor la plata de los peajes (columna `peajes` del producido) pero el Colpass los cobra aparte: el conductor la guarda hasta entregarla.
- **liquidacion_peaje** (= entregas al propietario, migración 009): buseta_id, conductor_id, fecha, valor (> 0), observacion, registrado_por, creado_en. La registra el **conductor** ("Mi producido" → Peajes Colpass → Registrar lo que entregué) o el admin (apartado "Peajes Colpass" de Producido, donde también se activa) y queda liquidada de una vez. Cada entrega cubre los peajes pendientes **más viejos primero** (`colpass/reparto.js`, función pura con pruebas); un día que no alcanza queda "parcial". No se entrega más de lo pendiente (que cuenta desde `colpass.desde`). El conductor puede quitar lo suyo durante 7 días; el admin, cualquiera. Si luego se bajan peajes en el producido, queda saldo a favor.
- **factura** (módulo `facturas`; frontend: "Facturas" del admin y "Mis facturas" del conductor, la misma página): id, conductor_id, buseta_id, fecha, categoria (`peaje` | `mantenimiento` | `acpm` | `salida` | `otro`), descripcion, precio, imagen_path (opcional, bucket `facturas`, se ve con URL firmada), creado_en. **Solo respaldo** (decidido): no alimentan el cálculo del mes. El conductor registra en su buseta y puede agregar la foto o borrar lo suyo durante 7 días; el admin registra en cualquier buseta (a nombre de su conductor) y corrige todo. No se tocan facturas de un mes cerrado. En el celular el botón de la foto abre la cámara; se comprime antes de subir.
- **parametro**: id, clave, valor, vigente_desde — único (clave, vigente_desde). Claves: `porcentaje_empresa` (0.20, lo que se lleva Colectivos), `porcentaje_reposicion` (0.01), nómina del conductor separada como en la liquidación (migración 016, antes un solo `sueldo_conductor` de 3.066.000): `salario_conductor` (2.200.000), `prestaciones_conductor` (469.000) y `seguridad_social_conductor` (397.000), `valor_relevo` (132000 por día de relevo), `fondo_fijo_arriendo` (70000), `seguro_contractual` (valor mensual, pendiente de cargar)
  - **Gastos fijos** (Producido → botón "Gastos fijos", `GastosFijos.jsx`; `GET /api/producido/gastos-fijos`, `PUT …/gastos-fijos/:clave` con `{ valor, anio, mes }`, `DELETE …/gastos-fijos/:id`; solo admin): el admin cambia cualquiera de esas claves eligiendo **desde qué mes rige** (crea la vigencia el día 1 de ese mes; el mismo mes otra vez corrige el valor). Los porcentajes se escriben de 0 a 100 y se guardan como fracción. Los meses de antes y los cerrados no cambian; quitar un cambio vuelve al valor anterior y el primero no se puede quitar.
- **valor_mes** (migración 019): buseta_id, anio, mes, clave, valor, creado_por — PK (buseta_id, anio, mes, clave). **Valores de este mes** (decidido: "todo se puede modificar"): en el resumen de Producido el admin cambia, **solo para esa buseta y ese mes**, salario, prestaciones, seguridad social, día de relevo, fondo fijo, seguro contractual, arriendo y porcentajes (`PUT /api/producido/:busetaId/valores` con `{ anio, mes, valores }`; null o ausente = vale el general; porcentajes de 0 a 100, se guardan como fracción). Mandan sobre Gastos fijos (`calcularResumen` recibe `valoresMes`); un seguro puesto para el mes se cobra aunque no sea de febrero a julio. Lo usan igual el conductor/propietario, el cierre, el PDF, el Excel y Rentabilidad. La línea dice "Conductor (valores de este mes)" / "Arriendo (este mes)". No se cambian en un mes cerrado. La nómina por días se aplica también sobre estos valores (si ya vienen por días, como en la liquidación, dejar 30).
- **nomina_parcial** (migración 017): buseta_id, anio, mes, dias (0–29), creado_por — PK (buseta_id, anio, mes). **Nómina por días** (decidido): si una buseta trabajó solo parte del mes (ej. empezó el 16), el admin elige en el resumen de Producido ("Nómina por días", `PUT /api/producido/:busetaId/nomina` con `{ anio, mes, dias }`) cuántos días se cobran. **Solo** salario, prestaciones y seguridad social se cobran por días, sobre un **mes de 30** (cada parte × días ÷ 30, redondeada; 15 días = la mitad); lo demás (arriendo, fondo fijo, seguro…) sigue completo. Sin fila = mes completo; 30 la quita. No se cambia en un mes cerrado (el cierre guarda la nómina ya por días). La línea dice "Conductor (15 de 30 días)" (también al conductor y en el PDF); Rentabilidad la usa igual.
- **cierre_mensual**: id, buseta_id, anio, mes, bruto, reposicion, empresa, conductor, peajes, salidas, mantenimiento, arriendo, acpm, neto, polizas, prestamos, relevo, bono, origen (`calculado` | `liquidacion`), liquidacion (JSONB), estado (`abierto` | `cerrado`), cerrado_por, cerrado_en — único (buseta_id, anio, mes)
  - **Cierre con la liquidación de la cooperativa** (migración 012, decidido): el admin digita en Producido → "Liquidación de la cooperativa" el documento "Liquidación mensual de vehículos" (total bruto, descuentos operativos y de nómina, neto a pagar, que debe cuadrar), a mano o con **"Cargar desde el PDF"** (`producido/leerLiquidacion.js`: `pdfjs-dist` en el navegador, el PDF con cédulas nunca sale del computador; ubica cada valor por posición en la línea de su etiqueta porque el texto viene desordenado; avisa si el mes o el micro del PDF no son los elegidos; los campos quedan editables). El mes queda cerrado con esos valores, aunque no haya días, y **mandan** en Producido, Mi producido (se ve el documento), Rentabilidad y Ranking (`producido/liquidacion.js`: `cierreDeLiquidacion` y `resumenDeCierre`). Administración → empresa; fondo → reposición; combustibles → acpm; pólizas → seguro; nómina del conductor (salario + prestaciones + seguridad social) → conductor; la del relevo → relevo. Los promedios por día solo cuentan meses con días registrados. "Quitar la liquidación" reabre el mes. Si el mes ya estaba cerrado con la planilla, la liquidación lo **reemplaza** (manda).
  - **Combustible La Guaca en la liquidación** (decidido): no es de la cooperativa (no va en su documento ni en su cuadre), así que va aparte en el formulario (`combustibleLaGuaca`, dentro del JSONB `liquidacion`; sin migración). Se digita o se carga con **"Cargar la cuenta de La Guaca (PDF)"** (`producido/leerCuentaGuaca.js`, en el navegador: suma las tanqueadas de la placa de la buseta en ese mes, avisa de otras placas u otros meses y si las filas no dan el "valor a pagar"); si aún no se ha cargado, propone Σacpm_credito de la cuadrícula. **Producido neto = neto a pagar − La Guaca**: es el `neto` del cierre (manda en Rentabilidad, Mi producido, el aviso y el PDF) y La Guaca suma al `acpm` del cierre. Las liquidaciones guardadas antes quedan con La Guaca en 0.
  - **Cierre con la planilla** (botón "Cerrar el mes" en Producido, `POST /api/producido/:busetaId/cierre`): solo con el mes terminado (hora Bogotá) y con producido; guarda lo que da `calcularResumen` (`cierreDeResumen`) con origen `calculado` y el mes queda bloqueado. "Reabrir el mes" (`DELETE …/cierre`) lo borra para corregir y volver a cerrar.
  - **Conciliación planilla vs. cooperativa** (`producido/conciliacion.js`, `conciliar`, función pura con pruebas): si el mes tiene liquidación y días, se compara línea por línea lo que da la cuadrícula con el documento (diferencia = cooperativa − planilla; mantenimiento, arriendo y bono solo están en la planilla). El ACPM del conductor y el de La Guaca van en líneas separadas, y el neto de la cooperativa se compara ya sin La Guaca. Se ve debajo de la liquidación en Producido (solo admin) y va en el PDF.
  - **PDF del mes** (`producido/pdf.js`, `jspdf` + `jspdf-autotable`, generado en el navegador y cargado solo al tocar "Descargar PDF"): encabezado, cifras, el resumen como en la planilla (o la liquidación), la conciliación (admin) y los días. Lo descargan el admin (Producido) y el conductor (Mi producido).
  - **Excel** (`producido/excel.js` con `write-excel-file/browser`, cargado solo al tocar "Descargar Excel", `DescargarExcel.jsx`): el mes de una buseta (hoja "Días" con el total y hoja "Resumen" con las mismas líneas del PDF, `lineasResumen` de `producido/textos.js`) desde Producido y Mi producido; el año de la flota (hojas "Utilidad" y "Producido", buseta × mes) desde Rentabilidad del admin.
  - **Constancias de verificación** ("los papelitos" de las planillas; `producido/constancias.js`, botón "Constancias para imprimir" en Producido): de toda la flota o de las busetas que se elijan (cada una empieza en hoja nueva); PDF carta con 12 por hoja (3 × 4) para recortar, una por día del mes; fecha, nombre del conductor, placa y micro siempre; peajes, salidas, ACPM (conductor + La Guaca) y producido solo si el día está registrado. La última hoja se completa con constancias sin fecha.
  - La liquidación de la cooperativa **no sigue la fórmula de la planilla** (no descuenta arriendo ni ACPM, el fondo y la nómina son otros valores). En la 2007 propietario y conductor son la misma persona.
- **planilla** (migración 015): buseta_id, fecha, ruta_id, sentido (`ida` | `regreso`), consecutivo (solo dígitos, sin ceros a la izquierda; único por buseta), valor, peaje, salida, creado_por, creado_en — las planillas de despacho (tiquetes) que el admin digita en Producido → **"Digitar planillas"** (`DigitarPlanillas.jsx`; `GET/POST /api/producido/:busetaId/planillas`, `DELETE …/planillas/:id`). Decidido: **sin IA** (se digita; leer la foto quedó para después) y el producido es el **VALOR completo** del tiquete (incluido el prepago). Al agregar o quitar una, el día de la cuadrícula toma de la suma de sus planillas `ingreso`, `peajes` y `salidas` (`sincronizarDia`); ACPM, La Guaca, mantenimiento, relevo y nota no se tocan, y un día que queda vacío se borra. El trayecto propone peaje y salida de `ruta` (ida = salida_ida, regreso = salida_regreso) y después de agregar pasa solo al sentido contrario (una vuelta = 2 planillas). No se tocan planillas de un mes cerrado.
- **mensualidad** / **pago_mensualidad** (migración 020, módulo `mensualidades`): lo que se cobra cada mes por buseta. Por buseta (admin, **Mensualidades** en Contabilidad): activo, **quién la paga** (`conductor` | `propietario`; solo esa persona ve la tarjeta en Mi buseta), valor propio (null = el general `mensualidad` de Gastos fijos, con vigencia; 30.000 desde 2026-01-01) y **hasta qué mes** vale el propio (ej. 25.000 hasta diciembre de 2026, después el general), desde qué mes se cobra y el día de pago (1–28). Un pago por mes (único por buseta y mes; por defecto con el valor de ese mes y la fecha de hoy). Estado (`mensualidades/estado.js`, función pura con pruebas): cada mes pagada / vencida (pasó el día de pago) / pendiente, la deuda y el primero por pagar. La tarjeta de Mi buseta (`TarjetaMensualidad`, `GET /api/mensualidades/mia`) es una franja pequeña: este mes, cuándo vence o cuándo se pagó, lo que se debe y los últimos 6 meses en fichas (negra = pagada, borde rojo = vencida, punteada = por pagar). En la página del admin, tocar una ficha registra o quita el pago.
- **intento_login**: usuario, ip, creado_en — bloqueo tras 5 fallos por usuario (o 20 por IP) en 5 min.
- **notificacion** (migraciones 010, 013 y 014): usuario_id, clave, tipo (`documento` | `mantenimiento` | `kilometraje` | `colpass` | `producido` | `error`), titulo, cuerpo, url, creada_en, leida_en — único (usuario_id, clave): el mismo aviso no se repite. La genera la revisión diaria (`notificaciones/recordatorios.js`, función pura con pruebas): documentos al quedar a 30, 7 y 1 día y al vencer; mantenimiento al pasar a pronto/vencido; kilometraje sin reportar > 7 días (solo conductor, semanal); peajes Colpass pendientes (semanal); **producido cargado** en las últimas 24 h (solo al conductor); **pendientes** (solo admin, una vez por semana, tipo `pendientes`, migración 019: un solo aviso con lo que falta, de `notificaciones/pendientes.js`); **mes anterior sin cerrar** (solo admin, del 1 al 4 una vez y otra el día 5; `pendientesDeCierre` de producido; el aviso abre Producido en esa buseta y mes con `?busetaId=&anio=&mes=`). Además el admin puede avisar a mano desde Producido ("Avisarle a …", `POST /api/producido/:busetaId/avisar`) con el resumen del mes; el aviso abre Mi producido en ese mes (`?anio=&mes=`). Le llega al conductor de la buseta y a los admin. Se ve en la campanita del panel. Guardar y enviar: `notificar` (exportada por notificaciones).
- **suscripcion_push**: usuario_id, endpoint (único), p256dh, auth — celulares donde el usuario activó las notificaciones push. La revisión diaria corre en la función programada `netlify/functions/recordatorios.mjs` (7 a. m. Bogotá, solo en producción) o con `npm run recordatorios --prefix server`. Con más de 3 avisos nuevos, al celular llega uno solo que los resume.
- **error_app** (migración 014, módulo `errores`): huella (única), origen (`servidor` | `navegador` | `programada`), mensaje, detalle, ruta, usuario_id, navegador, veces, primera_vez, ultima_vez, resuelto_en — errores de producción. Los 500 los guarda el manejador de errores de `app.js`; el navegador reporta pantallas rotas (`LimiteErrores`) y errores sin atrapar (`compartido/errores.js`, solo en producción) a `POST /api/errores` (sin sesión, con tope diario); la revisión diaria registra si falla. No se registran los errores de código que mete el navegador (pila solo `<anonymous>`, o `WebViewJavascriptBridge` de HiBrowser en celulares TECNO), ni en el navegador ni en el servidor. El mismo error (misma huella, sin contar números) suma `veces`; a los admin les llega un aviso (`error`, campanita y push) a lo sumo uno al día por error. El admin los ve y marca resueltos en **Errores** (si vuelve a pasar, se reabre). Se borran a los 90 días. Lo que la app no puede avisar (sitio o base caídos) lo revisa `mantener-activo.yml` contra `/api/salud` (falla → correo de GitHub).

Relación conductor–buseta: 1 a 1 en esta versión (`usuario.buseta_id`).
No se borran busetas ni conductores: se desactivan (`activo = false`) para no romper el histórico.

## Fórmula oficial del cierre mensual

Una sola versión (reemplaza RN-04, RN-05 y RN-06 del PDF):

```
bruto        = Σ ingreso del mes
reposicion   = tiene_cupo ? bruto × porcentaje_reposicion : fondo_fijo_arriendo   (sin cupo = paga arriendo)
empresa      = bruto × porcentaje_empresa
conductor    = salario_conductor + prestaciones_conductor + seguridad_social_conductor (vigentes en ese mes)
               × días de nómina ÷ 30 si la buseta trabajó solo parte del mes (nomina_parcial)
acpm         = Σacpm (conductor) + Σacpm_credito (La Guaca)
mantenimiento= Σ mantenimiento diario + Σ ajustes de mantenimiento del mes
arriendo     = tiene_cupo ? 0 : valor_arriendo
seguro       = seguro_contractual, solo de febrero a julio
relevo       = días con relevo × valor_relevo   (el conductor descansa y trabaja un reemplazo)
bono         = Σ bonos del mes (opcional)
prestamos    = Σ préstamos del mes
costos       = reposicion + empresa + conductor + Σpeajes + Σsalidas + mantenimiento + arriendo + acpm
             + relevo + seguro + bono + prestamos
neto         = bruto − costos
```

- Los parámetros se leen de la tabla `parametro` según la fecha del mes, nunca quemados en el código.
- Al cerrar, se guardan todos los valores calculados en `cierre_mensual` y el mes queda inmutable.
- El cálculo vive en una sola función pura: `server/modulos/producido/calculo.js` (`calcularResumen`), con pruebas. Porcentajes en puntos básicos (enteros) y redondeo al peso.
- Las pruebas incluyen planillas reales: buseta 2033 (bruto 11.459.500 → neto 1.811.404) y 2007 de octubre (sin cupo, ACPM La Guaca 585.506; neto 1.218.294 con fondo fijo 70.000). Si el cálculo cambia, deben seguir cuadrando.
- El resumen se muestra como en la planilla: descuentos sin combustible → **Total bruto** (`netoAntesAcpm`) → ACPM conductor y ACPM La Guaca → **Total neto**. Debajo, "Por pagar a La Guaca" (Σacpm_credito del mes). "Producido del mes" es la suma de lo producido (`bruto` en el código).
- El 20 % y el fondo se calculan sobre el bruto completo; bono y préstamos restan al final.
- **Ranking** (módulo `ranking`, admin y conductores): busetas ordenadas por producido del mes (`bruto`, sin descuentos) con los días trabajados. Decidido que los conductores lo ven, pero solo número, placa, producido y días de las otras busetas.
- **Rentabilidad** (módulo `rentabilidad`): el admin ve la utilidad (= neto) del año por buseta y de la flota, mes a mes, con la misma `calcularResumen`. El **conductor** ve solo la de su buseta (`GET /api/rentabilidad/mia`, módulo frontend `mi-rentabilidad`): utilidad del año, cómo va el mes y su **proyección al cierre** (`rentabilidad/proyeccion.js`: escala lo que depende del producido por días del mes ÷ días corridos; lo fijo no; desde el día 5), producido y utilidad por día trabajado, días sin producido, % de ACPM, mantenimiento, mes a mes y en qué se va la plata. Solo cuentan los meses con algún registro (un mes vacío no es pérdida); el mes en curso se marca porque ya descuenta el sueldo completo. Margen = neto ÷ producido. **Meta del día** (`metaDiaria` en `proyeccion.js`, en `/rentabilidad/mia` como `meta`): lo que hay que producir por día trabajado para cubrir todo el mes = (fijos ÷ días esperados al ritmo de hoy + peajes/salidas/ACPM/relevo por día) ÷ (1 − 20 % − fondo con cupo), redondeado hacia arriba a miles; se compara con el promedio por día.

## Reglas que el código debe respetar

- Validar sesión y rol en cada endpoint del backend (`autenticar` + `requiereRol`); no confiar en el frontend.
- Un conductor solo accede a registros donde `conductor_id` o `buseta_id` sean los suyos (usar `alcance(req.usuario)`).
- No se crea, edita ni borra producido/facturas de un mes con `cierre_mensual.estado = 'cerrado'`.
- **Valores raros en la cuadrícula** (`producido/revisarDia.js`, función pura): al guardar un día con cifras cambiadas avisa y pide confirmar, **sin bloquear** (decidido): producido más del doble o menos de un tercio del promedio del mes (con 3 días o más para comparar) o más de $ 2.500.000; peajes que no son un número exacto de peajes de alguna tarifa de ruta (3 o 5 peajes sí valen, por el doble peaje) o más de 8; salidas de más de $ 120.000; ACPM de más de $ 600.000; gastos con el producido en cero. Si se cancela, la fila queda "Revisar · sin guardar".
- Las fechas de los documentos (SOAT, tecnomecánica, tarjeta de operación, pólizas, extintor) las edita solo el admin; el conductor solo las consulta.
- Kilometraje y mantenimientos: el conductor los registra en su buseta y puede corregir o borrar **lo suyo durante 7 días**; el admin ve y corrige todo. Los mantenimientos no alimentan el cierre (el costo sigue saliendo de la cuadrícula del producido).
- Mostrar alerta visual si un documento vence en ≤ 30 días o ya venció.
- Factura mínima: fecha, descripción, precio. Foto opcional.
- Fechas y "mes actual" en zona horaria `America/Bogota`.
- **Mes por defecto** (`compartido/utilidades/useMesVigente.js`): hasta el día 15, si el mes actual no tiene datos se muestra el anterior (el producido de octubre se carga y se consulta los primeros días de noviembre). Lo usan el inicio del conductor, Mi producido (sin mes en la dirección) y Ranking. En Producido (admin) el mes por defecto sigue siendo el actual.

## Seguridad

- Contraseñas con bcrypt. Cada usuario crea la suya: las que genera el sistema (crear conductor, restablecer, recuperar) son **temporales** (vencen en 48 h) y obligan a crear una propia antes de usar cualquier módulo (`requiereRol` responde 403). Reglas: ≥ 8 caracteres, con letra y número, sin el nombre de usuario.
- Cambiar o restablecer la contraseña sube `usuario.sesion_version` (va en el JWT) y cierra las demás sesiones.
- Recuperación sin correo: el conductor pide en /recuperar, el admin genera la temporal desde el panel. Si el admin olvida la suya: `npm run restablecer-password -- --usuario <u>`.
- Sesión con JWT en cookie `httpOnly`, `secure`, `sameSite`, expiración por inactividad de 30 min. Cada petición la renueva **salvo** las de segundo plano (encabezado `X-Segundo-Plano: 1`, `api(..., { segundoPlano: true })` / `useDatos(ruta, { segundoPlano: true })`, ej. la campanita cada 5 min); además teclear o tocar la pantalla la renueva (a lo sumo cada 5 min, `ProveedorSesion`).
- Secretos solo en variables de entorno: `DATABASE_URL`, `JWT_SECRET`, `SUPABASE_URL`, `SUPABASE_SERVICE_ROLE_KEY`, `VAPID_PRIVATE_KEY` (push; la pública `VAPID_PUBLIC_KEY` no es secreta). Las VAPID se crean una sola vez con `npm run claves-push --prefix server` (cambiarlas deja sin push a los celulares suscritos). Nunca en el frontend ni en git. Mantener `.env.example` sin valores reales.
- Comprimir imágenes en el navegador antes de subir (`browser-image-compression`).
- **Sin señal (conductor):** el service worker (`frontend/public/sw.js`, se registra en producción desde `main.jsx`) guarda la app y las consultas GET del conductor (las marca `api` con `X-Sin-Conexion` cuando el usuario es conductor, más `/api/auth/yo`). Primero internet; sin red o si tarda más de 6 s, lo guardado (con `X-Guardado-En`; la franja `AvisoSinConexion` del Panel dice de cuándo). El inicio del conductor precarga los dos meses anteriores de Mi producido y la rentabilidad: lo guardado se busca por dirección exacta, así que esas rutas deben coincidir con las de las páginas. Se borra al salir, al entrar con otra cuenta y con un 401; lo de más de 30 días no se muestra. Al admin no se le guardan datos. Sin señal no se guarda nada (no hay cola de envíos).
- Datos personales de conductores sujetos a la Ley 1581 de 2012 (habeas data).

## Fases

**Fase 1 (actual): base funcionando y desplegada**
1. ✅ Estructura del repo, Vite + Express + `netlify.toml`, correr local con `netlify dev`.
2. ✅ Migración SQL inicial con todas las tablas y datos semilla (admin con `npm run crear-admin`, parámetros).
3. ✅ Login, logout, sesión, middleware de rol, bloqueo por intentos.
4. ✅ Admin: dashboard, CRUD de busetas, conductores y fechas de documentos.
5. ✅ Conductor: panel con su buseta y estado de documentos (módulo `mi-buseta`, `GET /api/mi-buseta`).
6. ✅ Despliegue en Netlify conectado a Supabase.

**Fase 2:** ✅ producido diario (admin: cuadrícula del mes, pegar desde Excel, vueltas, relevo, ACPM La Guaca, mantenimiento, bono, préstamos y resumen; conductor: "Mi producido" con sus días y el resumen del mes, de solo lectura) y facturas con foto.
**Fase 3:** ✅ cierre mensual (planilla o liquidación de la cooperativa), conciliación planilla vs. cooperativa, exportar el mes en PDF (generado en el navegador).
**Fase 4:** ✅ respaldos automáticos cifrados y keep-alive (`docs/RESPALDOS.md`). Pendiente: pulido.

## Decisiones pendientes (preguntar antes de asumir)

- ✅ Decidido: el **admin** digita el producido. El conductor **solo consulta** ("Mi producido"): sus días y el **mismo resumen del mes que ve el admin** (20 %, fondo, arriendo, mantenimiento, préstamos, neto: "en qué se gastó"), sin poder agregar ni quitar nada (`ResumenMes` con `soloLectura`). Lo de La Guaca solo le aparece si ese mes tanqueó allá.
- ✅ Decidido: las facturas son **solo respaldo** (el admin ya digita esos valores en la cuadrícula).
- ¿Un conductor puede rotar de buseta? (Supuesto actual: no, 1 a 1.)
- ¿El neto es para el propietario de la buseta? ¿Hace falta rol "propietario"?

## Convenciones

- Base de datos en español, `snake_case`. JavaScript en `camelCase`. Textos de UI en español.
- Migraciones SQL numeradas; nunca editar una migración ya aplicada. Antes de crear una, traer `main` y usar el siguiente número libre (hay dos 007 por crearse en paralelo; ya están aplicadas, no renombrarlas).
- `frontend/` y `server/` tienen `package.json` propio; **no usar npm workspaces** (Netlify CLI los detecta como monorepo y `netlify dev` se bloquea pidiendo elegir proyecto). Dependencias con `npm install <pkg> --prefix server|frontend`. `serverless-http` vive en la raíz porque lo importa `netlify/functions/api.js`.
- `docs/requerimientos.pdf` está en `.gitignore` (tiene cédulas); existe solo en local.
- **Estilo visual** (`frontend/src/compartido/estilos/base.css`): kiosco de transporte en blanco y negro, fuente Inter, sin sombras, radios de 8px (píldora solo en la barra y los interruptores). El color vive solo en las ilustraciones planas (`compartido/ui/Ilustraciones.jsx`); excepción: estados de documentos y mantenimiento (rojo/ámbar, siempre con icono + texto), y **solo en el icono y la etiqueta**: las tarjetas son blancas (`compartido/ui/Alerta.jsx`, la cifra que importa en grande: "9 días"; las etiquetas de estado `.documento-*` van con borde y texto del color, sin fondo). La campanita agrupa por Hoy / Esta semana / Antes con un icono por tipo. **Mi buseta** (`mi-buseta/ConBuseta.jsx`): portada en un bloque (foto o ilustración + placa y el producido del mes con neto, días y "queda de cada $ 100"), tres tarjetas de estado (documentos con anillo, kilometraje en grande, próximo mantenimiento con barra de avance), lo que requiere atención y el mantenimiento. **Ranking**: tarjeta negra con el puesto de la buseta propia y cuánto le falta para pasar a la de adelante, podio de las tres primeras y el resto en lista con el promedio por día (decidido: sin totales de la flota). **Mantenimiento** (`PanelMantenimiento`): odómetro en franja negra, una tarjeta por tipo con cuánto falta en grande y barra de avance desde el último cambio, historial como línea de tiempo por mes; al registrar, el tipo se elige en fichas (con su intervalo) y "también cambié" en fichas. **Mi producido → En qué se gastó** (`mi-producido/EnQueSeGasto.jsx`, solo conductor/propietario; el admin sigue con `ResumenMes`): barra de cómo se reparte lo producido, cada gasto con su barrita y su parte de cada $ 100, y "Te queda" en negro. **Panel general**: arriba el mes de la flota (producido, utilidad, busetas trabajando, utilidad del año), los últimos 6 meses en barras y las 3 que más producen (`ResumenFlota`, con `/rentabilidad` y `/ranking`). **Busetas** y **Usuarios**: una tarjeta por buseta (foto, placa, conductor, propietario, documentos en puntos) y por persona (iniciales, tipo, usuario, teléfono, busetas). Documentos: el próximo vencimiento en el cuadro negro, un anillo con cuántos hay en cada estado y una tarjeta por documento con su barra de vigencia (del año). El panel del admin tiene "Documentos de la flota" (busetas × documentos) y arriba **"Para dejar todo al día"** (`#pendientes`, `pendientesDelAdmin` en `notificaciones/pendientes.js`, función pura con pruebas, llega en `GET /api/dashboard` como `pendientes`): mes anterior sin cerrar, seguro contractual sin valor para el próximo febrero (de noviembre a julio; abre Gastos fijos con `?gastos=1`), busetas sin todas las fechas de documentos, sin kilometraje en más de 7 días (con conductor) y sin conductor. Los iconos son SVG de `compartido/ui/Iconos.jsx` (`IconoEstado` para vencido / pronto / al día / sin fecha), nunca emojis. Negativos con el signo menos tipográfico (`pesos`, `numero` y `deCada100` de `formato.js`: "−$ 1.200"). Tarjetas de cifras con `grid-template-rows: subgrid` para que las cifras de una fila queden alineadas. Turquesa solo en la pestaña activa. En celular **nada va fijo abajo** (lo tapan otras barras, como la de Netlify en el sitio de pruebas): las acciones de la página van debajo del título a todo el ancho, el botón de guardar de los diálogos queda pegado al borde de abajo del diálogo, y la cuenta y **Salir** van arriba del menú. La marca del panel es **El Producido** (con el logo); fuera del inicio hay una flecha para volver (barra del celular / arriba del contenido en computador; sin historial sube a la sección de arriba). Los enlaces con `#sección` bajan solos (lo hace el `Panel`).
- Vite escucha en `127.0.0.1` (si queda en IPv6, `netlify dev` responde "Could not proxy request").
- Las pruebas del backend van junto al módulo (`modulos/<m>/<m>.test.js`) y usan PGlite (`compartido/test/helpers.js`).
- Trabajo en pareja: una rama por cambio (`modulo/descripcion`), Pull Request a `main`, el CI debe pasar (el bot comenta el resultado en el PR). Ver `docs/MODULOS.md`.
- Nunca hacer commits ni push directo a `produccion`. Para no gastar créditos: no publicar por cambios pequeños; juntar y publicar.
- Commits pequeños y descriptivos en español.
- Antes de dar algo por terminado: correrlo localmente y probar el flujo con ambos roles.
