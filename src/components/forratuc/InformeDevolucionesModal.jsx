import React, { useEffect, useState } from "react";
import { obtenerDevolucionesForratuc } from "../../services/api";
import { obtenerFechaHoy, formatearFechaLocal } from "../../utils/dateUtils";
import { cantidades, conUnidad, imprimirDevoluciones, GRUPOS_DEVOLUCION } from "../../utils/forratuc/informeDevoluciones";

/**
 * Roturas y devoluciones de Forratuc (2026-12-30, pedido del usuario): cuánto y por qué,
 * separando lo que viene de la forrajería de lo que devuelven los clientes. Los números
 * vienen armados del back (GET /stock-forratuc/devoluciones).
 */
const InformeDevolucionesModal = ({ onClose }) => {
  const [desde, setDesde] = useState(() => `${obtenerFechaHoy().slice(0, 7)}-01`);
  const [hasta, setHasta] = useState(obtenerFechaHoy);
  const [grupo, setGrupo] = useState("forrajeria");
  const [respuesta, setRespuesta] = useState(null); // { clave, datos | error }
  const clave = `${desde}|${hasta}`;

  useEffect(() => {
    if (!desde || !hasta) return undefined;
    let vigente = true;
    obtenerDevolucionesForratuc({ desde, hasta })
      .then((datos) => vigente && setRespuesta({ clave: `${desde}|${hasta}`, datos }))
      .catch((err) => vigente && setRespuesta({ clave: `${desde}|${hasta}`, error: err.message || "No se pudo cargar." }));
    return () => { vigente = false; };
  }, [desde, hasta]);

  const actual = respuesta?.clave === clave ? respuesta : null;
  const datos = actual?.datos;
  const g = datos?.[grupo];
  const esCliente = grupo === "clientes";

  return (
    <>
      <div className="modal d-block" tabIndex="-1" role="dialog">
        <div className="modal-dialog modal-xl modal-dialog-scrollable" role="document">
          <div className="modal-content">
            <div className="modal-header">
              <h5 className="modal-title"><i className="bi bi-arrow-return-left me-2"></i>Roturas y devoluciones</h5>
              <button type="button" className="btn-close" aria-label="Cerrar" onClick={onClose}></button>
            </div>
            <div className="modal-body">
              <div className="d-flex flex-wrap gap-3 align-items-end mb-3">
                <div>
                  <label className="form-label fw-semibold small mb-1" htmlFor="dev-desde">Desde</label>
                  <input id="dev-desde" type="date" className="form-control" value={desde} max={hasta} onChange={(e) => setDesde(e.target.value)} />
                </div>
                <div>
                  <label className="form-label fw-semibold small mb-1" htmlFor="dev-hasta">Hasta</label>
                  <input id="dev-hasta" type="date" className="form-control" value={hasta} min={desde} onChange={(e) => setHasta(e.target.value)} />
                </div>
                <button type="button" className="btn btn-outline-primary ms-md-auto" disabled={!datos} onClick={() => imprimirDevoluciones(datos)}>
                  <i className="bi bi-printer me-1"></i>Imprimir
                </button>
              </div>

              <ul className="nav nav-tabs mb-3">
                {GRUPOS_DEVOLUCION.map((x) => (
                  <li className="nav-item" key={x.key}>
                    <button type="button" className={`nav-link ${grupo === x.key ? "active fw-semibold" : ""}`} onClick={() => setGrupo(x.key)}>
                      {x.etiqueta}{datos ? ` — ${cantidades(datos[x.key].total)}` : ""}
                    </button>
                  </li>
                ))}
              </ul>

              {actual?.error && <div className="alert alert-danger">{actual.error}</div>}
              {!actual && desde && hasta && <div className="text-center py-4"><span className="spinner-border text-primary"></span></div>}
              {(!desde || !hasta) && <p className="text-muted">Elegí las dos fechas.</p>}
              {g && !g.detalle.length && <p className="text-muted mb-0">No hay nada cargado entre esas fechas.</p>}
              {g && g.detalle.length > 0 && (
                <>
                  <h6 className="fw-bold">Por causa</h6>
                  <div className="d-flex flex-wrap gap-2 mb-3">
                    {g.porCausa.map((c) => (
                      <div key={c.key} className="border rounded px-3 py-2">
                        <div className="small text-muted">{c.etiqueta}</div>
                        <div className="fw-bold">{cantidades(c.cantidades)}</div>
                      </div>
                    ))}
                  </div>

                  <h6 className="fw-bold">Por producto</h6>
                  <div className="table-responsive mb-3">
                    <table className="table table-sm align-middle mb-0">
                      <thead className="table-light">
                        <tr><th>Producto</th>{g.porCausa.map((c) => <th key={c.key} className="text-end">{c.etiqueta}</th>)}<th className="text-end">Total</th></tr>
                      </thead>
                      <tbody>
                        {g.porProducto.map((p) => (
                          <tr key={p.producto}>
                            <td>{p.codigo ? `${p.codigo} · ` : ""}{p.nombre}</td>
                            {g.porCausa.map((c) => <td key={c.key} className="text-end">{p.porCausa[c.key] ? p.porCausa[c.key].toLocaleString("es-AR") : "—"}</td>)}
                            <td className="text-end fw-bold text-nowrap">{conUnidad(p.total, p.unidad)}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>

                  <h6 className="fw-bold">Detalle</h6>
                  <div className="table-responsive">
                    <table className="table table-sm align-middle mb-0 small">
                      <thead className="table-light">
                        <tr>
                          <th>Fecha</th><th>{esCliente ? "Presupuesto" : "Ajuste"}</th>{esCliente && <th>Cliente</th>}
                          <th>Producto</th><th className="text-end">Cantidad</th><th>Causa</th><th>{esCliente ? "Entró a" : "Salió de"}</th><th>Cargó</th>
                        </tr>
                      </thead>
                      <tbody>
                        {g.detalle.map((d) => (
                          <tr key={d._id}>
                            <td className="text-nowrap">{formatearFechaLocal(d.fecha)}</td>
                            <td className="text-nowrap">{d.comprobante || "—"}</td>
                            {esCliente && <td>{d.cliente}</td>}
                            <td>{d.nombre}</td>
                            <td className="text-end text-nowrap">{conUnidad(d.cantidad, d.unidad)}</td>
                            <td>{d.causaEtiqueta}{d.detalle && <div className="text-muted">{d.detalle}</div>}</td>
                            <td>{d.deposito}</td>
                            <td>{d.usuario}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </>
              )}
            </div>
            <div className="modal-footer">
              <button type="button" className="btn btn-outline-secondary" onClick={onClose}>Cerrar</button>
            </div>
          </div>
        </div>
      </div>
      <div className="modal-backdrop show"></div>
    </>
  );
};

export default InformeDevolucionesModal;
