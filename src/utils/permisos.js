/**
 * Permisos por usuario (2026-11-30). El catálogo vive en el back
 * (`trigotuc_back/utils/permisos.js`); acá solo se leen los tildes del usuario
 * logueado (`localStorage.permisos`, del login y de `GET /usuarios/mis-permisos`)
 * para el menú, las rutas y los botones. ⚠️ El corte de verdad es del back: esto
 * es para no mostrar lo que va a dar 403.
 *
 * Si se agrega una pantalla: su ruta en RUTAS_PERMISO (y su ítem del menú con
 * `tienePermiso`), con la misma clave que el back.
 */
import { obtenerEmpresasUsuario } from "./empresas";

const API_URL = import.meta.env.VITE_API_URL;
export const EVENTO_PERMISOS = "permisos-cambiaron";

const rol = () => localStorage.getItem("rolUsuario");
export const esSuperadmin = () => rol() === "superadmin";

// null = todavía no se leyeron (sesión abierta antes del cambio): el Layout los pide.
export const permisosGuardados = () => {
  try {
    const v = JSON.parse(localStorage.getItem("permisos") || "null");
    return Array.isArray(v) ? v : null;
  } catch {
    return null;
  }
};

export const guardarPermisos = (lista) => {
  try {
    localStorage.setItem("permisos", JSON.stringify(Array.isArray(lista) ? lista : []));
    localStorage.setItem("permisosLeidos", String(Date.now()));
  } catch { /* sin storage */ }
  window.dispatchEvent(new Event(EVENTO_PERMISOS));
};

/** Si el usuario tiene CUALQUIERA de las claves. El superadmin, todo. */
export const tienePermiso = (...claves) => {
  if (esSuperadmin()) return true;
  const mios = permisosGuardados();
  return !!mios && claves.some((c) => mios.includes(c));
};

/**
 * Relee los permisos del server (un cambio del superadmin vale sin volver a
 * entrar). No más de una vez por minuto, salvo `forzar`.
 */
export const refrescarPermisos = async ({ forzar = false } = {}) => {
  const ultima = Number(localStorage.getItem("permisosLeidos") || 0);
  if (!forzar && permisosGuardados() && Date.now() - ultima < 60000) return;
  const token = localStorage.getItem("token");
  if (!token) return;
  try {
    const res = await fetch(`${API_URL}/usuarios/mis-permisos`, { headers: { Authorization: `Bearer ${token}` } });
    if (!res.ok) return;
    const data = await res.json();
    guardarPermisos(data.permisos);
  } catch { /* sin red: quedan los que había */ }
};

// Qué permiso pide cada ruta. `exacta`: solo esa ruta, no las de abajo.
// "superadmin" = fuera del catálogo, solo el superadmin.
const RUTAS_PERMISO = [
  { ruta: "/dashboard", claves: ["avicola.panel"] },
  { ruta: "/proyeccion", claves: ["avicola.proyeccion"] },
  { ruta: "/frigorifico/salida-mostrador", claves: ["avicola.salida-mostrador"] },
  { ruta: "/avicola/productos", claves: ["avicola.productos"] },
  { ruta: "/avicola/cuentas-corrientes", claves: ["avicola.cuentas-corrientes"] },
  { ruta: "/avicola/cobranza", claves: ["avicola.cobranza"] },
  { ruta: "/avicola/proveedores", claves: ["avicola.proveedores"] },
  { ruta: "/forratuc/proveedores", claves: ["forratuc.proveedores"] },
  { ruta: "/avicola/listas-precios", claves: ["avicola.listas-precios"] },
  { ruta: "/alimento/envios", claves: ["alimento.envios"] },
  { ruta: "/alimento/silos", claves: ["alimento.silos"] },
  { ruta: "/reproductores/galpones/nuevo", claves: ["repro.ingreso-plantel"] },
  { ruta: "/reproductores/galpones", claves: ["repro.galpones"] },
  { ruta: "/reproductores/datos-semanales", claves: ["repro.datos-semanales"] },
  { ruta: "/reproductores/recoleccion", claves: ["repro.recoleccion"] },
  { ruta: "/reproductores/remitos", claves: ["repro.remitos"] },
  { ruta: "/reproductores/recepcion-huevos", claves: ["repro.recepcion-huevos"] },
  { ruta: "/reproductores/incubadora", claves: ["repro.incubadora"] },
  { ruta: "/reproductores/plan", claves: ["repro.plan"] },
  { ruta: "/reproductores/ordenes-carga", claves: ["repro.ordenes-carga"] },
  { ruta: "/reproductores/stock-huevos", claves: ["repro.stock-huevos"] },
  { ruta: "/reproductores/ventas-huevos", claves: ["repro.stock-huevos"] },
  { ruta: "/reproductores/ventas-pollitos", claves: ["repro.ordenes-carga"] },
  { ruta: "/granja/galpones/nuevo", claves: ["granja.ingreso-pollitos"] },
  { ruta: "/granja/historial", claves: ["granja.ingreso-pollitos"] },
  { ruta: "/granja/galpones", claves: ["granja.galpones"] },
  { ruta: "/granja/movimientos", claves: ["granja.movimientos"] },
  { ruta: "/granja/cargar-datos", claves: ["granja.datos-semanales"] },
  { ruta: "/granja/silos", claves: ["granja.silos"] },
  { ruta: "/granja/ordenes-carga", claves: ["granja.ordenes-carga"] },
  { ruta: "/granja/recepcion-ordenes", claves: ["granja.recepcion-ordenes"] },
  { ruta: "/granja/ventas", claves: ["granja.ordenes-carga"] },
  { ruta: "/granja/remitos", claves: ["granja.ordenes-carga"] },
  { ruta: "/frigorifico/pedidos-granja", claves: ["frigo.pedidos-granja"] },
  { ruta: "/frigorifico/lotes", claves: ["frigo.faena"] },
  { ruta: "/frigorifico/ordenes-carga", claves: ["frigo.ordenes-carga"] },
  { ruta: "/frigorifico/recepcion-camara", claves: ["frigo.recepcion-camara"] },
  { ruta: "/frigorifico/recepcion-remitos", claves: ["frigo.faena"] },
  { ruta: "/frigorifico/recepcion", claves: ["frigo.recepcion-ordenes"] },
  { ruta: "/frigorifico/envios", claves: ["frigo.envio-camara"] },
  { ruta: "/frigorifico/stock-empaque", claves: ["frigo.stock-empaque"] },
  { ruta: "/frigorifico/decomisados", claves: ["frigo.faena"] },
  { ruta: "/frigorifico/historial-accesos", claves: ["superadmin"] },
  { ruta: "/frigorifico", claves: ["frigo.stock"], exacta: true },
  { ruta: "/forratuc/mostrador", claves: ["forratuc.presupuestos"] },
  { ruta: "/forratuc/salidas", claves: ["forratuc.presupuestos"] },
  { ruta: "/forratuc/cuentas-corrientes", claves: ["forratuc.cuentas-corrientes"] },
  { ruta: "/forratuc/pagos", claves: ["forratuc.pagos"] },
  { ruta: "/forratuc/cobranza", claves: ["forratuc.pagos"] },
  { ruta: "/forratuc/mora", claves: ["forratuc.mora"] },
  { ruta: "/forratuc/clientes", claves: ["forratuc.analisis-clientes"] },
  { ruta: "/forratuc/productos", claves: ["forratuc.productos"] },
  { ruta: "/forratuc/planta", claves: ["forratuc.planta"] },
  { ruta: "/forratuc/stock", claves: ["forratuc.stock"] },
  { ruta: "/forratuc/produccion", claves: ["forratuc.produccion"] },
  { ruta: "/forratuc/pedidos-produccion", claves: ["forratuc.pedidos-produccion"] },
  { ruta: "/forratuc/ordenes-carga", claves: ["forratuc.ordenes-carga"] },
  { ruta: "/forratuc/repartos", claves: ["forratuc.repartos"] },
  { ruta: "/forratuc/listas-precios", claves: ["forratuc.listas-precios"] },
  { ruta: "/forratuc/caja", claves: ["forratuc.caja"] },
  { ruta: "/forratuc/rendicion-pollitos", claves: ["forratuc.rendicion-pollitos"] },
  { ruta: "/forratuc", claves: ["forratuc.inicio"], exacta: true },
  { ruta: "/clientes", claves: ["altas.clientes"] },
  { ruta: "/proveedores", claves: ["altas.proveedores"] },
  { ruta: "/camiones", claves: ["altas.camiones"] },
  { ruta: "/rendiciones", claves: ["rendiciones"] },
  { ruta: "/personal", claves: ["superadmin"] },
];

const empiezaCon = (path, r) => path === r || path.startsWith(`${r}/`);

// La regla de una ruta: la más específica que la cubre. null = no pide permiso.
const reglaDe = (path) =>
  RUTAS_PERMISO.filter((x) => (x.exacta ? path === x.ruta : empiezaCon(path, x.ruta)))
    .sort((a, b) => b.ruta.length - a.ruta.length)[0] || null;

const cumple = (regla) =>
  !regla || (regla.claves.includes("superadmin") ? esSuperadmin() : tienePermiso(...regla.claves));

/** Si puede abrir esa ruta. Sin permisos leídos todavía, sí (el back corta igual). */
export const puedeAbrirRuta = (path) => (permisosGuardados() === null && !esSuperadmin()) || cumple(reglaDe(path));

// Pantalla de entrada de cada empresa: la primera que tenga, en este orden (el de
// siempre por rol: panel, frigorífico, granja, reproductoras; y después el resto).
const ENTRADAS = {
  avicola: ["/dashboard", "/frigorifico/pedidos-granja", "/granja/galpones", "/reproductores/galpones", "/frigorifico",
    ...RUTAS_PERMISO.map((x) => x.ruta).filter((r) => /^\/(proyeccion|frigorifico\/|granja\/|reproductores\/|alimento\/|avicola\/)/.test(r))],
  forratuc: ["/forratuc", "/forratuc/mostrador", "/forratuc/produccion",
    ...RUTAS_PERMISO.map((x) => x.ruta).filter((r) => r.startsWith("/forratuc/"))],
};

/** Adónde entra en una empresa. Sin ninguna pantalla de esa empresa: "/sin-permisos". */
export const entradaEmpresa = (clave) => {
  const lista = ENTRADAS[clave] || ENTRADAS.avicola;
  if (permisosGuardados() === null && !esSuperadmin()) return lista[0];
  return lista.find((r) => cumple(reglaDe(r))) || "/sin-permisos";
};

/** Adónde mandar a quien cayó en una ruta que no puede abrir. */
export const entradaUsuario = () => {
  const empresas = obtenerEmpresasUsuario().map((e) => e.clave);
  if (empresas.length > 1) return "/inicio";
  return entradaEmpresa(empresas[0] || "avicola");
};
