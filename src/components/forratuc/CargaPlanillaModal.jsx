import React, { useState } from "react";
import { obtenerFechaHoy } from "../../utils/dateUtils";

/**
 * Cargar lo producido de una PLANILLA DE DOSIFICACIÓN (2026-11-21): una tanda.
 * Lo usa Producción (y la Planta). Los insumos salen por las BACHADAS hechas ×
 * kg por bachada de la fórmula (decisión del usuario):
 *   · en bolsa  → las bolsas que salieron (vacío = las estima el back de las
 *                 bachadas, 04/12); desde el 04/12 NO entran al stock del
 *                 Depósito Producción, pedido del usuario: solo quedan en la planilla);
 *   · a granel  → solo las bachadas: queda LISTA PARA CARGAR; el camión se carga
 *                 después (a la noche) con el peso de la balanza (PlanillasProduccion).
 * Desde el 02/12 (pedido del usuario: "que solo pongan las cantidades") no
 * lleva el cuadro de insumos (lote / usa / hay): los insumos se descuentan igual
 * en el back, aunque queden en negativo.
 *
 * Props: orden, saving, onClose(), onGuardar(data) — data va tal cual a la API.
 */
const fmt = (n, dec = 2) => Number(n || 0).toLocaleString("es-AR", { maximumFractionDigits: dec });
const redondear = (n) => Math.round(n * 100) / 100;

const CargaPlanillaModal = ({ orden, saving, onClose, onGuardar }) => {
  const faltan = redondear(orden.bachadas - (orden.bachadasHechas || 0));
  const granel = orden.envase === "granel";
  const [f, setF] = useState({ fecha: obtenerFechaHoy(), bachadas: String(faltan), bolsas: "", observaciones: "" });
  const set = (c) => setF((x) => ({ ...x, ...c }));

  const bach = Number(f.bachadas) || 0;
  const kgTeorico = redondear(bach * orden.kgBachada);
  const bolsasEsperadas = !granel && orden.kgPorBolsa ? Math.floor(kgTeorico / orden.kgPorBolsa) : null;

  const guardar = (e) => {
    e.preventDefault();
    onGuardar({
      fecha: f.fecha, bachadas: bach, observaciones: f.observaciones,
      // Vacío = las estima el back de las bachadas (04/12).
      ...(granel || f.bolsas === "" ? {} : { bolsas: Number(f.bolsas) }),
    });
  };

  return (
    <>
      <div className="modal d-block" tabIndex="-1" role="dialog">
        <div className="modal-dialog modal-lg" role="document">
          <form className="modal-content" onSubmit={guardar}>
            <div className="modal-header">
              <h5 className="modal-title">
                Cargar producción — {orden.numero}
                <div className="small text-muted fw-normal">{orden.productoNombre}</div>
              </h5>
              <button type="button" className="btn-close" onClick={onClose} disabled={saving}></button>
            </div>
            <div className="modal-body">
              <div className="row g-3">
                <div className="col-6 col-md-3">
                  <label className="form-label fw-semibold small mb-1">Fecha</label>
                  <input type="date" className="form-control" max={obtenerFechaHoy()} value={f.fecha} onChange={(e) => set({ fecha: e.target.value })} required />
                </div>
                <div className="col-6 col-md-3">
                  <label className="form-label fw-semibold small mb-1">Bachadas hechas</label>
                  <input type="number" min="0.01" step="0.01" max={faltan} className="form-control" value={f.bachadas} required
                    onChange={(e) => set({ bachadas: e.target.value })} />
                  <div className="form-text">Faltan {fmt(faltan)} de {fmt(orden.bachadas)}.</div>
                </div>
                {granel ? (
                  <div className="col-12 col-md-6">
                    <div className="alert alert-info small py-2 mb-0">
                      <i className="bi bi-truck me-1"></i>
                      {fmt(kgTeorico)} kg a granel. Queda <strong>listo para cargar</strong>: cuando el camión cargue, se anota el peso de la balanza y sale a {orden.galpones?.length ? `los galpones ${orden.galpones.join(", ")}` : "la granja"}.
                    </div>
                  </div>
                ) : (
                  <div className="col-12 col-md-6">
                    <label className="form-label fw-semibold small mb-1">Bolsas que salieron <span className="text-muted fw-normal">(si no se sabe, dejalo vacío)</span></label>
                    <input type="number" min="1" step="1" className="form-control" value={f.bolsas} autoFocus
                      placeholder={bolsasEsperadas != null ? `${fmt(bolsasEsperadas, 0)} (estimadas)` : ""}
                      onChange={(e) => set({ bolsas: e.target.value })} />
                    <div className="form-text">
                      {fmt(kgTeorico)} kg ≈ {fmt(bolsasEsperadas, 0)} bolsas de {fmt(orden.kgPorBolsa)} kg. Vacío = se anotan las estimadas. Por ahora las bolsas no entran al stock del depósito (solo quedan anotadas en la planilla).
                    </div>
                  </div>
                )}
                <div className="col-12">
                  <input className="form-control form-control-sm" placeholder="Observaciones (opcional)" value={f.observaciones}
                    onChange={(e) => set({ observaciones: e.target.value })} />
                </div>
              </div>
            </div>
            <div className="modal-footer">
              <button type="button" className="btn btn-outline-secondary" onClick={onClose} disabled={saving}>Cancelar</button>
              <button type="submit" className="btn btn-success" disabled={saving}>
                {saving ? <span className="spinner-border spinner-border-sm me-1"></span> : <i className="bi bi-check-lg me-1"></i>}
                {granel ? "Listo para cargar" : "Cargar bolsas"}
              </button>
            </div>
          </form>
        </div>
      </div>
      <div className="modal-backdrop show"></div>
    </>
  );
};

export default CargaPlanillaModal;
