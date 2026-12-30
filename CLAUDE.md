# CLAUDE.md — Frontend (trigotuc_front)

React 19 + Vite SPA for Trigotuc Avícola. Connects to the Node.js/Express backend at `VITE_API_URL`.

## Development Commands

```bash
npm run dev      # Vite dev server (default port 5173)
npm run build    # Production build
npm run lint     # ESLint
```

There are no automated tests.

## Architecture

### Routing (`src/App.jsx`)

**Public:**
- `/login`

**Protected (all wrapped in `<ProtectedRoute>`):**

| Route | Page | Área |
|-------|------|------|
| `/inicio` | `InicioPage` — tarjetas para elegir empresa del grupo (con una sola, redirige) | Grupo |
| `/forratuc` | `ForratucInicioPage` (en desarrollo, solo superadmin) | Forratuc |
| `/forratuc/mostrador` | `ForratucPresupuestosPage` (2026-10-21: presupuesto con fecha, cliente, precios y forma de pago; desde el 2026-10-29 **tres botones fijos** — Efectivo, Mercado Pago, Cuenta corriente —, el precio lo **propone la lista de precios** elegida (arranca en "Precio de lista") y el alimento sale de la forrajería, por bolsa; imprime con `utils/forratuc/imprimirForratuc.js`, las dos copias en una hoja) | Forratuc |
| `/forratuc/listas-precios` | `ForratucListasPreciosPage` (2026-10-29: "Precio de lista" fija —la por defecto, con subir/bajar todos por %— y las demás de precio por producto o % sobre ella; desde el 30/10 sin clientes: la lista se elige en la venta) | Forratuc |
| `/forratuc/caja` | `ForratucCajaPage` (desde el 2026-11-20 **caja por usuario**: arriba MI caja — abrir contando el inicio, o la rendición de la abierta con Guardar conteo / Cerrar caja —; abajo las cajas del período (el superadmin, de todos: cierra la de otro, corrige, reabre). Ítem del menú "Caja". Ventas avisa si la caja está cerrada) | Forratuc |
| `/forratuc/cuentas-corrientes` | `ForratucCuentasCorrientesPage` (saldos por cliente, movimientos con saldo, registrar pago → recibo) | Forratuc |
| `/forratuc/productos` | `ForratucProductosPage` (2026-11-02: alta de productos con código; los nuevos llevan stock por depósito. Desde el 04/11 los de la avícola salen con su badge y de ellos **solo** se edita el código de Forratuc y si Forratuc los vende) | Forratuc |
| `/forratuc/cobranza` | `ForratucPagosPage` (2026-10-30: los pagos de cuenta corriente por fecha — registrar, reimprimir el recibo, anular; mismo modal que Cuentas corrientes, `components/forratuc/RegistrarPagoModal.jsx`. Desde el 2026-12-04 se llama **Cobranza**, filtra por usuario y rubro y `/forratuc/pagos` redirige) | Forratuc |
| `/forratuc/repartos` | `ForratucRepartosPage` (2026-12-06, en desarrollo: reparto en camión — presupuestos emitidos en el orden del recorrido, WhatsApp al camionero en dos cuerpos, orden al Depósito Producción, que lo marca cargado en su solapa "Repartos"; `components/forratuc/RepartosForratuc.jsx` con `lado`) | Forratuc |
| `/forratuc/mora` | `ForratucMoraPage` (2026-12-04, en desarrollo: clientes en mora, bloqueados, imprimir/Excel/WhatsApp) | Forratuc |
| `/forratuc/clientes` | `ForratucAnalisisClientesPage` (2026-12-04, en desarrollo: análisis de clientes — frecuencia, días sin comprar, lo que llevan — y pasar al padrón las ventas escritas a mano) | Forratuc |
| `/forratuc/stock` | `ForratucStockPage` (2026-10-26: pollo de la cámara Trigotuc, huevo, pollitos y alimento balanceado en bolsas, todo de `GET /stock-forratuc`; una **tarjeta por lugar** — cámara Trigotuc, huevos, pollitos, cada depósito de alimento — con el **diseño de Frigorífico → Stock** (total arriba, cuadritos con badge, historial abajo); al tocarla, el historial de ese lugar como cuenta corriente, de `GET /stock-forratuc/movimientos/:lugar`; desde el 2026-10-29, botón **Ingresar alimento** y "anular" en los ingresos del historial; desde el 2026-11-25 la **Planilla de conteo** abre `components/forratuc/ConteoStockModal.jsx`: se elige el depósito (o todos) y se tildan los rubros a controlar — las secciones de `seccionesConteo`, que recibe `rubros` —, para el impreso y el Excel) | Forratuc |
| `/forratuc/produccion` | `ForratucProduccionPage` (2026-11-19, en desarrollo: rol `produccion` + superadmin; solapas Depósito Producción — stock e ingreso manual, SIN historial de movimientos (19/11), con el **mismo diseño que Stock**: las piezas compartidas están en `components/forratuc/StockPiezas.jsx` (Cuadro, Grupo, TarjetaLugar, CuadrosDeposito, HistorialStock) —, Órdenes de carga y Planilla de dosificación, estas dos en construcción) | Forratuc |
| `/forratuc/pedidos-produccion` | `ForratucPedidosProduccionPage` (2026-11-20, liberado al admin el mismo día: Forratuc pide mercadería a Producción y la recibe — ahí sale del Depósito Producción y entra a la Forrajería —; Producción la envía desde la solapa "Pedidos de Forratuc" de `/forratuc/produccion`; todo en `components/forratuc/PedidosProduccion.jsx`) | Forratuc |
| `/granja/silos` | `AlimentoSilosPage` con `destinos={["granja_canete","granja_los_pinos"]}` (2026-11-21: silos de la Granja de engorde, reciben el granel de la Planta; liberada el 04/12 por permiso `granja.silos`: admin, administración granja y granja). La solapa "Planilla de dosificación" de `/forratuc/produccion` es `components/forratuc/PlanillasProduccion.jsx` y la Planta emite la planilla en bachadas | Granja |
| `/forratuc/salidas` | `SalidaMostradorPage` (la salida suelta; las de un presupuesto salen con su número y sin editar/borrar) | Forratuc |
| `/proveedores` | `ProveedoresPage` (2026-12-14, en desarrollo: alta de proveedores del grupo; Altas → Proveedores) | Altas |
| `/avicola/proveedores`, `/forratuc/proveedores` | `ProveedoresEmpresaPage` con `empresa` (2026-12-14, en desarrollo: solapas Cuenta corriente, Carga de comprobantes y Pago a proveedores — `components/proveedores/`; `…/pago-proveedores` redirige a la solapa de pagos) | Avícola / Forratuc |
| `/avicola/cobranza` | `ForratucPagosPage` con `empresa="avicola"` (2026-12-14: cobros RCA- de la avícola por fecha, usuario y rubro — Pollo faenado, Pollitos, Huevos —; registrar, reimprimir, anular; permiso `avicola.cobranza`) | Avícola |
| `/avicola/productos` | `AvicolaProductosPage` (2026-11-04: los productos de la avícola — pollo entero, trozado, huevo, pollitos — que vende Forratuc; alta a mano eligiendo con qué stock se vincula; ítem "Productos" del menú, solo superadmin) | Avícola |
| `/dashboard` | `DashboarPage` (typo intencional) | General |
| `/clientes` | `ClientesPage` (2026-11-26: formulario del Excel del cliente — tipo cuenta corriente / consumidor final, datos personales con provincia → localidad, autorizados, impositivos y comerciales; código y búsqueda por código/CUIT/DNI/teléfono; constantes en `utils/clientes.js`) | Altas |
| `/personal` | `PersonalPage` (gestión de usuarios) | Altas |
| `/camiones` | `CamionesPage` (camiones + choferes inline) | Altas |
| `/proyeccion` | `ProyeccionPage` (almanaque de faena: galpones + faena + huevos) | General (cruza Reproductores y Granja) |
| `/frigorifico` | `GranjaDashboardPage` (stock cámara) | Frigorífico |
| `/frigorifico/lotes/nuevo` | `LoteCreatePage` (faenar) | Frigorífico |
| `/frigorifico/pedidos-granja` | `PedidosGranjaPage` | Frigorífico |
| `/frigorifico/envios` | `EnvioCamaraPage` | Frigorífico |
| `/frigorifico/decomisados` | `DecomisadosPage` | Frigorífico |
| `/frigorifico/salida-mostrador` | `SalidaMostradorPage` (pollo de cámara **y huevo** de Trigotuc) | Primer nivel del sidebar |
| `/frigorifico/stock-empaque` | `StockEmpaquePage` | Frigorífico |
| `/frigorifico/ordenes-carga` | `DespachoFrigorificoPage` | Frigorífico |
| `/frigorifico/recepcion` | `RecepcionFrigorificoPage` | Frigorífico |
| `/frigorifico/recepcion-remitos` | `RecepcionRemitosPage` | Frigorífico |
| `/frigorifico/historial-accesos` | `HistorialAccesosPage` (audit log) | Frigorífico |
| `/granja/galpones` | `GranjaLotesPage` | Granja (crianza) |
| `/granja/galpones/nuevo` | `GranjaLoteNuevoPage` (ingreso pollitos) | Granja |
| `/granja/cargar-datos` | `GranjaCargaDatosPage` (datos semanales) | Granja |
| `/granja/historial` | `GranjaHistorialPage` | Granja |
| `/granja/ordenes-carga` | `OrdenCargaListPage` | Granja |
| `/granja/ordenes-carga/:id` | `OrdenCargaDetallePage` | Granja |
| `/granja/recepcion-ordenes` | `RecepcionOrdenCargaPage` | Granja |
| `/granja/ventas` | `VentasGranjaPage` | Granja |
| `/granja/remitos` | `GranjaRemitosPage` | Granja |
| `/reproductores/galpones` | `ReproductoresLotesPage` | Reproductores |
| `/reproductores/galpones/nuevo` | `ReproductorLoteNuevoPage` (ingreso de lote) | Reproductores |
| `/reproductores/datos-semanales` | `ReproductoresDatosPage` (mortandad/peso por sexo + controles del galpón) | Reproductores |
| `/reproductores/recoleccion` | `RecoleccionHuevosPage` (clasifica en 4 tipos; queda en la granja) | Reproductores |
| `/reproductores/remitos` | `RemitosHuevosPage` (envío granja → Trigotuc; cada celda lleva lo que viaja + los rotos al cargar) | Reproductores |
| `/reproductores/incubadora` | `IncubadoraPage` (incubadora + nacedora + nacimientos) | Reproductores |
| `/reproductores/plan` | `PlanPollitosPage` (almanaque mensual por DÍA DE CARGA: a nacer / vendido / engorde / **libre**; cargas lunes y jueves movibles, feriados y días sin huevo "no nacen"; vista **Almanaque** o **Lista** (días para abajo, como el Excel "Programación Pollitos"); reparto en modal; solapas **Calendario** / **Por destino** (2026-10-14: se elige cliente o granja y se le suma a mano de las cargas que vienen, `components/PlanPorDestino.jsx`; mismas reservas, sin back nuevo)) | Reproductores |
| `/reproductores/asignaciones` | → redirige a `/reproductores/plan` (página eliminada el 2026-09-20) | Reproductores |
| `/reproductores/ordenes-carga` | `OrdenCargaPollitosPage` (salida de pollitos nacidos → cliente) | Reproductores |
| `/reproductores/ventas-huevos` | `VentaHuevosPage` | Reproductores |
| `/reproductores/ventas-pollitos` | `VentaPollitosPage` | Reproductores |

Default redirect: `/` y rutas desconocidas → `/login`.

> **Baja (agosto 2026):** `/chofer` (`ChoferPage`, "Cargas Camión") se eliminó — los
> choferes no van a usar la app. Los despachos `delivery_chofer` los sigue
> manejando administración desde Órdenes de Carga, y los choferes siguen
> existiendo como usuarios para asignarlos a camiones y despachos.

### Roles (`localStorage.rolUsuario`)

`superadmin`, `admin`, `administracion_frigorifico`, `administracion_granja`, `frigorifico`, `granja`, `reproductoras`, `chofer`, `produccion` (2026-11-19: producción de la forrajería, ve solo `/forratuc/produccion`).

> El gateo por rol en el frontend es **cosmético** (oculta secciones del sidebar). La autorización real la aplica el backend con JWT + middleware. No confiar en el front para seguridad.

> ⚠️ **Desde el 2026-11-30 el menú, las rutas y los botones van por PERMISOS del
> usuario, no por rol** (`utils/permisos.js`: `tienePermiso(clave)`,
> `RUTAS_PERMISO` para `ProtectedRoute`, `entradaEmpresa`). Los tildes se
> cargan en Altas → Usuarios (`components/TablaPermisos.jsx`); el rol solo da
> los de por defecto. Lo de abajo sobre `mandaTodo` y roles describe el
> comportamiento por defecto de cada rol. Catálogo: `trigotuc_back/utils/permisos.js`.

**`admin`** (2026-09-21) es el superadmin operativo: ve y hace lo mismo que el
`superadmin` salvo **Usuarios**, **Actividad** y el botón **Resetear
proyección**. En el front eso son dos cosas:

- `Layout.jsx` define `mandaTodo = superadmin || admin` y lo usa en **todos** los
  ítems del sidebar; los únicos dos que siguen preguntando por
  `rolUsuario === "superadmin"` son **Usuarios** y **Actividad**.
- En las páginas, el mismo par se escribe inline (`["superadmin", "admin"].includes(rol)`
  o la comparación doble). `ProyeccionPage` es la única que **parte** el permiso en
  dos: `puedeEditarParametros` (superadmin + admin) y `puedeResetear` (solo
  superadmin), porque en esa barra conviven las dos clases de acción.

⚠️ Varios locals se llaman `mandaTodo` justamente porque ya **no** son "es
superadmin". Si ves un `esSuperAdmin` en el front, o es de antes o hay que mirarlo.

### Authentication Flow

1. Login con `emailUsuario` + `contraseniaUsuario` → `POST /api/usuarios/login`.
   - El rol `chofer` **no puede iniciar sesión** (403): el backend lo rechaza desde
     que se dio de baja "Cargas Camión". El login por teléfono era exclusivo de
     ellos, así que quedó sin uso.
2. En éxito se guarda en `localStorage`: `isAuthenticated`, `token`, `rolUsuario`, `emailUsuario`, `nombreUsuario`.
3. Toda llamada manda `Authorization: Bearer <token>` (helper `getAuthHeaders()` en `api.js`).
4. `ProtectedRoute` chequea `localStorage.isAuthenticated === "true"`.
5. Logout: `localStorage.clear()` → `/login`.

### Sidebar (`src/components/Layout.jsx`)

Secciones colapsables, fondo oscuro, auto-expande según la ruta activa. Visibilidad por rol.

**Multiempresa (2026-10-16)**: el menú es el de la **empresa actual**
(`utils/empresas.js`: `empresaActual(path)` — `/forratuc…` es Forratuc, las
rutas del grupo `/inicio`, `/clientes`, `/personal`, `/camiones` y Actividad
mantienen la última empresa; la avícola tiene sus prefijos explícitos en
`PREFIJOS_EMPRESA`). Altas y Actividad salen en todas. Las
empresas del usuario vienen del login (`localStorage.empresas`); con más de
una, el nombre de la empresa arriba del menú es un **selector**: se toca y se pasa a otra de un clic, directo a su pantalla de entrada (2026-10-26; antes "Cambiar empresa" iba a las tarjetas de `/inicio`). Una sesión sin `empresas` (abierta
antes del cambio) se comporta como siempre. Salida Mostrador se ve **solo en
la avícola** (2026-10-30); desde el 2026-12-20 el menú de Forratuc es Inicio, Stock, **Ventas** (desplegable: Presupuestos, Caja, Rendición pollitos, Cuentas corrientes, Cobranzas, Clientes en mora, Análisis de clientes, Rendiciones pendientes), **Compras** (desplegable: Comprobantes, Cuentas corrientes, Pagos = las solapas de Proveedores por `?solapa=`) y después Pedidos a Producción, Órdenes de carga, Reparto, Listas de precios, Productos, Planta y Producción (`MenuForratuc.jsx`; `seccionDeRuta` del Layout abre la sección; Rendiciones pendientes, que es del grupo, en Forratuc va en Ventas y no suelta).

Desde el 2026-10-26 cada empresa tiene **su componente de menú**:
`components/MenuAvicola.jsx` y `components/forratuc/MenuForratuc.jsx`, elegidos
por la tabla `MENUS` de `Layout.jsx` (título + menú). El Layout arma los ítems
del grupo (Altas, Actividad) y se los pasa como `grupo`; cada menú decide dónde
van. `ProtectedRoute` además saca a quien abre una ruta de una empresa que no
tiene (`puedeEntrarARuta` / `inicioUsuario`), así que las páginas ya **no**
chequean la empresa por su cuenta. Lo de Forratuc vive en
`pages|components|utils/forratuc/`.

> En la lista de abajo, donde dice `superadmin` leé **`superadmin` + `admin`**
> (`mandaTodo`). Las dos únicas excepciones están marcadas: **Usuarios** y
> **Actividad**, que son solo del `superadmin`.

- **Panel Principal** (`/dashboard`) — oculto para `frigorifico`, `granja`, `chofer`.
- **Altas** (colapsable) — `superadmin` / `administracion_frigorifico` / `administracion_granja`:
  - Clientes; Usuarios (solo `superadmin`); Camiones.
- **Actividad** (`/frigorifico/historial-accesos`) — solo `superadmin`.
- **Salida Mostrador** (`/frigorifico/salida-mostrador`) — ítem suelto de primer
  nivel: `superadmin` / `administracion_frigorifico` / `administracion_granja`.
- **Envío de alimento** (`/alimento/envios`) — ítem suelto de primer nivel, solo
  `superadmin` / `admin`: es el que despacha. Va antes de Reproductoras.
- **Silos** (`/alimento/silos`, 2026-09-30) vive en **Reproductoras**, después de
  Datos Semanales, y **ahí se recibe el alimento**: arriba "Por recibir" con el
  modal `RecepcionAlimentoModal`, abajo el historial de recepciones con la
  diferencia y su motivo. Lo que entra al silo es lo **pesado** en la recepción
  (también en las líneas en bolsa); con diferencia, el motivo es obligatorio.
  `AlimentoRecepcionPage` se eliminó y `/alimento/recepcion` redirige a Silos.
  Desde el 2026-10-01 también se **transfiere** alimento de un silo a otro
  (`TransferenciaModal`, botón "Transferir entre silos" o el link "transferir"
  de cada tipo), con su historial para corregir o deshacer.
- **Granja** (colapsable) — `superadmin` / `administracion_granja` / `granja`:
  - Ingreso de pollitos, Galpones, Datos Semanales (solo `superadmin`/`granja`), Órdenes de Carga (Venta) (solo `superadmin`/`administracion_granja`), Recepción de Órdenes.
- **Reproductores** (colapsable) — solo `superadmin` por ahora (hasta definir los roles del módulo):
  - Ingreso de Lote, Galpones, Datos Semanales, Recolección de Huevos, Remitos de Huevos, **Recepción de huevos** (`/reproductores/recepcion-huevos`, antes "Recepción de API"; solapas API / Consumo / Historial, se recibe escribiendo el código de envío del papel), Incubadora, **Plan de Pollitos**, **Órdenes de Carga (venta)** (pollitos), Stock de Huevos.
  - En **Remitos de Huevos** cada celda (galpón × tipo) tiene **dos** inputs
    siempre a la vista: "van" (lo que viaja) y "rotos" (los **rotos al cargar el
    camión**, `rotosCarga`). El de rotos estuvo un rato condicionado a que la
    celda tuviera algo cargado y **no servía**: el campo no existía hasta que
    hacías justo lo que no ibas a hacer si no sabías que estaba. El control de
    stock es contra la **suma** de los dos, y el total del remito de papel sigue
    siendo solo lo que viaja.
  - **Asignaciones** (`AsignacionesPollitosPage`) se **eliminó** el 2026-09-20: la
    absorbió el Plan de Pollitos. Era la misma lista de reservas pero suelta y
    sin la foto de lo que va a nacer, así que no servía para decidir.
    `/reproductores/asignaciones` redirige a `/reproductores/plan`.
  - En **Proyección** (`/proyeccion`, `ProyeccionPage`) se eliminó el mismo
    día la solapa **"Reparto nacimientos"** (con su `AsignarModal` y sus
    `FechaCard`), por la misma razón: repartía por tanda y el Plan reparte por
    carga. La página quedó con el almanaque de faena solo — sin solapas —, más
    el Excel, Parámetros y Resetear. Bajó de 1054 a ~378 líneas.
  - **Venta de Huevos** y **Venta de Pollitos** están comentadas (sidebar + rutas en
    `App.jsx`): el cliente no las va a usar por ahora. Las páginas siguen en `src/pages/`.
  - No hay ítem "Nacimientos": `IncubadoraPage` cubre todo el ciclo (tarjetas de
    incubadora y de nacedora, y solapas de historial de incubación / nacimientos).
    `/reproductores/nacimientos` quedó como redirect a `/reproductores/incubadora`.
- **Frigorífico** (colapsable) — todos menos `granja` y `chofer`:
  - Pedidos a Granja, Faenar, Stock, Órdenes de Carga (Venta), Recepción de Órdenes, Envío Cámara, Stock Empaque (solo `superadmin` / `administracion_frigorifico`). Decomisados está comentado.
- ~~**Chofer** (`/chofer`, "Cargas Camión")~~ — dado de baja (agosto 2026).

### API Service (`src/services/api.js`)

Todas las funciones siguen el patrón `apiMethod(endpoint, data?)`, usan `getAuthHeaders()` y `handleResponse()` (lanza error en respuestas no-OK; en 401 limpia sesión).

Secciones: `USUARIOS`, `CLIENTES`, `LOTES (FAENA)`, `ENVÍOS CÁMARA`, `DESPACHOS FRIGORIFICO`, `AUDIT LOG`, `ÓRDENES DE RETIRO` (solo `obtenerOrdenesRetiro`, legacy — la usa el KPI del Dashboard), `DECOMISADOS`, `CAMIONES`, `GRANJA (CRIANZA)`, `PEDIDOS INGRESO POLLITOS`, `VENTAS GRANJA (GORDOS)`, `ÓRDENES DE CARGA`, `REMITOS GRANJA`, `STOCK EMPAQUE`, `PUSH NOTIFICATIONS`.

### Components

| File | Purpose |
|------|---------|
| `Layout.jsx` | Sidebar + header wrapper |
| `ProtectedRoute.jsx` | Guard de auth (chequea `localStorage`) |
| `CalibreTable.jsx` | Tabla reutilizable de carga por calibre. Props: `lineas`, `onChange`, `showTotals`, `showPrecio` |
| `SelectDropdown.jsx` | Dropdown custom (usado por `CalibreTable`) |
| `Pagination.jsx` | Paginación genérica |
| `Footer.jsx` | Footer (login + algunas páginas) |
| `CamaraOrigen.jsx` | `BadgeCamara`, `FranjaCamara` ("SALE DE …") y `FiltroCamara`. El color de cada cámara (azul Cañete, naranja Trigotuc) vive solo en `utils/camaras.js`, para que el personal no cargue una orden de la cámara equivocada |

### Hooks / Utils

- `hooks/usePushNotification.js` — suscripción a push (VAPID); expone `estado`, `activar`, `rolHabilitado`.
- `utils/dateUtils.js`, `utils/numeroALetras.js`, `utils/whatsappUtils.js`.

### Styling

- Bootstrap 5 + Bootstrap Icons.
- CSS custom en `src/css/` (`DashboardPage.css`, `Login.css`, `Tablas.css`, `ComprobantePago.css`).
- Patrón responsive: cards en mobile (`d-md-none`) / tablas en desktop (`d-none d-md-block`).
- `Intl.NumberFormat('es-AR', { style: 'currency', currency: 'ARS' })` para montos.
- SweetAlert2 para modales/confirmaciones; `xlsx` para export Excel.
- PWA: `public/manifest.json` + `public/sw.js`.

### Salida de Mostrador (`SalidaMostradorPage`)

Desde el 2026-09-21 saca **dos stocks distintos** en una sola operación:

- **Pollo** (entero por calibre + trozado) de la cámara Trigotuc, que viene de
  `obtenerStockCamaraMostrador()` (`/ventas-mostrador/stock-camara`, el mismo resumen que `/lotes/resumen`, que es solo de la avícola).
- **Huevo** de `stockHuevo` —el que ya llegó a Trigotuc por remito—, que viene de
  `obtenerStockHuevosMostrador()`, su propio endpoint. Se carga en **maples** y
  la pantalla muestra a cuántos huevos equivale.

- **Pollitos** (2026-10-10), por unidad, de un stock **propio** del mostrador
  que viene de `obtenerStockPollitosMostrador()`. Ese stock lo arma
  Reproductoras con envíos, desde **Órdenes de Carga (venta)** de pollitos
  (`components/EnviosPollitosMostrador.jsx`).

Los tres se piden en paralelo, y huevos y pollitos con `.catch(() => null)`: si
fallan, el mostrador tiene que poder vender pollo igual.

El historial de la cámara (`GranjaDashboardPage`) lista solo las líneas
`entero` / `trozado` de cada movimiento (`esLineaDeCamara`): el huevo y los
pollitos de una salida de mostrador no son stock de cámara.

Solo aparecen los tipos **vendibles con stock**; el API incubable no se lista, y
el backend lo rechaza aunque se lo mande a mano.

Desde el 2026-09-30 está en el **primer nivel** del sidebar, antes de "Envío de
alimento" y de Reproductoras: es de mostrador, no del frigorífico. La **ruta** no
cambió (`/frigorifico/salida-mostrador`), y `seccionDeRuta()` la excluye para que
no abra la sección Frigorífico.

### Cuentas, cajas y rendiciones (diciembre 2026)

- **Cuentas corrientes unificadas** (`CuentasCorrientesGrupoPage`, desde el 12/12): la
  abre el ítem "Cuentas corrientes" de cada empresa (`/avicola/…` y
  `/forratuc/cuentas-corrientes`). Filtros por empresa y por **rubro** (pollitos, pollo
  eviscerado, forratuc). Convención de signos **solo a la vista** (el back manda saldo =
  debe − haber, deuda positiva):
  - Saldo: deuda en **negativo** y rojo, a favor en positivo y verde (`vista()`).
  - Desde el 18/12 (pedido del cliente): la columna **Debe** muestra los **cobros**
    ("+", verde) y **Haber** lo que el cliente **debe** ("−", rojo). Helpers
    `debeVista` / `haberVista` / `conSigno` en `utils/forratuc/imprimirCuentaForratuc.js`,
    los mismos en pantalla, resumen impreso y Excel.
  - Con un rubro elegido, debe, haber y saldo corrido son la parte de ese rubro
    (`m.porRubro` del back); lo "a cuenta" sin imputar no es de ningún rubro.
- **Caja por usuario** de Forratuc (`/forratuc/caja`) y **Rendición de pollitos**
  (`/forratuc/rendicion-pollitos`, `RendicionPollitosPage`, reutiliza `CajaPorUsuarioPage`).
- **Rendiciones pendientes** (`/rendiciones`, `RendicionesPendientesPage`, 18/12): ruta
  del grupo, ítem junto a Actividad (permiso `rendiciones`). Cada usuario ve su deuda;
  el superadmin (o `rendiciones.todas`) la de todos y salda los faltantes de caja.
- **Remitos de huevos con faltante** (`RemitosHuevosPage`, 18/12): se puede emitir con
  más huevos que los recolectados cargados; confirma con un aviso, muestra "faltan N
  (24 hs)" y, con un faltante vencido, bloquea "Nuevo remito". El stock se pide con
  `obtenerStockGranja({ conPostura: true })`.
- **Consultas periódicas**: con `cadaTanto(fn, ms)` (`utils/sondeo.js`), que consulta
  solo con la pestaña a la vista (alerta de conexiones de Atlas, 18/12). No usar
  `setInterval` suelto para pedir datos.
- **Errores del back con datos**: `handleResponse` pasa campos extra del error (ej.
  `codigo: "lista_avicola_cambio"` + `listaPrecioAvicola` al emitir un presupuesto).

## Important Notes

- `DashboarPage.jsx` — typo en el nombre, **no renombrar** (rompería imports).
- `._id` siempre, nunca `.id` para documentos MongoDB.
- Las pantallas se cargan con **`lazyConRecarga`** (`utils/recargaPorDeploy.js`), no con
  `lazy` a secas: si una pestaña abierta antes de un deploy pide un archivo viejo, recarga
  una vez sola (también por el evento `vite:preloadError` en `main.jsx`). Una pantalla
  nueva en `App.jsx` va igual. `vercel.json` no reescribe `/assets/` (404 real).
- Las funciones de impresión arman HTML con `document.write`. Interpolar SIEMPRE
  los datos de texto del usuario (razón social, observaciones, etc.) con
  `escapeHtml()` de `utils/escapeHtml.js` para evitar XSS.

## Notas de seguridad (riesgos aceptados)

- `xlsx` (SheetJS) tiene vulnerabilidades sin fix en npm (prototype pollution /
  ReDoS). Se acepta el riesgo porque solo se usa para **exportar** (escribir
  Excel), nunca para parsear archivos subidos por el usuario, que es el único
  vector explotable. Si en el futuro se importan archivos `.xlsx` de usuarios,
  reemplazar por `exceljs` o migrar a la versión parcheada del CDN de SheetJS.

## Environment Variables

```
VITE_API_URL=http://localhost:4000/api
VITE_BACKEND_URL=https://trigotuc-back.vercel.app
```
