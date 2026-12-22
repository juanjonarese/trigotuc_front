import React, { useState, useEffect, useCallback } from "react";
import Swal from "sweetalert2";
import Layout from "../components/Layout";
import { formatearFechaLocal } from "../utils/dateUtils";
import {
  obtenerRendicionesPendientes, saldarFaltanteCaja, rendirCobranzas, deshacerRendicionCobranza, obtenerCobranzasRendidas,
} from "../services/api";
import { nombreEmpresa, colorEmpresa } from "../utils/empresas";
import { escapeHtml } from "../utils/escapeHtml";

/**
 * Rendiciones pendientes (2026-12-18, pedido del usuario): lo que cada usuario le
 * debe a la empresa por lo que vendió fuera de los presupuestos de Forratuc.
 *   · Vendido sin cobrar: las órdenes de carga de pollitos y de pollo faenado que
 *     EMITIÓ, con lo que el cliente todavía no pagó.
 *   · Cobrado sin rendir: el efectivo de sus cajas abiertas (Forratuc y pollitos)
 *     y los faltantes de las cerradas (los salda el superadmin).
 * Cada uno ve lo suyo; el superadmin (o quien tenga "rendiciones.todas"), todos.
 *
 * COBRANZAS A RENDIR (2026-12-21, pedido del usuario): cada cobro (Avícola RCA- y
 * Forratuc REC-, todos los medios) queda pendiente hasta que el superadmin cuenta la
 * plata o el cheque y lo marca RENDIDO, de a uno o tildando varios. Se puede deshacer y
 * abajo está el historial de lo rendido.
 */
const pesos = (n) =>
  new Intl.NumberFormat("es-AR", { style: "currency", currency: "ARS" }).format(Number(n || 0));
const fecha = (f) => (f ? formatearFechaLocal(f) : "—");

const BadgeEmpresa = ({ clave }) => (
  <span className="badge me-1" style={{ background: colorEmpresa(clave), color: "#212529" }}>{nombreEmpresa(clave)}</span>
);

// "Efectivo $ 100.000 · Cheque NACION 123 $ 250.000"
const Medios = ({ pagos }) => (
  <>
    {pagos.map((p, i) => (
      <div key={i} className="text-nowrap">
        {p.etiqueta}
        {(p.banco || p.numero) && <span className="text-muted"> {[p.banco, p.numero && `n° ${p.numero}`].filter(Boolean).join(" ")}</span>}
        {p.operacion && <span className="text-muted"> op. {p.operacion}</span>}
        {pagos.length > 1 && <span className="ms-1">{pesos(p.importe)}</span>}
      </div>
    ))}
  </>
);

// Las cobranzas sin rendir de un usuario. El superadmin las tilda (o usa el botón de
// cada una) y las marca rendidas.
const Cobranzas = ({ cobros, puedeRendir, onRendir }) => {
  const [elegidas, setElegidas] = useState(new Set());
  if (!cobros.length) return <p className="text-muted small mb-0">No tiene cobranzas sin rendir.</p>;
  const clave = (c) => `${c.empresa}:${c.id}`;
  const tildadas = cobros.filter((c) => elegidas.has(clave(c)));
  const todas = tildadas.length === cobros.length;
  const alternar = (c) => setElegidas((prev) => {
    const n = new Set(prev);
    if (n.has(clave(c))) n.delete(clave(c)); else n.add(clave(c));
    return n;
  });
  const rendir = async (lista) => {
    if (await onRendir(lista)) setElegidas(new Set());
  };
  return (
    <>
      {puedeRendir && (
        <div className="d-flex flex-wrap align-items-center gap-2 mb-2">
          <button className="btn btn-sm btn-success" disabled={!tildadas.length} onClick={() => rendir(tildadas)}>
            <i className="bi bi-check2-all me-1"></i>
            Marcar rendidas{tildadas.length > 0 && ` (${tildadas.length} · ${pesos(tildadas.reduce((a, c) => a + c.total, 0))})`}
          </button>
          <span className="small text-muted">Tildá las que contaste, o usá "Rendido" en cada una.</span>
        </div>
      )}
      <div className="table-responsive">
        <table className="table table-sm align-middle mb-0">
          <thead className="table-light">
            <tr>
              {puedeRendir && (
                <th style={{ width: "2rem" }}>
                  <input type="checkbox" className="form-check-input" checked={todas} title="Tildar todas"
                    onChange={() => setElegidas(todas ? new Set() : new Set(cobros.map(clave)))} />
                </th>
              )}
              <th>Recibo</th><th>Fecha</th><th>Cliente</th><th>Medio</th><th>Cancela</th>
              <th className="text-end">Importe</th>{puedeRendir && <th></th>}
            </tr>
          </thead>
          <tbody>
            {cobros.map((c) => (
              <tr key={clave(c)} className={elegidas.has(clave(c)) ? "table-success" : ""}>
                {puedeRendir && (
                  <td><input type="checkbox" className="form-check-input" checked={elegidas.has(clave(c))} onChange={() => alternar(c)} /></td>
                )}
                <td className="text-nowrap"><BadgeEmpresa clave={c.empresa} />{c.numero}</td>
                <td>{fecha(c.fecha)}</td>
                <td>{c.cliente.nombre}</td>
                <td className="small"><Medios pagos={c.pagos} /></td>
                <td className="small text-muted">{c.imputaciones.join(", ") || "a cuenta"}</td>
                <td className="text-end fw-semibold">{pesos(c.total)}</td>
                {puedeRendir && (
                  <td className="text-end">
                    <button className="btn btn-sm btn-outline-success text-nowrap" onClick={() => rendir([c])}>
                      <i className="bi bi-check2-circle me-1"></i>Rendido
                    </button>
                  </td>
                )}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </>
  );
};

// Historial de lo rendido (por fecha de rendición), con "Deshacer" para el superadmin.
const hoyISO = () => new Date().toLocaleDateString("en-CA", { timeZone: "America/Argentina/Tucuman" });
const haceDias = (n) => new Date(Date.now() - n * 86400000).toLocaleDateString("en-CA", { timeZone: "America/Argentina/Tucuman" });
const Rendidas = ({ puedeDeshacer, alCambiar }) => {
  const [desde, setDesde] = useState(haceDias(30));
  const [hasta, setHasta] = useState(hoyISO());
  const [filas, setFilas] = useState(null);
  const [version, setVersion] = useState(0);
  useEffect(() => {
    let vivo = true;
    obtenerCobranzasRendidas({ desde, hasta })
      .then((r) => { if (vivo) setFilas(r); })
      .catch((e) => Swal.fire("Error", e.message || "No se pudo cargar el historial.", "error"));
    return () => { vivo = false; };
  }, [desde, hasta, version]);
  const deshacer = async (c) => {
    const { isConfirmed } = await Swal.fire({
      title: `¿Volver ${escapeHtml(c.numero)} a pendiente?`,
      html: `${escapeHtml(c.usuarioNombre)} — ${pesos(c.total)}. Vuelve a figurar como no rendida.`,
      icon: "warning", showCancelButton: true, confirmButtonText: "Sí, deshacer", cancelButtonText: "Cancelar",
    });
    if (!isConfirmed) return;
    try {
      await deshacerRendicionCobranza(c.empresa, c.id);
      setVersion((v) => v + 1);
      alCambiar();
    } catch (e) {
      Swal.fire("Error", e.message || "No se pudo deshacer.", "error");
    }
  };
  const total = (filas || []).reduce((a, c) => a + c.total, 0);
  return (
    <div className="card shadow-sm mb-3">
      <div className="card-header d-flex flex-wrap align-items-center gap-2">
        <span className="fw-semibold me-auto"><i className="bi bi-clock-history me-1"></i>Cobranzas rendidas</span>
        <label className="small text-muted">Rendidas del</label>
        <input type="date" className="form-control form-control-sm" style={{ width: "auto" }} value={desde} onChange={(e) => setDesde(e.target.value)} />
        <label className="small text-muted">al</label>
        <input type="date" className="form-control form-control-sm" style={{ width: "auto" }} value={hasta} onChange={(e) => setHasta(e.target.value)} />
      </div>
      <div className="card-body">
        {!filas ? (
          <div className="text-center py-3"><div className="spinner-border spinner-border-sm text-primary" role="status"></div></div>
        ) : !filas.length ? (
          <p className="text-muted small mb-0">No hay cobranzas rendidas en esas fechas.</p>
        ) : (
          <div className="table-responsive">
            <table className="table table-sm align-middle mb-0">
              <thead className="table-light">
                <tr>
                  <th>Rendida</th><th>Cobró</th><th>Recibo</th><th>Fecha</th><th>Cliente</th><th>Medio</th>
                  <th className="text-end">Importe</th><th>Marcó</th><th>Nota</th>{puedeDeshacer && <th></th>}
                </tr>
              </thead>
              <tbody>
                {filas.map((c) => (
                  <tr key={`${c.empresa}:${c.id}`}>
                    <td className="text-nowrap">{fecha(c.rendido.en)}</td>
                    <td>{c.usuarioNombre}</td>
                    <td className="text-nowrap"><BadgeEmpresa clave={c.empresa} />{c.numero}</td>
                    <td>{fecha(c.fecha)}</td>
                    <td>{c.cliente.nombre}</td>
                    <td className="small"><Medios pagos={c.pagos} /></td>
                    <td className="text-end">{pesos(c.total)}</td>
                    <td className="small">{c.rendido.porNombre}</td>
                    <td className="small text-muted">{c.rendido.nota}</td>
                    {puedeDeshacer && (
                      <td className="text-end">
                        <button className="btn btn-sm btn-outline-secondary text-nowrap" onClick={() => deshacer(c)}>
                          <i className="bi bi-arrow-counterclockwise me-1"></i>Deshacer
                        </button>
                      </td>
                    )}
                  </tr>
                ))}
              </tbody>
              <tfoot>
                <tr className="fw-semibold">
                  <td colSpan={6}>Total rendido ({filas.length})</td>
                  <td className="text-end">{pesos(total)}</td>
                  <td colSpan={puedeDeshacer ? 3 : 2}></td>
                </tr>
              </tfoot>
            </table>
          </div>
        )}
      </div>
    </div>
  );
};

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
  if (!cajas.length) return <p className="text-muted small mb-0">No tiene cajas abiertas ni faltantes.</p>;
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

  // Marca rendidas las cobranzas elegidas (de a una o varias). Devuelve true si se hizo.
  const [versionHistorial, setVersionHistorial] = useState(0);
  const rendir = async (lista) => {
    const total = lista.reduce((a, c) => a + c.total, 0);
    const { isConfirmed, value } = await Swal.fire({
      title: lista.length === 1 ? `Rendida ${escapeHtml(lista[0].numero)}` : `Marcar ${lista.length} cobranzas rendidas`,
      html: `Contaste <b>${pesos(total)}</b> y está todo bien.`,
      input: "text",
      inputPlaceholder: "Nota (opcional; ej.: entregó en efectivo y 1 cheque)",
      showCancelButton: true,
      confirmButtonText: "Rendido",
      cancelButtonText: "Cancelar",
    });
    if (!isConfirmed) return false;
    try {
      const r = await rendirCobranzas(lista.map((c) => ({ empresa: c.empresa, id: c.id })), value || "");
      Swal.fire({ icon: "success", title: r.rendidos === 1 ? "Cobranza rendida" : `${r.rendidos} cobranzas rendidas`, timer: 1500, showConfirmButton: false });
      cargar();
      setVersionHistorial((v) => v + 1);
      return true;
    } catch (e) {
      Swal.fire("Error", e.message || "No se pudo marcar como rendida.", "error");
      return false;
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
                ? "Lo que cada usuario le debe a la empresa: las cobranzas que todavía no rindió, lo que vendió con órdenes de carga sin cobrar y los faltantes de caja."
                : "Tus cobranzas que todavía no rendiste, lo que vendiste con órdenes de carga sin cobrar y los faltantes de caja."}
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
              <Tarjeta titulo="Cobranzas sin rendir" valor={datos?.totales.cobros} ayuda="Avícola y Forratuc, todos los medios" />
              <Tarjeta titulo="Vendido sin cobrar" valor={datos?.totales.sinCobrar}
                ayuda={datos?.totales.vencido > 0 ? `vencido ${pesos(datos.totales.vencido)}` : "órdenes de pollitos y faenado"} />
              <Tarjeta titulo="Faltantes de caja" valor={datos?.totales.faltantes} ayuda="cajas cerradas con menos plata" />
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
                      <span>Cobranzas sin rendir: <b>{pesos(u.totales.cobros)}</b>{u.totales.cantidadCobros > 0 && ` (${u.totales.cantidadCobros})`}</span>
                      <span>Sin cobrar: <b>{pesos(u.totales.sinCobrar)}</b></span>
                      {u.totales.vencido > 0 && <span className="text-danger">Vencido: <b>{pesos(u.totales.vencido)}</b></span>}
                      {u.totales.faltantes > 0 && <span>Faltantes de caja: <b>{pesos(u.totales.faltantes)}</b></span>}
                      {u.totales.sinPrecio > 0 && <span className="badge bg-secondary">{u.totales.sinPrecio} sin precio</span>}
                      <span className="text-danger">Total: <b>{pesos(u.totales.total)}</b></span>
                    </div>
                  </div>
                  {verDetalle && (
                    <div className="card-body">
                      <h6 className="text-muted">Cobranzas sin rendir</h6>
                      <Cobranzas cobros={u.cobros || []} puedeRendir={esSuper} onRendir={rendir} />
                      <h6 className="text-muted mt-3">Cajas</h6>
                      <p className="small text-muted mb-1">
                        El efectivo de una caja abierta es informativo: sus cobranzas ya están arriba y las ventas de contado se rinden al cerrarla.
                        Los faltantes de las cerradas sí suman al total.
                      </p>
                      <Cajas cajas={u.cajas} puedeSaldar={esSuper} onSaldar={saldar} />
                      <h6 className="text-muted mt-3">Vendido sin cobrar</h6>
                      <Ventas ventas={u.ventas} />
                    </div>
                  )}
                </div>
              );
            })}

            <Rendidas key={versionHistorial} puedeDeshacer={esSuper} alCambiar={cargar} />
          </>
        )}
      </div>
    </Layout>
  );
};

export default RendicionesPendientesPage;
