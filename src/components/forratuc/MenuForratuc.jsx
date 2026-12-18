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
const ITEMS = [
  { ruta: "/forratuc/stock", icono: "bi-boxes", texto: "Stock", permiso: "forratuc.stock" },
  { ruta: "/forratuc/mostrador", icono: "bi-receipt", texto: "Presupuestos", permiso: "forratuc.presupuestos" },
  { ruta: "/forratuc/caja", icono: "bi-cash-stack", texto: "Caja", permiso: "forratuc.caja" },
  // Rendición de pollitos (2026-12-17): otra caja, la de lo que se cobra al entregar pollitos.
  { ruta: "/forratuc/rendicion-pollitos", icono: "bi-egg-fried", texto: "Rendición de pollitos", permiso: "forratuc.rendicion-pollitos" },
  // Pedidos a Producción (2026-11-20): pedir, recibir (ahí se mueve el stock). Liberado al admin el 20/11.
  { ruta: "/forratuc/pedidos-produccion", icono: "bi-cart-check", texto: "Pedidos a Producción", permiso: "forratuc.pedidos-produccion" },
  // Órdenes de carga de alimento (2026-11-30, en desarrollo: solo superadmin).
  { ruta: "/forratuc/ordenes-carga", icono: "bi-truck", texto: "Órdenes de carga", permiso: "forratuc.ordenes-carga" },
  // Reparto en camión (2026-12-06, en desarrollo: solo superadmin).
  { ruta: "/forratuc/repartos", icono: "bi-signpost-split", texto: "Reparto en camión", permiso: "forratuc.repartos" },
  // Cuentas corrientes: desde el 12/12 abre la pantalla UNIFICADA (Avícola + Forratuc).
  { ruta: "/forratuc/cuentas-corrientes", icono: "bi-journal-text", texto: "Cuentas corrientes", permiso: "forratuc.cuentas-corrientes" },
  // "Pagos" pasó a llamarse Cobranza el 2026-12-04 (observación del cliente).
  { ruta: "/forratuc/cobranza", icono: "bi-cash-coin", texto: "Cobranza", permiso: "forratuc.pagos" },
  // Proveedores (2026-12-14, en desarrollo: solo superadmin): cuenta corriente, comprobantes y pagos.
  { ruta: "/forratuc/proveedores", icono: "bi-shop", texto: "Proveedores", permiso: "forratuc.proveedores" },
  // Clientes en mora y análisis de clientes (2026-12-04, en desarrollo: solo superadmin).
  { ruta: "/forratuc/mora", icono: "bi-exclamation-octagon", texto: "Clientes en mora", permiso: "forratuc.mora" },
  { ruta: "/forratuc/clientes", icono: "bi-people", texto: "Análisis de clientes", permiso: "forratuc.analisis-clientes" },
  { ruta: "/forratuc/listas-precios", icono: "bi-tags", texto: "Listas de precios", permiso: "forratuc.listas-precios" },
  { ruta: "/forratuc/productos", icono: "bi-upc", texto: "Productos", permiso: "forratuc.productos" },
  // Planta de alimento (2026-11-04): materia prima, fórmulas, elaboración y envíos.
  // Liberada al admin el 2026-12-04 (por permiso).
  { ruta: "/forratuc/planta", icono: "bi-gear-wide-connected", texto: "Planta de alimento", permiso: "forratuc.planta" },
  // Producción de la forrajería (2026-11-19, en desarrollo): depósito, órdenes
  // de carga y dosificación. La ven el superadmin y el rol `produccion`.
  { ruta: "/forratuc/produccion", icono: "bi-building-gear", texto: "Producción", permiso: "forratuc.produccion" },
];

const MenuForratuc = ({ ctx, grupo }) => {
  const { navigate, location, isActive } = ctx;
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
          {ITEMS.filter((it) => tienePermiso(it.permiso)).map((it) => (
            <a
              key={it.ruta}
              href="#"
              className={`nav-link d-flex align-items-center gap-2 mb-2 rounded ${
                isActive(it.ruta) ? "text-white" : "text-white-50"
              }`}
              onClick={(e) => { e.preventDefault(); navigate(it.ruta); }}
            >
              <i className={`bi ${it.icono} fs-5`}></i>
              <span>{it.texto}</span>
              {it.ruta === "/forratuc/mostrador" && pedidos + (autorizaciones.venta_bloqueada || 0) > 0 && (
                <span className="badge rounded-pill bg-warning text-dark ms-auto" title="Pedidos de edición o de autorización">
                  {pedidos + (autorizaciones.venta_bloqueada || 0)}
                </span>
              )}
              {it.ruta === "/forratuc/cobranza" && autorizaciones.cobro_fecha_anterior > 0 && (
                <span className="badge rounded-pill bg-warning text-dark ms-auto" title="Cobros con fecha anterior para autorizar">
                  {autorizaciones.cobro_fecha_anterior}
                </span>
              )}
            </a>
          ))}

      {grupo}
    </>
  );
};

export default MenuForratuc;
