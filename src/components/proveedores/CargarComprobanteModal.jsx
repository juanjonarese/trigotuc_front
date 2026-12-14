import React, { useState } from "react";
import Swal from "sweetalert2";
import BuscadorCliente from "../BuscadorCliente";
import { registrarComprobanteProveedor } from "../../services/api";
import { obtenerFechaHoy } from "../../utils/dateUtils";
import { nombreEmpresa } from "../../utils/empresas";

/**
 * Cargar una factura / nota de débito / nota de crédito de un proveedor
 * (2026-12-14). La factura y la nota de débito suben lo que le debemos; la nota
 * de crédito lo baja. Sin vencimiento, el back lo propone con el plazo del proveedor.
 */
const CargarComprobanteModal = ({ empresa, proveedores, proveedorInicial = "", tipos = [], letras = [], onClose, onGuardado }) => {
  const [d, setD] = useState({
    proveedor: proveedorInicial, tipo: "factura", letra: "", numero: "", fecha: obtenerFechaHoy(), vencimiento: "", total: "", observaciones: "",
  });
  const [guardando, setGuardando] = useState(false);
  const set = (k, v) => setD((x) => ({ ...x, [k]: v }));
  const deEmpresa = proveedores.filter((p) => p.activo !== false && (!(p.empresas || []).length || p.empresas.includes(empresa)));

  const guardar = async () => {
    if (!d.proveedor) return Swal.fire("Falta el proveedor", "Elegí de quién es el comprobante.", "warning");
    if (!d.numero.trim()) return Swal.fire("Falta el número", "Poné el número del comprobante.", "warning");
    if (!(Number(d.total) > 0)) return Swal.fire("Falta el importe", "Poné el total del comprobante.", "warning");
    setGuardando(true);
    try {
      const c = await registrarComprobanteProveedor({ ...d, empresa, total: Number(d.total), vencimiento: d.vencimiento || undefined });
      Swal.fire({ icon: "success", title: "Comprobante cargado", timer: 1500, showConfirmButton: false });
      onGuardado?.(c);
    } catch (e) {
      setGuardando(false);
      Swal.fire("Error", e.message || "No se pudo cargar.", "error");
    }
  };

  return (
    <>
      <div className="modal d-block" tabIndex="-1">
        <div className="modal-dialog modal-lg">
          <div className="modal-content">
            <div className="modal-header">
              <h5 className="modal-title"><i className="bi bi-file-earmark-plus me-2"></i>Cargar comprobante del proveedor · {nombreEmpresa(empresa)}</h5>
              <button type="button" className="btn-close" onClick={onClose} disabled={guardando}></button>
            </div>
            <div className="modal-body">
              <div className="row g-2">
                <div className="col-12">
                  <label className="form-label small fw-semibold mb-1">Proveedor</label>
                  <BuscadorCliente clientes={deEmpresa} value={d.proveedor} onChange={(id) => set("proveedor", id)} placeholder="Buscá el proveedor..." />
                </div>
                <div className="col-md-4">
                  <label className="form-label small mb-1">Tipo</label>
                  <select className="form-select" value={d.tipo} onChange={(e) => set("tipo", e.target.value)}>
                    {tipos.map((t) => <option key={t.key} value={t.key}>{t.etiqueta}</option>)}
                  </select>
                </div>
                <div className="col-md-2">
                  <label className="form-label small mb-1">Letra</label>
                  <select className="form-select" value={d.letra} onChange={(e) => set("letra", e.target.value)}>
                    <option value="">—</option>
                    {letras.map((l) => <option key={l} value={l}>{l}</option>)}
                  </select>
                </div>
                <div className="col-md-6">
                  <label className="form-label small mb-1">Número</label>
                  <input className="form-control" value={d.numero} placeholder="0001-00001234" onChange={(e) => set("numero", e.target.value)} />
                </div>
                <div className="col-md-4">
                  <label className="form-label small mb-1">Fecha</label>
                  <input type="date" className="form-control" value={d.fecha} onChange={(e) => set("fecha", e.target.value)} />
                </div>
                {d.tipo !== "nota_credito" && (
                  <div className="col-md-4">
                    <label className="form-label small mb-1">Vencimiento</label>
                    <input type="date" className="form-control" value={d.vencimiento} min={d.fecha} onChange={(e) => set("vencimiento", e.target.value)} />
                    <div className="form-text mt-0">Vacío: la fecha + el plazo del proveedor.</div>
                  </div>
                )}
                <div className="col-md-4">
                  <label className="form-label small mb-1">Total</label>
                  <div className="input-group">
                    <span className="input-group-text">$</span>
                    <input type="number" min="0" step="0.01" className="form-control text-end" value={d.total} onChange={(e) => set("total", e.target.value)} />
                  </div>
                </div>
                <div className="col-12">
                  <label className="form-label small mb-1">Observaciones</label>
                  <input className="form-control" value={d.observaciones} onChange={(e) => set("observaciones", e.target.value)} />
                </div>
              </div>
            </div>
            <div className="modal-footer">
              <button className="btn btn-outline-secondary" onClick={onClose} disabled={guardando}>Cancelar</button>
              <button className="btn btn-primary" onClick={guardar} disabled={guardando}>
                {guardando && <span className="spinner-border spinner-border-sm me-1"></span>}Cargar
              </button>
            </div>
          </div>
        </div>
      </div>
      <div className="modal-backdrop show"></div>
    </>
  );
};

export default CargarComprobanteModal;
