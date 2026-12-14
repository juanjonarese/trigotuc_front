import React, { useEffect, useMemo, useState } from "react";
import Swal from "sweetalert2";
import BotonExcel from "../BotonExcel";
import CargarComprobanteModal from "./CargarComprobanteModal";
import { obtenerConstantesProveedores, obtenerProveedores, obtenerComprobantesProveedores, anularComprobanteProveedor } from "../../services/api";
import { formatearFechaLocal, obtenerFechaHoy } from "../../utils/dateUtils";
import { exportarTablaExcel } from "../../utils/exportarExcel";

/**
 * Solapa "Carga de comprobantes" de Proveedores (2026-12-14, pedido del usuario).
 * Las facturas, notas de débito y notas de crédito de los proveedores de UNA
 * empresa: se cargan acá (son la deuda que después se paga) y se listan por
 * fecha, proveedor y tipo, con lo que falta pagar de cada una.
 */
const pesos = (n) => Number(n || 0).toLocaleString("es-AR", { style: "currency", currency: "ARS" });
const fechaUTC = (f) => (f ? new Date(f).toLocaleDateString("es-AR", { timeZone: "UTC" }) : "—");
const primeroDelMes = () => `${obtenerFechaHoy().slice(0, 8)}01`;

const ComprobantesProveedores = ({ empresa }) => {
  const [ctes, setCtes] = useState(null);
  const [proveedores, setProveedores] = useState([]);
  const [lista, setLista] = useState([]);
  const [desde, setDesde] = useState(primeroDelMes());
  const [hasta, setHasta] = useState(obtenerFechaHoy());
  const [proveedor, setProveedor] = useState("");
  const [tipo, setTipo] = useState("");
  const [verAnulados, setVerAnulados] = useState(false);
  const [cargando, setCargando] = useState(true);
  const [cargar, setCargar] = useState(false);

  const leer = async () => {
    setCargando(true);
    try {
      setLista(await obtenerComprobantesProveedores(empresa, desde, hasta, { proveedor, tipo }));
    } catch (e) {
      Swal.fire("Error", e.message || "No se pudieron leer los comprobantes.", "error");
    } finally {
      setCargando(false);
    }
  };
  useEffect(() => {
    Promise.all([obtenerConstantesProveedores(), obtenerProveedores()])
      .then(([c, p]) => { setCtes(c); setProveedores(p); })
      .catch((e) => Swal.fire("Error", e.message, "error"));
  }, []);
  // eslint-disable-next-line react-hooks/exhaustive-deps
  useEffect(() => { leer(); }, [desde, hasta, proveedor, tipo]);

  const deEmpresa = useMemo(() => proveedores.filter((p) => !(p.empresas || []).length || p.empresas.includes(empresa)), [proveedores, empresa]);
  const nombreTipo = (k) => ctes?.tiposComprobante.find((t) => t.key === k)?.etiqueta || k;
  const visibles = lista.filter((c) => verAnulados || c.estado !== "anulado");
  const vigentes = visibles.filter((c) => c.estado !== "anulado");
  const totalFacturado = vigentes.reduce((a, c) => a + (c.tipo === "nota_credito" ? -c.total : c.total), 0);
  const totalPendiente = vigentes.reduce((a, c) => a + (c.pendiente || 0), 0);

  const anular = async (c) => {
    const { value: motivo } = await Swal.fire({
      title: `Anular ${nombreTipo(c.tipo).toLowerCase()} ${c.numero}`, text: "Sale de la cuenta del proveedor; lo que se le había pagado queda a cuenta.",
      input: "text", inputPlaceholder: "Motivo", showCancelButton: true, confirmButtonText: "Anular", cancelButtonText: "Cancelar",
      confirmButtonColor: "#dc3545", inputValidator: (v) => (!v?.trim() ? "Poné el motivo." : undefined),
    });
    if (!motivo) return;
    try {
      await anularComprobanteProveedor(c._id, motivo);
      leer();
    } catch (e) {
      Swal.fire("Error", e.message, "error");
    }
  };
  const excel = () => exportarTablaExcel({
    filas: visibles, nombreHoja: "Comprobantes", nombreArchivo: `comprobantes-proveedores-${empresa}`,
    columnas: [
      { header: "Fecha", valor: (c) => fechaUTC(c.fecha) },
      { header: "Tipo", valor: (c) => nombreTipo(c.tipo) },
      { header: "Número", valor: (c) => `${c.letra ? `${c.letra} ` : ""}${c.numero}` },
      { header: "Proveedor", valor: (c) => c.proveedorNombre },
      { header: "Vence", valor: (c) => (c.vencimiento ? fechaUTC(c.vencimiento) : "") },
      { header: "Total", valor: (c) => (c.tipo === "nota_credito" ? -c.total : c.total) },
      { header: "Falta pagar", valor: (c) => (c.estado === "anulado" || c.tipo === "nota_credito" ? "" : c.pendiente ?? "") },
      { header: "Estado", valor: (c) => (c.estado === "anulado" ? "Anulado" : "") },
      { header: "Cargó", valor: (c) => c.registradoPor?.nombreUsuario || "" },
    ],
  });

  return (
    <div>
      <div className="d-flex flex-wrap align-items-center gap-2 mb-3">
        <div className="small text-muted">Las facturas de los proveedores son la deuda que después se paga en "Pago a proveedores".</div>
        <div className="ms-auto d-flex gap-2">
          <BotonExcel onClick={excel} disabled={visibles.length === 0} />
          <button className="btn btn-primary" onClick={() => setCargar(true)} disabled={!ctes}>
            <i className="bi bi-file-earmark-plus me-1"></i>Cargar comprobante
          </button>
        </div>
      </div>

      <div className="d-flex flex-wrap gap-2 align-items-end mb-3">
        <div><label className="form-label small mb-0">Desde</label><input type="date" className="form-control form-control-sm" value={desde} onChange={(e) => setDesde(e.target.value)} /></div>
        <div><label className="form-label small mb-0">Hasta</label><input type="date" className="form-control form-control-sm" value={hasta} onChange={(e) => setHasta(e.target.value)} /></div>
        <div>
          <label className="form-label small mb-0">Proveedor</label>
          <select className="form-select form-select-sm" value={proveedor} onChange={(e) => setProveedor(e.target.value)}>
            <option value="">Todos</option>
            {deEmpresa.map((p) => <option key={p._id} value={p._id}>{p.razonSocial}</option>)}
          </select>
        </div>
        <div>
          <label className="form-label small mb-0">Tipo</label>
          <select className="form-select form-select-sm" value={tipo} onChange={(e) => setTipo(e.target.value)}>
            <option value="">Todos</option>
            {(ctes?.tiposComprobante || []).map((t) => <option key={t.key} value={t.key}>{t.etiqueta}</option>)}
          </select>
        </div>
        <div className="form-check mb-1">
          <input className="form-check-input" type="checkbox" id="compAnulados" checked={verAnulados} onChange={(e) => setVerAnulados(e.target.checked)} />
          <label className="form-check-label small" htmlFor="compAnulados">Ver anulados</label>
        </div>
      </div>

      <div className="d-flex flex-wrap gap-2 mb-3">
        <div className="card card-body py-2 flex-grow-0"><div className="small text-muted">Cargado en el período</div><div className="fs-5 fw-bold">{pesos(totalFacturado)}</div></div>
        <div className="card card-body py-2 flex-grow-0"><div className="small text-muted">De eso, falta pagar</div><div className={`fs-5 fw-bold ${totalPendiente > 0 ? "text-danger" : ""}`}>{pesos(totalPendiente)}</div></div>
      </div>

      {cargando ? <div className="text-center py-5"><span className="spinner-border"></span></div>
        : visibles.length === 0 ? <div className="alert alert-light border">No hay comprobantes cargados en el período.</div> : (
          <div className="table-responsive">
            <table className="table table-sm table-hover align-middle">
              <thead className="table-light">
                <tr><th>Fecha</th><th>Tipo</th><th>Número</th><th>Proveedor</th><th>Vence</th><th className="text-end">Total</th><th className="text-end">Falta pagar</th><th>Cargó</th><th></th></tr>
              </thead>
              <tbody>
                {visibles.map((c) => {
                  const anulado = c.estado === "anulado";
                  const nc = c.tipo === "nota_credito";
                  const vencido = !anulado && !nc && c.pendiente > 0 && c.vencimiento && new Date(c.vencimiento) < new Date();
                  return (
                    <tr key={c._id} className={anulado ? "text-muted text-decoration-line-through" : ""}>
                      <td className="small">{fechaUTC(c.fecha)}</td>
                      <td className="small">{nombreTipo(c.tipo)}{anulado && <span className="badge bg-secondary ms-1">anulado</span>}</td>
                      <td className="fw-semibold">{c.letra ? `${c.letra} ` : ""}{c.numero}</td>
                      <td>{c.proveedorNombre}</td>
                      <td className={`small ${vencido ? "text-danger fw-semibold" : ""}`}>{c.vencimiento ? fechaUTC(c.vencimiento) : "—"}{vencido && " (vencida)"}</td>
                      <td className="text-end">{nc ? `−${pesos(c.total)}` : pesos(c.total)}</td>
                      <td className="text-end fw-semibold">
                        {anulado || nc ? "" : c.pendiente > 0 ? pesos(c.pendiente) : <span className="badge bg-success">pagada</span>}
                      </td>
                      <td className="small">{c.registradoPor?.nombreUsuario || ""}{c.createdAt && <div className="text-muted">{formatearFechaLocal(c.createdAt)}</div>}</td>
                      <td className="text-end">
                        {!anulado && <button className="btn btn-sm btn-outline-danger" title="Anular" onClick={() => anular(c)}><i className="bi bi-x-circle"></i></button>}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      {cargar && ctes && (
        <CargarComprobanteModal empresa={empresa} proveedores={proveedores} tipos={ctes.tiposComprobante} letras={ctes.letras}
          onClose={() => setCargar(false)} onGuardado={() => { setCargar(false); leer(); }} />
      )}
    </div>
  );
};

export default ComprobantesProveedores;
