import React, { useEffect, useState } from "react";
import { obtenerSolicitudesEdicionForratuc, obtenerAutorizacionesForratuc } from "../../services/api";
import { tienePermiso } from "../../utils/permisos";
import { cadaTanto } from "../../utils/sondeo";

// Menú de Forratuc (local de venta al público, en desarrollo). Orden pedido por
// el usuario (2026-10-30): inicio, stock, ventas (presupuestos), cierre de caja,
// cuentas corrientes, pagos y listas de precios. La Salida de stock suelta se
// sacó de acá: sigue en la avícola (Salida Mostrador). Lo elige `Layout` según
// la empresa actual; `grupo` son los ítems del grupo (Altas, Actividad), que
// salen en todas las empresas.
// Menú acomodado el 2026-12-20 (pedido del usuario): Stock suelto, después dos
// secciones desplegables — VENTAS y COMPRAS — y abajo lo demás. "Compras" son las
// tres solapas de Proveedores (?solapa=). Rendiciones pendientes (del grupo) va
// dentro de Ventas en Forratuc; en la Avícola sigue suelta (Layout).
const ARRIBA = [
  { ruta: "/forratuc/stock", icono: "bi-boxes", texto: "Stock", permiso: "forratuc.stock" },
];
const VENTAS = [
  { ruta: "/forratuc/mostrador", icono: "bi-receipt", texto: "Presupuestos", permiso: "forratuc.presupuestos" },
  { ruta: "/forratuc/caja", icono: "bi-cash-stack", texto: "Caja", permiso: "forratuc.caja" },
  // Rendición de pollitos (2026-12-17): otra caja, la de lo que se cobra al entregar pollitos.
  { ruta: "/forratuc/rendicion-pollitos", icono: "bi-egg-fried", texto: "Rendición pollitos", permiso: "forratuc.rendicion-pollitos" },
  // Cuentas corrientes: desde el 12/12 abre la pantalla UNIFICADA (Avícola + Forratuc).
  { ruta: "/forratuc/cuentas-corrientes", icono: "bi-journal-text", texto: "Cuentas corrientes", permiso: "forratuc.cuentas-corrientes" },
  // "Pagos" pasó a llamarse Cobranza el 2026-12-04 (observación del cliente).
  { ruta: "/forratuc/cobranza", icono: "bi-cash-coin", texto: "Cobranzas", permiso: "forratuc.pagos" },
  // Clientes en mora y análisis de clientes (2026-12-04, en desarrollo: solo superadmin).
  { ruta: "/forratuc/mora", icono: "bi-exclamation-octagon", texto: "Clientes en mora", permiso: "forratuc.mora" },
  { ruta: "/forratuc/clientes", icono: "bi-people", texto: "Análisis de clientes", permiso: "forratuc.analisis-clientes" },
  // Rendiciones pendientes (18/12, del grupo).
  { ruta: "/rendiciones", icono: "bi-clipboard-check", texto: "Rendiciones pendientes", permiso: "rendiciones" },
];
// Proveedores (2026-12-14, en desarrollo: solo superadmin): una pantalla con tres solapas.
const COMPRAS = [
  { ruta: "/forratuc/proveedores", solapa: "comprobantes", icono: "bi-file-earmark-text", texto: "Comprobantes", permiso: "forratuc.proveedores" },
  { ruta: "/forratuc/proveedores", solapa: "cuenta", icono: "bi-journal-text", texto: "Cuentas corrientes", permiso: "forratuc.proveedores" },
  { ruta: "/forratuc/proveedores", solapa: "pagos", icono: "bi-wallet2", texto: "Pagos", permiso: "forratuc.proveedores" },
];
const ABAJO = [
  // Pedidos a Producción (2026-11-20): pedir, recibir (ahí se mueve el stock). Liberado al admin el 20/11.
  { ruta: "/forratuc/pedidos-produccion", icono: "bi-cart-check", texto: "Pedidos a Producción", permiso: "forratuc.pedidos-produccion" },
  // Órdenes de carga (2026-11-30, en desarrollo: solo superadmin).
  { ruta: "/forratuc/ordenes-carga", icono: "bi-truck", texto: "Órdenes de carga", permiso: "forratuc.ordenes-carga" },
  // Reparto en camión (2026-12-06, liberado el 14/12).
  { ruta: "/forratuc/repartos", icono: "bi-signpost-split", texto: "Reparto en camión", permiso: "forratuc.repartos" },
  { ruta: "/forratuc/listas-precios", icono: "bi-tags", texto: "Listas de precios", permiso: "forratuc.listas-precios" },
  { ruta: "/forratuc/productos", icono: "bi-upc", texto: "Productos", permiso: "forratuc.productos" },
  // Planta de alimento (2026-11-04): materia prima, fórmulas, elaboración y envíos.
  // Liberada al admin el 2026-12-04 (por permiso).
  { ruta: "/forratuc/planta", icono: "bi-gear-wide-connected", texto: "Planta de alimento", permiso: "forratuc.planta" },
  // Producción de la forrajería (2026-11-19): depósito, pedidos, planillas, repartos.
  { ruta: "/forratuc/produccion", icono: "bi-building-gear", texto: "Producción", permiso: "forratuc.produccion" },
];


const MenuForratuc = ({ ctx, grupo }) => {
  const { navigate, location, isActive, seccionAbierta, toggleSeccion } = ctx;
  // Pedidos de edición de presupuestos esperando al superadmin (2026-11-12):
  // el número al lado de "Presupuestos", por si no tiene las notificaciones prendidas.
  const esSuperadmin = localStorage.getItem("rolUsuario") === "superadmin";
  const [pedidos, setPedidos] = useState(0);
  // Pedidos de autorización (2026-12-04): ventas bloqueadas y cobros con fecha vieja.
  const [autorizaciones, setAutorizaciones] = useState({});
  useEffect(() => {
    if (!esSuperadmin) return undefined;
    let vigente = true;
    const leer = () => {
      obtenerSolicitudesEdicionForratuc("pendiente")
        .then((l) => vigente && setPedidos(Array.isArray(l) ? l.length : 0))
        .catch(() => {});
      obtenerAutorizacionesForratuc("pendiente")
        .then((l) => {
          if (!vigente || !Array.isArray(l)) return;
          const n = {};
          for (const a of l) n[a.tipo] = (n[a.tipo] || 0) + 1;
          setAutorizaciones(n);
        })
        .catch(() => {});
    };
    leer();
    const parar = cadaTanto(leer, 60000);
    return () => { vigente = false; parar(); };
  }, [esSuperadmin, location.pathname]);
  // Desde el 2026-11-30 cada ítem sale por su permiso (utils/permisos.js): el
  // rol de producción ve solo Producción porque es lo único que tiene tildado.
  const solapaActual = new URLSearchParams(location.search).get("solapa") || "cuenta";
  const activo = (it) => (it.solapa ? location.pathname === it.ruta && solapaActual === it.solapa : isActive(it.ruta));
  const contador = (it) => {
    if (it.ruta === "/forratuc/mostrador" && pedidos + (autorizaciones.venta_bloqueada || 0) > 0)
      return [pedidos + (autorizaciones.venta_bloqueada || 0), "Pedidos de edición o de autorización"];
    if (it.ruta === "/forratuc/cobranza" && autorizaciones.cobro_fecha_anterior > 0)
      return [autorizaciones.cobro_fecha_anterior, "Cobros con fecha anterior para autorizar"];
    return null;
  };
  const destino = (it) => (it.solapa ? `${it.ruta}?solapa=${it.solapa}` : it.ruta);
  // Funciones que devuelven JSX (no componentes): así no se rearman en cada render.
  const item = (it, sub = false) => {
    const c = contador(it);
    return (
      <a
        key={destino(it)}
        href="#"
        className={`nav-link d-flex align-items-center gap-2 rounded ${sub ? "mb-1" : "mb-2"} ${activo(it) ? "text-white" : "text-white-50"}`}
        onClick={(e) => { e.preventDefault(); navigate(destino(it)); }}
      >
        <i className={`bi ${it.icono}${sub ? "" : " fs-5"}`}></i>
        <span>{it.texto}</span>
        {c && <span className="badge rounded-pill bg-warning text-dark ms-auto" title={c[1]}>{c[0]}</span>}
      </a>
    );
  };
  const seccion = (clave, icono, texto, items) => {
    const visibles = items.filter((it) => tienePermiso(it.permiso));
    if (visibles.length === 0) return null;
    const pendientes = visibles.reduce((a, it) => a + (contador(it)?.[0] || 0), 0);
    return (
      <div className="nav-section mb-2">
        <a
          href="#"
          className="nav-link text-white-50 d-flex align-items-center justify-content-between rounded"
          onClick={(e) => { e.preventDefault(); toggleSeccion(clave); }}
        >
          <div className="d-flex align-items-center gap-2">
            <i className={`bi ${icono} fs-5`}></i>
            <span>{texto}</span>
            {seccionAbierta !== clave && pendientes > 0 && <span className="badge rounded-pill bg-warning text-dark">{pendientes}</span>}
          </div>
          <i className={`bi bi-chevron-${seccionAbierta === clave ? "down" : "right"}`}></i>
        </a>
        {seccionAbierta === clave && <div className="ps-4 mt-2">{visibles.map((it) => item(it, true))}</div>}
      </div>
    );
  };

  return (
    <>
          {tienePermiso("forratuc.inicio") && (
          <a
            href="#"
            className={`nav-link d-flex align-items-center gap-2 mb-2 rounded ${
              location.pathname === "/forratuc" ? "text-white" : "text-white-50"
            }`}
            onClick={(e) => { e.preventDefault(); navigate("/forratuc"); }}
          >
            <i className="bi bi-house-door fs-5"></i>
            <span>Inicio</span>
          </a>
          )}
          {ARRIBA.filter((it) => tienePermiso(it.permiso)).map((it) => item(it))}
          {seccion("ventas", "bi-cart3", "Ventas", VENTAS)}
          {seccion("compras", "bi-bag", "Compras", COMPRAS)}
          {ABAJO.filter((it) => tienePermiso(it.permiso)).map((it) => item(it))}

      {grupo}
    </>
  );
};

export default MenuForratuc;
