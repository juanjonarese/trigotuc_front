import React, { useEffect, useMemo, useState } from "react";
import Swal from "sweetalert2";
import BotonExcel from "../BotonExcel";
import PagoProveedorModal from "./PagoProveedorModal";
import PagoTerceroModal from "./PagoTerceroModal";
import { conMediosTercero } from "../../utils/pagoTercero";
import { nombreEmpresa } from "../../utils/empresas";
import { obtenerConstantesProveedores, obtenerProveedores, obtenerPagosProveedores, anularPagoProveedor, obtenerSaldosEntreEmpresas } from "../../services/api";
import { formatearFechaLocal, obtenerFechaHoy } from "../../utils/dateUtils";
import { imprimirOrdenPago } from "../../utils/forratuc/imprimirForratuc";
import { exportarTablaExcel } from "../../utils/exportarExcel";

/**
 * Solapa "Pago a proveedores" de Proveedores (2026-12-14, pedido del usuario; en desarrollo: solo
 * superadmin). Las órdenes de pago OP- de UNA empresa (`empresa`: /avicola/… o
 * /forratuc/…) por fecha y proveedor: registrar (elige qué facturas cancela),
 * reimprimir y anular. No toca la caja (decisión del usuario).
 */
const pesos = (n) => Number(n || 0).toLocaleString("es-AR", { style: "currency", currency: "ARS" });
const primeroDelMes = () => `${obtenerFechaHoy().slice(0, 8)}01`;

const PagosProveedores = ({ empresa }) => {
  const [ctes, setCtes] = useState(null);
  const [proveedores, setProveedores] = useState([]);
  const [pagos, setPagos] = useState([]);
  const [desde, setDesde] = useState(primeroDelMes());
  const [hasta, setHasta] = useState(obtenerFechaHoy());
  const [proveedor, setProveedor] = useState("");
  const [verAnulados, setVerAnulados] = useState(false);
  const [cargando, setCargando] = useState(true);
  const [pagando, setPagando] = useState(false);

  const cargarPagos = async () => {
    setCargando(true);
    try {
      setPagos(await obtenerPagosProveedores(empresa, desde, hasta, { proveedor }));
    } catch (e) {
      Swal.fire("Error", e.message || "No se pudieron leer los pagos.", "error");
    } finally {
      setCargando(false);
    }
  };
  // Cliente que le pagó a un proveedor (14/12) y lo que una empresa le debe a otra por eso.
  const [terceros, setTerceros] = useState(false);
  const [entreEmpresas, setEntreEmpresas] = useState([]);
  const leerEntreEmpresas = () => obtenerSaldosEntreEmpresas().then(setEntreEmpresas).catch(() => {});
  useEffect(() => { leerEntreEmpresas(); }, []);

  useEffect(() => {
    Promise.all([obtenerConstantesProveedores(), obtenerProveedores()])
      .then(([c, p]) => { setCtes(c); setProveedores(p); })
      .catch((e) => Swal.fire("Error", e.message, "error"));
  }, []);
  // eslint-disable-next-line react-hooks/exhaustive-deps
  useEffect(() => { cargarPagos(); }, [desde, hasta, proveedor]);

  const deEmpresa = useMemo(() => proveedores.filter((p) => !(p.empresas || []).length || p.empresas.includes(empresa)), [proveedores, empresa]);
  const nombresMedios = conMediosTercero(ctes?.mediosPago || []);
  const medio = (k) => nombresMedios.find((m) => m.key === k)?.etiqueta || k;
  const visibles = pagos.filter((p) => verAnulados || p.estado !== "anulado");
  const total = visibles.filter((p) => p.estado !== "anulado").reduce((a, p) => a + p.total, 0);
  const porMedio = {};
  for (const p of visibles) if (p.estado !== "anulado") for (const x of p.pagos || []) porMedio[x.medio] = (porMedio[x.medio] || 0) + x.importe;

  const imprimir = (p) => imprimirOrdenPago(p, { medios: nombresMedios, proveedor: proveedores.find((x) => String(x._id) === String(p.proveedor)) });
  const anular = async (p) => {
    const { value: motivo } = await Swal.fire({
      title: `Anular la orden de pago ${p.numero}`, text: "La deuda vuelve a la cuenta del proveedor.", input: "text", inputPlaceholder: "Motivo",
      showCancelButton: true, confirmButtonText: "Anular", cancelButtonText: "Cancelar", confirmButtonColor: "#dc3545",
      inputValidator: (v) => (!v?.trim() ? "Poné el motivo." : undefined),
    });
    if (!motivo) return;
    try {
      await anularPagoProveedor(p._id, motivo);
      cargarPagos();
    } catch (e) {
      Swal.fire("Error", e.message, "error");
    }
  };
  const excel = () => exportarTablaExcel({
    filas: visibles, nombreHoja: "Pagos", nombreArchivo: `pagos-proveedores-${empresa}`,
    columnas: [
      { header: "Fecha", valor: (p) => formatearFechaLocal(p.fecha) },
      { header: "Orden", valor: (p) => p.numero },
      { header: "Estado", valor: (p) => (p.estado === "anulado" ? "Anulado" : "") },
      { header: "Proveedor", valor: (p) => p.proveedorNombre },
      { header: "Medios", valor: (p) => (p.pagos || []).map((x) => `${medio(x.medio)} ${pesos(x.importe)}`).join(" + ") },
      { header: "Cancela", valor: (p) => (p.imputaciones || []).map((i) => i.numero).join(", ") || "A cuenta" },
      { header: "Total", valor: (p) => p.total },
      { header: "Usuario", valor: (p) => p.registradoPor?.nombreUsuario || "" },
    ],
  });

  return (
    <>
      <div>
        <div className="d-flex flex-wrap align-items-center gap-2 mb-3">
          <div className="small text-muted">Las órdenes de pago del período: elegís qué comprobantes cancela cada una.</div>
          <div className="ms-auto d-flex gap-2">
            <BotonExcel onClick={excel} disabled={visibles.length === 0} />
            <button className="btn btn-outline-primary" onClick={() => setTerceros(true)} title="El cliente le transfirió directo al proveedor">
              <i className="bi bi-arrow-left-right me-1"></i>Lo pagó un cliente
            </button>
            <button className="btn btn-success" onClick={() => setPagando(true)} disabled={!ctes}><i className="bi bi-plus-lg me-1"></i>Registrar pago</button>
          </div>
        </div>
        {entreEmpresas.map((e) => (
          <div key={`${e.debe}-${e.aFavorDe}`} className="alert alert-warning py-2 small">
            <i className="bi bi-arrow-left-right me-1"></i>
            Por clientes que les pagaron a proveedores de otra empresa: <b>{nombreEmpresa(e.debe)}</b> le debe a <b>{nombreEmpresa(e.aFavorDe)}</b>{" "}
            <b>{Number(e.total).toLocaleString("es-AR", { style: "currency", currency: "ARS" })}</b>.
          </div>
        ))}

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
          <div className="form-check mb-1">
            <input className="form-check-input" type="checkbox" id="verAnulados" checked={verAnulados} onChange={(e) => setVerAnulados(e.target.checked)} />
            <label className="form-check-label small" htmlFor="verAnulados">Ver anulados</label>
          </div>
        </div>

        <div className="d-flex flex-wrap gap-2 mb-3">
          <div className="card card-body py-2 flex-grow-0"><div className="small text-muted">Total pagado</div><div className="fs-5 fw-bold">{pesos(total)}</div></div>
          {Object.entries(porMedio).map(([k, v]) => (
            <div key={k} className="card card-body py-2 flex-grow-0"><div className="small text-muted">{medio(k)}</div><div className="fw-semibold">{pesos(v)}</div></div>
          ))}
        </div>

        {cargando ? <div className="text-center py-5"><span className="spinner-border"></span></div>
          : visibles.length === 0 ? <div className="alert alert-light border">No hay pagos en el período.</div> : (
            <div className="table-responsive">
              <table className="table table-sm table-hover align-middle">
                <thead className="table-light">
                  <tr><th>Fecha</th><th>Orden</th><th>Proveedor</th><th>Medios</th><th>Cancela</th><th className="text-end">Total</th><th>Usuario</th><th></th></tr>
                </thead>
                <tbody>
                  {visibles.map((p) => (
                    <tr key={p._id} className={p.estado === "anulado" ? "text-muted text-decoration-line-through" : ""}>
                      <td className="small">{formatearFechaLocal(p.fecha)}</td>
                      <td className="fw-semibold">{p.numero}{p.estado === "anulado" && <span className="badge bg-secondary ms-1">anulado</span>}</td>
                      <td>{p.proveedorNombre}</td>
                      <td className="small">{(p.pagos || []).map((x) => medio(x.medio)).join(" + ")}</td>
                      <td className="small">{(p.imputaciones || []).map((i) => i.numero).join(", ") || <span className="text-muted">A cuenta</span>}</td>
                      <td className="text-end fw-semibold">{pesos(p.total)}</td>
                      <td className="small">{p.registradoPor?.nombreUsuario || ""}</td>
                      <td className="text-end text-nowrap">
                        <button className="btn btn-sm btn-outline-secondary me-1" title="Imprimir" onClick={() => imprimir(p)}><i className="bi bi-printer"></i></button>
                        {p.estado !== "anulado" && (
                          <button className="btn btn-sm btn-outline-danger" title="Anular" onClick={() => anular(p)}><i className="bi bi-x-circle"></i></button>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
      </div>
      {terceros && (
        <PagoTerceroModal empresaCliente={empresa} empresaProveedor={empresa} onClose={() => setTerceros(false)}
          onGuardado={() => { setTerceros(false); cargarPagos(); leerEntreEmpresas(); }} />
      )}
      {pagando && ctes && (
        <PagoProveedorModal empresa={empresa} proveedores={proveedores} mediosPago={ctes.mediosPago}
          onClose={() => setPagando(false)} onRegistrado={() => { setPagando(false); cargarPagos(); }} />
      )}
    </>
  );
};

export default PagosProveedores;
