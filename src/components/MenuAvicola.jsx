import React from "react";
import { tienePermiso } from "../utils/permisos";

// Menú de Trigotuc Avícola: Panel, Proyección, Salida Mostrador, Envío de
// alimento y las secciones Reproductoras, Granja y Frigorífico. Lo elige
// `Layout` según la empresa actual; `grupo` son los ítems del grupo (Altas,
// Actividad), que van entre Proyección y Salida Mostrador.
const MenuAvicola = ({ ctx, grupo }) => {
  const { navigate, location, isActive, seccionAbierta, toggleSeccion } = ctx;
  return (
    <>
      {tienePermiso("avicola.panel") && (
        <a
          href="#"
          className={`nav-link d-flex align-items-center gap-2 mb-2 rounded ${
            isActive("/dashboard") ? "text-white" : "text-white-50"
          }`}
          onClick={(e) => {
            e.preventDefault();
            navigate("/dashboard");
          }}
        >
          <i className="bi bi-house-door fs-5"></i>
          <span>Panel Principal</span>
        </a>
      )}

      {/* Proyección: cruce de los nacimientos contra los galpones de
          engorde. Vive en la raíz porque toca Reproductores y Granja. */}
      {tienePermiso("avicola.proyeccion") && (
        <a
          href="#"
          className={`nav-link d-flex align-items-center gap-2 mb-2 rounded ${
            isActive("/proyeccion") ? "text-white" : "text-white-50"
          }`}
          onClick={(e) => {
            e.preventDefault();
            navigate("/proyeccion");
          }}
        >
          <i className="bi bi-graph-up-arrow fs-5"></i>
          <span>Proyección</span>
        </a>
      )}

      {grupo}

      {/* Salida Mostrador — al primer nivel (2026-09-30): saca pollo de la
          cámara Trigotuc y huevo, así que no es del frigorífico. La ruta
          sigue siendo /frigorifico/salida-mostrador para no romper enlaces.
          Desde el 2026-10-30 (pedido del usuario) vive solo acá, también para
          quien tiene Forratuc: Forratuc vende con presupuestos.
          ⚠️ COMENTADO el 2026-12-04 (pedido del usuario): el pollo ya lo vende
          Forratuc por presupuesto (que descuenta la cámara solo); cargarlo
          además acá lo descontaba dos veces. La ruta y la página siguen. Para
          volver a mostrarlo, descomentar este bloque. */}
      {/* {tienePermiso("avicola.salida-mostrador") && (
        <a
          href="#"
          className={`nav-link d-flex align-items-center gap-2 mb-2 rounded ${
            isActive("/frigorifico/salida-mostrador") ? "text-white" : "text-white-50"
          }`}
          onClick={(e) => { e.preventDefault(); navigate("/frigorifico/salida-mostrador"); }}
        >
          <i className="bi bi-shop fs-5"></i>
          <span>Salida Mostrador</span>
        </a>
      )} */}

      {/* Productos (2026-11-04): los de la avícola (pollo, trozado, huevo,
          pollitos), que vende Forratuc. Los administra la avícola. ⚠️ Solo
          superadmin mientras se define con el cliente (el back también). */}
      {tienePermiso("avicola.productos") && (
        <a
          href="#"
          className={`nav-link d-flex align-items-center gap-2 mb-2 rounded ${
            isActive("/avicola/productos") ? "text-white" : "text-white-50"
          }`}
          onClick={(e) => { e.preventDefault(); navigate("/avicola/productos"); }}
        >
          <i className="bi bi-upc fs-5"></i>
          <span>Productos</span>
        </a>
      )}

      {/* Listas de precios (2026-12-08): pollo, trozado, huevo y pollitos. Hasta
          ese día estaban en las listas de Forratuc. */}
      {tienePermiso("avicola.listas-precios") && (
        <a
          href="#"
          className={`nav-link d-flex align-items-center gap-2 mb-2 rounded ${
            isActive("/avicola/listas-precios") ? "text-white" : "text-white-50"
          }`}
          onClick={(e) => { e.preventDefault(); navigate("/avicola/listas-precios"); }}
        >
          <i className="bi bi-tags fs-5"></i>
          <span>Listas de precios</span>
        </a>
      )}

      {/* Cuentas corrientes: desde el 12/12 abre la pantalla UNIFICADA (Avícola +
          Forratuc). Sale a quien tenga tildada la cuenta de la Avícola en Accesos. */}
      {tienePermiso("avicola.cuentas-corrientes") && (
        <a
          href="#"
          className={`nav-link d-flex align-items-center gap-2 mb-2 rounded ${
            isActive("/avicola/cuentas-corrientes") ? "text-white" : "text-white-50"
          }`}
          onClick={(e) => { e.preventDefault(); navigate("/avicola/cuentas-corrientes"); }}
        >
          <i className="bi bi-journal-text fs-5"></i>
          <span>Cuentas corrientes</span>
        </a>
      )}

      {/* Cobranza (2026-12-14, pedido del usuario): los cobros de la avícola
          (RCA-) por fecha, usuario y rubro. Se tilda en Accesos. */}
      {tienePermiso("avicola.cobranza") && (
        <a
          href="#"
          className={`nav-link d-flex align-items-center gap-2 mb-2 rounded ${
            isActive("/avicola/cobranza") ? "text-white" : "text-white-50"
          }`}
          onClick={(e) => { e.preventDefault(); navigate("/avicola/cobranza"); }}
        >
          <i className="bi bi-cash-coin fs-5"></i>
          <span>Cobranza</span>
        </a>
      )}

      {/* Proveedores (2026-12-14, en desarrollo: solo superadmin): cuenta corriente,
          carga de comprobantes y pago a proveedores. */}
      {tienePermiso("avicola.proveedores") && (
        <a
          href="#"
          className={`nav-link d-flex align-items-center gap-2 mb-2 rounded ${
            isActive("/avicola/proveedores") ? "text-white" : "text-white-50"
          }`}
          onClick={(e) => { e.preventDefault(); navigate("/avicola/proveedores"); }}
        >
          <i className="bi bi-shop fs-5"></i>
          <span>Proveedores</span>
        </a>
      )}

      {/* Envío de alimento — Trigotuc despacha a las granjas. Solo despacha
          administración. Desde el 2026-09-30 es un botón suelto: la recepción
          y los silos viven en Reproductoras (Silos), donde se recibe y se pesa. */}
      {tienePermiso("alimento.envios") && (
        <a
          href="#"
          className={`nav-link d-flex align-items-center gap-2 mb-2 rounded ${
            isActive("/alimento/envios") ? "text-white" : "text-white-50"
          }`}
          onClick={(e) => { e.preventDefault(); navigate("/alimento/envios"); }}
        >
          <i className="bi bi-basket fs-5"></i>
          <span>Envío de alimento</span>
        </a>
      )}

      {/* Reproductores (postura + incubación) — sección hermana de Granja y Frigorífico.
          El rol `reproductoras` es el operativo del módulo: solo ve esta sección. */}
      {tienePermiso("repro.ingreso-plantel", "repro.galpones", "repro.datos-semanales", "alimento.silos", "repro.recoleccion", "repro.remitos", "repro.recepcion-huevos", "repro.incubadora", "repro.plan", "repro.ordenes-carga", "repro.stock-huevos") && (
      <div className="nav-section mb-2">
        <a
          href="#"
          className="nav-link text-white-50 d-flex align-items-center justify-content-between rounded"
          onClick={(e) => { e.preventDefault(); toggleSeccion("reproductores"); }}
        >
          <div className="d-flex align-items-center gap-2">
            <i className="bi bi-egg fs-5"></i>
            <span>Reproductoras</span>
          </div>
          <i className={`bi bi-chevron-${seccionAbierta === "reproductores" ? "down" : "right"}`}></i>
        </a>
        {seccionAbierta === "reproductores" && (
          <div className="ps-4 mt-2">
            {/* 1 — Ingreso de Plantel */}
            {tienePermiso("repro.ingreso-plantel") && (
            <a
              href="#"
              className={`nav-link d-flex align-items-center gap-2 rounded mb-1 ${isActive("/reproductores/galpones/nuevo") ? "text-white" : "text-white-50"}`}
              onClick={(e) => { e.preventDefault(); navigate("/reproductores/galpones/nuevo"); }}
            >
              <i className="bi bi-plus-circle"></i>
              <span>Ingreso de Plantel</span>
            </a>
            )}
            {/* 2 — Galpones */}
            {tienePermiso("repro.galpones") && (
            <a
              href="#"
              className={`nav-link d-flex align-items-center gap-2 rounded mb-1 ${location.pathname === "/reproductores/galpones" ? "text-white" : "text-white-50"}`}
              onClick={(e) => { e.preventDefault(); navigate("/reproductores/galpones"); }}
            >
              <i className="bi bi-list-ul"></i>
              <span>Galpones</span>
            </a>
            )}
            {/* 3 — Datos Semanales (mortandad y peso por sexo) */}
            {tienePermiso("repro.datos-semanales") && (
            <a
              href="#"
              className={`nav-link d-flex align-items-center gap-2 rounded mb-1 ${isActive("/reproductores/datos-semanales") ? "text-white" : "text-white-50"}`}
              onClick={(e) => { e.preventDefault(); navigate("/reproductores/datos-semanales"); }}
            >
              <i className="bi bi-pencil-square"></i>
              <span>Datos Semanales</span>
            </a>
            )}
            {/* 3b — Silos (2026-09-30, antes en Envío de alimento): el stock de
                alimento de los galpones, la RECEPCIÓN de los envíos (se pesa el
                camión acá) y el ajuste por recuento. Va al lado de Datos
                Semanales, que es donde se carga el consumo que lo descuenta.
                La ruta sigue en /alimento/silos. */}
            {tienePermiso("alimento.silos") && (
            <a
              href="#"
              className={`nav-link d-flex align-items-center gap-2 rounded mb-1 ${isActive("/alimento/silos") ? "text-white" : "text-white-50"}`}
              onClick={(e) => { e.preventDefault(); navigate("/alimento/silos"); }}
            >
              <i className="bi bi-database"></i>
              <span>Silos</span>
            </a>
            )}
            {/* 4 — Recolección de Huevos */}
            {tienePermiso("repro.recoleccion") && (
            <a
              href="#"
              className={`nav-link d-flex align-items-center gap-2 rounded mb-1 ${isActive("/reproductores/recoleccion") ? "text-white" : "text-white-50"}`}
              onClick={(e) => { e.preventDefault(); navigate("/reproductores/recoleccion"); }}
            >
              <i className="bi bi-basket"></i>
              <span>Recolección de Huevos</span>
            </a>
            )}
            {/* 5 — Remitos de huevos: granja → Trigotuc */}
            {tienePermiso("repro.remitos") && (
            <a
              href="#"
              className={`nav-link d-flex align-items-center gap-2 rounded mb-1 ${isActive("/reproductores/remitos") ? "text-white" : "text-white-50"}`}
              onClick={(e) => { e.preventDefault(); navigate("/reproductores/remitos"); }}
            >
              <i className="bi bi-truck"></i>
              <span>Remitos de Huevos</span>
            </a>
            )}
            {/* 6 — Recepción de huevos (API y consumo, 2026-10-04): la puerta de entrada del huevo a
                Trigotuc. Va entre el remito (lo manda la granja) y la
                incubadora (lo usa), que es justo lo que pasa en la realidad. */}
            {tienePermiso("repro.recepcion-huevos") && (
            <a
              href="#"
              className={`nav-link d-flex align-items-center gap-2 rounded mb-1 ${isActive("/reproductores/recepcion-huevos") ? "text-white" : "text-white-50"}`}
              onClick={(e) => { e.preventDefault(); navigate("/reproductores/recepcion-huevos"); }}
            >
              <i className="bi bi-box-arrow-in-down"></i>
              <span>Recepción de huevos</span>
            </a>
            )}
            {/* 7 — Incubadora */}
            {tienePermiso("repro.incubadora") && (
            <a
              href="#"
              className={`nav-link d-flex align-items-center gap-2 rounded mb-1 ${isActive("/reproductores/incubadora") ? "text-white" : "text-white-50"}`}
              onClick={(e) => { e.preventDefault(); navigate("/reproductores/incubadora"); }}
            >
              <i className="bi bi-thermometer-half"></i>
              <span>Incubadora</span>
            </a>
            )}
            {/* 7 — Plan de Pollitos: lo que va a nacer contra lo vendido y lo
                que va a engorde. Absorbió a Asignaciones (2026-09-20): era la
                misma lista de reservas, pero suelta y sin la foto de lo que
                viene, así que no se podía decidir con ella. */}
            {tienePermiso("repro.plan") && (
            <a
              href="#"
              className={`nav-link d-flex align-items-center gap-2 rounded mb-1 ${isActive("/reproductores/plan") ? "text-white" : "text-white-50"}`}
              onClick={(e) => { e.preventDefault(); navigate("/reproductores/plan"); }}
            >
              <i className="bi bi-calendar-range"></i>
              <span>Plan de Pollitos</span>
            </a>
            )}
            {/* 8 — Órdenes de carga: la salida de los pollitos nacidos hacia el cliente */}
            {tienePermiso("repro.ordenes-carga") && (
            <a
              href="#"
              className={`nav-link d-flex align-items-center gap-2 rounded mb-1 ${isActive("/reproductores/ordenes-carga") ? "text-white" : "text-white-50"}`}
              onClick={(e) => { e.preventDefault(); navigate("/reproductores/ordenes-carga"); }}
            >
              <i className="bi bi-truck"></i>
              <span>Órdenes de Carga (venta)</span>
            </a>
            )}
            {/* 9 — Stock de huevos de descarte + salidas sin cliente */}
            {tienePermiso("repro.stock-huevos") && (
            <a
              href="#"
              className={`nav-link d-flex align-items-center gap-2 rounded mb-1 ${isActive("/reproductores/stock-huevos") ? "text-white" : "text-white-50"}`}
              onClick={(e) => { e.preventDefault(); navigate("/reproductores/stock-huevos"); }}
            >
              <i className="bi bi-egg"></i>
              <span>Stock de Huevos</span>
            </a>
            )}
            {/* 8 y 9 — Venta de Huevos y Venta de Pollitos: ocultas por ahora,
                el cliente todavía no las va a usar. Las páginas siguen existiendo.
            <a
              href="#"
              className={`nav-link d-flex align-items-center gap-2 rounded mb-1 ${isActive("/reproductores/ventas-huevos") ? "text-white" : "text-white-50"}`}
              onClick={(e) => { e.preventDefault(); navigate("/reproductores/ventas-huevos"); }}
            >
              <i className="bi bi-cash-coin"></i>
              <span>Venta de Huevos</span>
            </a>
            <a
              href="#"
              className={`nav-link d-flex align-items-center gap-2 rounded mb-1 ${isActive("/reproductores/ventas-pollitos") ? "text-white" : "text-white-50"}`}
              onClick={(e) => { e.preventDefault(); navigate("/reproductores/ventas-pollitos"); }}
            >
              <i className="bi bi-cash-stack"></i>
              <span>Venta de Pollitos</span>
            </a>
            */}
          </div>
        )}
      </div>
      )}

      {/* Granja (crianza) */}
      {tienePermiso("granja.ingreso-pollitos", "granja.galpones", "granja.movimientos", "granja.datos-semanales", "granja.silos", "granja.ordenes-carga", "granja.recepcion-ordenes") && (
      <div className="nav-section mb-2">
        <a
          href="#"
          className="nav-link text-white-50 d-flex align-items-center justify-content-between rounded"
          onClick={(e) => { e.preventDefault(); toggleSeccion("granja"); }}
        >
          <div className="d-flex align-items-center gap-2">
            <i className="bi bi-house-door fs-5"></i>
            <span>Granja</span>
          </div>
          <i className={`bi bi-chevron-${seccionAbierta === "granja" ? "down" : "right"}`}></i>
        </a>
        {seccionAbierta === "granja" && (
          <div className="ps-4 mt-2">
            {/* 1 — Ingreso de pollitos */}
            {tienePermiso("granja.ingreso-pollitos") && (
            <a
              href="#"
              className={`nav-link d-flex align-items-center gap-2 rounded mb-1 ${isActive("/granja/galpones/nuevo") ? "text-white" : "text-white-50"}`}
              onClick={(e) => { e.preventDefault(); navigate("/granja/galpones/nuevo"); }}
            >
              <i className="bi bi-plus-circle"></i>
              <span>Ingreso de pollitos</span>
            </a>
            )}
            {/* 2 — Galpones */}
            {tienePermiso("granja.galpones") && (
            <a
              href="#"
              className={`nav-link d-flex align-items-center gap-2 rounded mb-1 ${isActive("/granja/galpones") ? "text-white" : "text-white-50"}`}
              onClick={(e) => { e.preventDefault(); navigate("/granja/galpones"); }}
            >
              <i className="bi bi-list-ul"></i>
              <span>Galpones</span>
            </a>
            )}
            {/* 2b — Movimientos por Galpón (solo superadmin) */}
            {tienePermiso("granja.movimientos") && (
              <a
                href="#"
                className={`nav-link d-flex align-items-center gap-2 rounded mb-1 ${isActive("/granja/movimientos") ? "text-white" : "text-white-50"}`}
                onClick={(e) => { e.preventDefault(); navigate("/granja/movimientos"); }}
              >
                <i className="bi bi-clock-history"></i>
                <span>Movimientos por Galpón</span>
              </a>
            )}
            {/* 3 — Datos Semanales */}
            {tienePermiso("granja.datos-semanales") && (
              <a
                href="#"
                className={`nav-link d-flex align-items-center gap-2 rounded mb-1 ${isActive("/granja/cargar-datos") ? "text-white" : "text-white-50"}`}
                onClick={(e) => { e.preventDefault(); navigate("/granja/cargar-datos"); }}
              >
                <i className="bi bi-pencil-square"></i>
                <span>Datos Semanales</span>
              </a>
            )}
            {/* 3b — Silos de la Granja (2026-11-21): Cañete y Los Pinos reciben acá el
                granel de la Planta de alimento. Liberado el 2026-12-04 (por permiso). */}
            {tienePermiso("granja.silos") && (
              <a
                href="#"
                className={`nav-link d-flex align-items-center gap-2 rounded mb-1 ${isActive("/granja/silos") ? "text-white" : "text-white-50"}`}
                onClick={(e) => { e.preventDefault(); navigate("/granja/silos"); }}
              >
                <i className="bi bi-database"></i>
                <span>Silos</span>
              </a>
            )}
            {/* 4 — Órdenes de Carga */}
            {tienePermiso("granja.ordenes-carga") && (
              <a
                href="#"
                className={`nav-link d-flex align-items-center gap-2 rounded mb-1 ${isActive("/granja/ordenes-carga") ? "text-white" : "text-white-50"}`}
                onClick={(e) => { e.preventDefault(); navigate("/granja/ordenes-carga"); }}
              >
                <i className="bi bi-file-earmark-text align-self-start mt-1"></i>
                <span className="d-flex flex-column" style={{ lineHeight: 1.3 }}>
                  <span>Órdenes de Carga</span>
                  <span className="text-center">(Venta)</span>
                </span>
              </a>
            )}
            {/* 5 — Recepción de Órdenes */}
            {tienePermiso("granja.recepcion-ordenes") && (
            <a
              href="#"
              className={`nav-link d-flex align-items-center gap-2 rounded mb-1 ${isActive("/granja/recepcion-ordenes") ? "text-white" : "text-white-50"}`}
              onClick={(e) => { e.preventDefault(); navigate("/granja/recepcion-ordenes"); }}
            >
              <i className="bi bi-box-arrow-in-down align-self-start mt-1"></i>
              <span>Recepción de Órdenes</span>
            </a>
            )}
          </div>
        )}
      </div>
      )}

      {/* Frigorifico */}
      {tienePermiso("frigo.pedidos-granja", "frigo.faena", "frigo.stock", "frigo.ordenes-carga", "frigo.recepcion-ordenes", "frigo.envio-camara", "frigo.recepcion-camara", "frigo.stock-empaque") && (
      <div className="nav-section mb-2">
        <a
          href="#"
          className="nav-link text-white-50 d-flex align-items-center justify-content-between rounded"
          onClick={(e) => {
            e.preventDefault();
            toggleSeccion("frigorifico");
          }}
        >
          <div className="d-flex align-items-center gap-2">
            <i className="bi bi-snow fs-5"></i>
            <span>Frigorífico</span>
          </div>
          <i
            className={`bi bi-chevron-${seccionAbierta === "frigorifico" ? "down" : "right"}`}
          ></i>
        </a>

        {seccionAbierta === "frigorifico" && (
          <div className="ps-4 mt-2">
            {/* 1 — Pedidos a Granja */}
            {tienePermiso("frigo.pedidos-granja") && (
              <a
                href="#"
                className={`nav-link d-flex align-items-center gap-2 rounded mb-1 ${
                  isActive("/frigorifico/pedidos-granja") ? "text-white" : "text-white-50"
                }`}
                onClick={(e) => { e.preventDefault(); navigate("/frigorifico/pedidos-granja"); }}
              >
                <i className="bi bi-clipboard2-check"></i>
                <span>Pedidos a Granja</span>
              </a>
            )}
            {/* 2 — Faenar */}
            {tienePermiso("frigo.faena") && (
              <a
                href="#"
                className={`nav-link d-flex align-items-center gap-2 rounded mb-1 ${
                  isActive("/frigorifico/lotes/nuevo") ? "text-white" : "text-white-50"
                }`}
                onClick={(e) => { e.preventDefault(); navigate("/frigorifico/lotes/nuevo"); }}
              >
                <i className="bi bi-plus-circle"></i>
                <span>Faenar</span>
              </a>
            )}
            {/* 3 — Stock */}
            {tienePermiso("frigo.stock") && (
            <a
              href="#"
              className={`nav-link d-flex align-items-center gap-2 rounded mb-1 ${
                isActive("/frigorifico") && location.pathname === "/frigorifico"
                  ? "text-white"
                  : "text-white-50"
              }`}
              onClick={(e) => { e.preventDefault(); navigate("/frigorifico"); }}
            >
              <i className="bi bi-bar-chart"></i>
              <span>Stock</span>
            </a>
            )}
            {/* 4 — Órdenes de Carga - Venta (administración emite) */}
            {tienePermiso("frigo.ordenes-carga") && (
              <a
                href="#"
                className={`nav-link d-flex align-items-center gap-2 rounded mb-1 ${
                  isActive("/frigorifico/ordenes-carga") ? "text-white" : "text-white-50"
                }`}
                onClick={(e) => { e.preventDefault(); navigate("/frigorifico/ordenes-carga"); }}
              >
                <i className="bi bi-clipboard2-check align-self-start mt-1"></i>
                <span className="d-flex flex-column" style={{ lineHeight: 1.3 }}>
                  <span>Órdenes de Carga</span>
                  <span className="text-center">(Venta)</span>
                </span>
              </a>
            )}
            {/* 5 — Recepción de Órdenes (frigorifico confirma) */}
            {tienePermiso("frigo.recepcion-ordenes") && (
              <a
                href="#"
                className={`nav-link d-flex align-items-center gap-2 rounded mb-1 ${
                  isActive("/frigorifico/recepcion") ? "text-white" : "text-white-50"
                }`}
                onClick={(e) => { e.preventDefault(); navigate("/frigorifico/recepcion"); }}
              >
                <i className="bi bi-box-arrow-in-down align-self-start mt-1"></i>
                <span>Recepción de Órdenes</span>
              </a>
            )}
            {/* 6 — Envío Cámara */}
            {tienePermiso("frigo.envio-camara") && (
              <a
                href="#"
                className={`nav-link d-flex align-items-center gap-2 rounded mb-1 ${
                  isActive("/frigorifico/envios") ? "text-white" : "text-white-50"
                }`}
                onClick={(e) => { e.preventDefault(); navigate("/frigorifico/envios"); }}
              >
                <i className="bi bi-truck"></i>
                <span>Envío Cámara</span>
              </a>
            )}
            {/* 6c — Recepción de Cámara (granja recibe envíos a Trigotuc) */}
            {tienePermiso("frigo.recepcion-camara") && (
              <a
                href="#"
                className={`nav-link d-flex align-items-center gap-2 rounded mb-1 ${
                  isActive("/frigorifico/recepcion-camara") ? "text-white" : "text-white-50"
                }`}
                onClick={(e) => { e.preventDefault(); navigate("/frigorifico/recepcion-camara"); }}
              >
                <i className="bi bi-box-arrow-in-down"></i>
                <span>Recepción de Cámara</span>
              </a>
            )}
            {/* 7 — Stock Empaque */}
            {tienePermiso("frigo.stock-empaque") && (
              <a
                href="#"
                className={`nav-link d-flex align-items-center gap-2 rounded mb-1 ${
                  isActive("/frigorifico/stock-empaque") ? "text-white" : "text-white-50"
                }`}
                onClick={(e) => { e.preventDefault(); navigate("/frigorifico/stock-empaque"); }}
              >
                <i className="bi bi-box-seam"></i>
                <span>Stock Empaque</span>
              </a>
            )}

            {/* Decomisados — comentado temporalmente
            <a
              href="#"
              className={`nav-link d-flex align-items-center gap-2 rounded mb-1 ${
                location.pathname === "/frigorifico/decomisados" ? "text-white" : "text-white-50"
              }`}
              onClick={(e) => { e.preventDefault(); navigate("/frigorifico/decomisados"); }}
            >
              <i className="bi bi-x-octagon"></i>
              <span>Decomisados</span>
            </a>
            */}
          </div>
        )}
      </div>
      )}

    </>
  );
};

export default MenuAvicola;
