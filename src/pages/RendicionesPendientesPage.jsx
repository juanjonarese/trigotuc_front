import React, { useState, useEffect, useCallback } from "react";
import Swal from "sweetalert2";
import Layout from "../components/Layout";
import { formatearFechaLocal } from "../utils/dateUtils";
import { obtenerRendicionesPendientes, saldarFaltanteCaja } from "../services/api";

/**
 * Rendiciones pendientes (2026-12-18, pedido del usuario): lo que cada usuario le
 * debe a la empresa por lo que vendió fuera de los presupuestos de Forratuc.
 *   · Vendido sin cobrar: las órdenes de carga de pollitos y de pollo faenado que
 *     EMITIÓ, con lo que el cliente todavía no pagó.
 *   · Cobrado sin rendir: el efectivo de sus cajas abiertas (Forratuc y pollitos)
 *     y los faltantes de las cerradas (los salda el superadmin).
 * Cada uno ve lo suyo; el superadmin (o quien tenga "rendiciones.todas"), todos.
 */
const pesos = (n) =>
  new Intl.NumberFormat("es-AR", { style: "currency", currency: "ARS" }).format(Number(n || 0));
const fecha = (f) => (f ? formatearFechaLocal(f) : "—");

const Tarjeta = ({ titulo, valor, clase = "", ayuda }) => (
  <div className="col-6 col-md-3">
    <div className="card h-100 shadow-sm">
      <div className="card-body py-2">
        <div className="small text-muted">{titulo}</div>
        <div className={`fs-5 fw-bold ${clase}`}>{pesos(valor)}</div>
        {ayuda && <div className="small text-muted">{ayuda}</div>}
      </div>
    </div>
  </div>
);

const Ventas = ({ ventas }) => {
  if (!ventas.length) return <p className="text-muted small mb-0">No tiene ventas sin cobrar.</p>;
  return (
    <div className="table-responsive">
      <table className="table table-sm align-middle mb-0">
        <thead className="table-light">
          <tr>
            <th>Orden</th><th>Fecha</th><th>Cliente</th><th>Vence</th>
            <th className="text-end">Total</th><th className="text-end">Pagado</th><th className="text-end">Falta</th>
          </tr>
        </thead>
        <tbody>
          {ventas.map((v) => (
            <tr key={v.id}>
              <td>
                <span className={`badge me-1 ${v.tipo === "pollitos" ? "bg-warning text-dark" : "bg-info text-dark"}`}>
                  {v.tipo === "pollitos" ? "Pollitos" : "Faenado"}
                </span>
                {v.numero}
              </td>
              <td>{fecha(v.fecha)}</td>
              <td>{v.cliente.nombre}</td>
              <td className={v.vencido ? "text-danger fw-semibold" : ""}>
                {fecha(v.vencimiento)}{v.vencido && " · vencida"}
              </td>
              <td className="text-end">{v.sinPrecio ? <span className="badge bg-secondary">sin precio</span> : pesos(v.total)}</td>
              <td className="text-end">{pesos(v.pagado)}</td>
              <td className="text-end fw-semibold">{v.sinPrecio ? "—" : pesos(v.pendiente)}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
};

const Cajas = ({ cajas, puedeSaldar, onSaldar }) => {
  if (!cajas.length) return <p className="text-muted small mb-0">No tiene plata sin rendir.</p>;
  return (
    <div className="table-responsive">
      <table className="table table-sm align-middle mb-0">
        <thead className="table-light">
          <tr>
            <th>Caja</th><th>Abierta</th><th>Estado</th>
            <th className="text-end">Efectivo</th><th className="text-end">A rendir</th>
            <th className="text-end">Rindió</th><th className="text-end">Debe</th>{puedeSaldar && <th></th>}
          </tr>
        </thead>
        <tbody>
          {cajas.map((c) => (
            <tr key={`${c.caja}-${c.id}`}>
              <td><span className="text-muted small d-block">{c.etiqueta}</span>{c.numero}</td>
              <td>{fecha(c.abiertaEn)}</td>
              <td>
                {c.estado === "abierta"
                  ? <span className="badge bg-success">Abierta · en mano</span>
                  : <span className="badge bg-danger">{c.sinContar ? "Cerrada sin contar la bolsa" : "Faltante al cerrar"}</span>}
              </td>
              <td className="text-end">{pesos(c.efectivo)}</td>
              <td className="text-end">{c.estado === "abierta" ? "—" : pesos(c.aRendir)}</td>
              <td className="text-end">{c.rendido == null ? "—" : pesos(c.rendido)}</td>
              <td className="text-end fw-semibold">{pesos(c.pendiente)}</td>
              {puedeSaldar && (
                <td className="text-end">
                  {c.estado === "cerrada" && (
                    <button className="btn btn-sm btn-outline-success" onClick={() => onSaldar(c)}>
                      <i className="bi bi-check2-circle me-1"></i>Saldar
                    </button>
                  )}
                </td>
              )}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
};

const RendicionesPendientesPage = () => {
  const [datos, setDatos] = useState(null);
  const [loading, setLoading] = useState(true);
  const [abierto, setAbierto] = useState(null);
  const esSuper = localStorage.getItem("rolUsuario") === "superadmin";

  const cargar = useCallback(async () => {
    setLoading(true);
    try {
      setDatos(await obtenerRendicionesPendientes());
    } catch (e) {
      Swal.fire("Error", e.message || "No se pudieron cargar las rendiciones.", "error");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => { cargar(); }, [cargar]);

  const saldar = async (caja) => {
    const { isConfirmed, value } = await Swal.fire({
      title: `Saldar faltante de ${caja.numero}`,
      html: `${caja.usuario.nombre || ""} entregó <b>${pesos(caja.pendiente)}</b>.`,
      input: "text",
      inputPlaceholder: "Nota (ej.: entregó el 19/12 en efectivo)",
      showCancelButton: true,
      confirmButtonText: "Saldar",
      cancelButtonText: "Cancelar",
    });
    if (!isConfirmed) return;
    try {
      await saldarFaltanteCaja(caja.caja, caja.id, value || "");
      Swal.fire({ icon: "success", title: "Faltante saldado", timer: 1500, showConfirmButton: false });
      cargar();
    } catch (e) {
      Swal.fire("Error", e.message || "No se pudo saldar.", "error");
    }
  };

  const usuarios = datos?.usuarios || [];
  const varios = datos?.todas;

  return (
    <Layout>
      <div className="container-fluid">
        <div className="d-flex flex-wrap justify-content-between align-items-center mb-3 gap-2">
          <div>
            <h1 className="h3 mb-0"><i className="bi bi-cash-coin me-2"></i>Rendiciones pendientes</h1>
            <p className="text-muted small mb-0">
              {varios
                ? "Lo que cada usuario le debe a la empresa por lo que vendió con órdenes de carga y cobró en sus cajas."
                : "Lo que vendiste con órdenes de carga sin cobrar y la plata cobrada que todavía no rendiste."}
            </p>
          </div>
          <button className="btn btn-outline-secondary btn-sm" onClick={cargar} disabled={loading}>
            <i className="bi bi-arrow-clockwise me-1"></i>Actualizar
          </button>
        </div>

        {loading && !datos ? (
          <div className="text-center py-5"><div className="spinner-border text-primary" role="status"></div></div>
        ) : (
          <>
            <div className="row g-2 mb-3">
              <Tarjeta titulo="Total adeudado" valor={datos?.totales.total} clase="text-danger" />
              <Tarjeta titulo="Vendido sin cobrar" valor={datos?.totales.sinCobrar} ayuda="órdenes de pollitos y faenado" />
              <Tarjeta titulo="Vencido" valor={datos?.totales.vencido} clase={datos?.totales.vencido > 0 ? "text-danger" : ""} />
              <Tarjeta titulo="Cobrado sin rendir" valor={datos?.totales.sinRendir} ayuda="cajas abiertas y faltantes" />
            </div>

            {!usuarios.some((u) => u.totales.total > 0 || u.totales.sinPrecio > 0) && (
              <div className="alert alert-success"><i className="bi bi-check-circle me-2"></i>No hay rendiciones pendientes.</div>
            )}

            {usuarios.map((u) => {
              const verDetalle = !varios || abierto === u.id;
              return (
                <div key={u.id} className="card shadow-sm mb-3">
                  <div
                    className="card-header d-flex flex-wrap justify-content-between align-items-center gap-2"
                    role={varios ? "button" : undefined}
                    onClick={varios ? () => setAbierto(abierto === u.id ? null : u.id) : undefined}
                  >
                    <div className="fw-semibold">
                      {varios && <i className={`bi bi-chevron-${verDetalle ? "down" : "right"} me-2`}></i>}
                      <i className="bi bi-person me-1"></i>{u.nombre}
                    </div>
                    <div className="d-flex flex-wrap gap-3 small">
                      <span>Sin cobrar: <b>{pesos(u.totales.sinCobrar)}</b></span>
                      {u.totales.vencido > 0 && <span className="text-danger">Vencido: <b>{pesos(u.totales.vencido)}</b></span>}
                      <span>Sin rendir: <b>{pesos(u.totales.sinRendir)}</b></span>
                      {u.totales.sinPrecio > 0 && <span className="badge bg-secondary">{u.totales.sinPrecio} sin precio</span>}
                      <span className="text-danger">Total: <b>{pesos(u.totales.total)}</b></span>
                    </div>
                  </div>
                  {verDetalle && (
                    <div className="card-body">
                      <h6 className="text-muted">Cobrado sin rendir</h6>
                      <Cajas cajas={u.cajas} puedeSaldar={esSuper} onSaldar={saldar} />
                      <h6 className="text-muted mt-3">Vendido sin cobrar</h6>
                      <Ventas ventas={u.ventas} />
                    </div>
                  )}
                </div>
              );
            })}
          </>
        )}
      </div>
    </Layout>
  );
};

export default RendicionesPendientesPage;
