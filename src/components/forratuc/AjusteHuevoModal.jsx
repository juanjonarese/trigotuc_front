import React, { useEffect, useState } from "react";
import Swal from "sweetalert2";
import { ajustarHuevosForratuc, listarAjustesHuevoForratuc, anularAjusteHuevoForratuc } from "../../services/api";
import { formatearFechaLocal } from "../../utils/dateUtils";
import { avisarPedidoAjuste } from "../../utils/pedidoAjuste";

/**
 * Ajuste del huevo al conteo (2026-12-09, pendiente del 07/12: "que Lourdes pueda
 * ajustar el huevo sola"). Se cargan los MAPLES CONTADOS de cada huevo y sale la
 * diferencia (lo más viejo primero) como una salida de huevos SH-. Solo baja: el
 * huevo entra por los remitos de la granja. Abajo, los últimos ajustes para anular.
 */
const fmt = (n) => Number(n || 0).toLocaleString("es-AR");

const AjusteHuevoModal = ({ huevos = [], onClose, onGuardado }) => {
  const [contados, setContados] = useState({});
  const [observaciones, setObservaciones] = useState("");
  const [saving, setSaving] = useState(false);
  const [ajustes, setAjustes] = useState([]);

  const leerAjustes = () => listarAjustesHuevoForratuc().then(setAjustes).catch(() => setAjustes([]));
  useEffect(() => { leerAjustes(); }, []);

  const filas = huevos.map((h) => {
    const v = contados[h.producto];
    const cargado = v !== undefined && v !== "";
    const quedan = cargado ? Number(v) * h.huevosPorMaple : null;
    return { ...h, cargado, quedan, sale: cargado ? h.huevos - quedan : null };
  });
  const hayError = filas.some((f) => f.cargado && (f.sale < 0 || !Number.isInteger(Number(contados[f.producto]))));

  const guardar = async () => {
    if (!observaciones.trim()) { Swal.fire("Falta la causa", "Escribí por qué hay diferencia.", "warning"); return; }
    setSaving(true);
    try {
      const s = await ajustarHuevosForratuc({
        conteo: Object.fromEntries(filas.filter((f) => f.cargado).map((f) => [f.producto, Number(contados[f.producto])])),
        observaciones,
      });
      if (await avisarPedidoAjuste(s)) { onGuardado(); return; } // 14/12: pedido al superadmin
      await Swal.fire({ icon: "success", title: `Ajuste ${s.numeroSalida} registrado`, text: `Salieron ${fmt(s.huevosTotales)} huevos.` });
      onGuardado();
    } catch (err) {
      Swal.fire("No se pudo ajustar", err.message, "warning");
    } finally {
      setSaving(false);
    }
  };

  const anular = async (a) => {
    const { value, isConfirmed } = await Swal.fire({
      title: `¿Anular el ajuste ${a.numeroSalida}?`, text: "Los huevos vuelven al stock.", input: "text", inputLabel: "Motivo",
      showCancelButton: true, confirmButtonText: "Sí, anular", cancelButtonText: "No", confirmButtonColor: "#d33",
      inputValidator: (v) => (!v?.trim() ? "Escribí el motivo." : undefined),
    });
    if (!isConfirmed) return;
    try {
      await anularAjusteHuevoForratuc(a._id, value.trim());
      onGuardado();
    } catch (err) {
      Swal.fire("No se pudo anular", err.message, "warning");
    }
  };

  return (
    <>
      <div className="modal d-block" tabIndex="-1">
        <div className="modal-dialog modal-lg">
          <form className="modal-content" onSubmit={(e) => { e.preventDefault(); guardar(); }}>
            <div className="modal-header">
              <h5 className="modal-title">Ajustar huevo al conteo</h5>
              <button type="button" className="btn-close" onClick={onClose} disabled={saving}></button>
            </div>
            <div className="modal-body">
              <div className="small text-muted mb-2">
                Cargá los maples que contaste en el depósito. Sale la diferencia, lo más viejo primero. Solo baja:
                el huevo entra por los remitos de la granja.
              </div>
              {huevos.length === 0 ? (
                <div className="alert alert-light border small">No hay huevo en el stock.</div>
              ) : (
                <table className="table table-sm align-middle">
                  <thead>
                    <tr><th>Huevo</th><th className="text-end">Sistema</th><th style={{ width: "8rem" }}>Contados (maples)</th><th className="text-end">Sale</th></tr>
                  </thead>
                  <tbody>
                    {filas.map((f) => (
                      <tr key={f.producto}>
                        <td>{f.etiqueta}<div className="small text-muted">maple de {f.huevosPorMaple}</div></td>
                        <td className="text-end">{fmt(f.maples)} maples<div className="small text-muted">{fmt(f.huevos)} huevos</div></td>
                        <td>
                          <input type="number" min="0" step="1" className="form-control form-control-sm" value={contados[f.producto] ?? ""}
                            placeholder="—" onChange={(e) => setContados((c) => ({ ...c, [f.producto]: e.target.value }))} />
                        </td>
                        <td className={`text-end ${f.sale < 0 ? "text-danger" : ""}`}>
                          {f.cargado ? (f.sale < 0 ? "Contaron más que el sistema" : `${fmt(f.sale)} huevos`) : ""}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              )}
              <input className="form-control form-control-sm" placeholder="Causa de la diferencia (obligatoria)" value={observaciones}
                onChange={(e) => setObservaciones(e.target.value)} />

              {ajustes.length > 0 && (
                <>
                  <div className="fw-semibold small mt-3 mb-1">Últimos ajustes de huevo</div>
                  <table className="table table-sm small mb-0">
                    <tbody>
                      {ajustes.map((a) => (
                        <tr key={a._id} className={a.anulada ? "text-muted text-decoration-line-through" : ""}>
                          <td>{a.numeroSalida}</td>
                          <td>{formatearFechaLocal(a.fecha)}</td>
                          <td>{(a.conteo || []).map((c) => `${c.nombre}: ${fmt(c.maples)} maples`).join(" · ")}</td>
                          <td className="text-end">−{fmt(a.huevosTotales)} huevos</td>
                          <td className="text-muted">{a.registradoPor?.nombreUsuario}</td>
                          <td className="text-end">
                            {!a.anulada && (
                              <button type="button" className="btn btn-link btn-sm text-danger p-0" title="Anular" onClick={() => anular(a)}>
                                <i className="bi bi-x-circle"></i>
                              </button>
                            )}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </>
              )}
            </div>
            <div className="modal-footer">
              <button type="button" className="btn btn-secondary" onClick={onClose} disabled={saving}>Cerrar</button>
              <button type="submit" className="btn btn-danger" disabled={saving || hayError || !filas.some((f) => f.cargado)}>
                {saving ? "Guardando…" : "Ajustar"}
              </button>
            </div>
          </form>
        </div>
      </div>
      <div className="modal-backdrop show"></div>
    </>
  );
};

export default AjusteHuevoModal;
