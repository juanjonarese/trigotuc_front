import React, { useState } from "react";
import { recibirRemitoHuevos } from "../services/api";
import { formatearFechaLocal } from "../utils/dateUtils";
import {
  formatearNumero,
  textoDesglose,
  TIPOS_HUEVO,
  TIPOS_HUEVO_INCUBABLES,
  CLASES_REMITO,
  etiquetaClaseRemito,
  remitoLlevaApi,
} from "../utils/reproductoresUtils";
import { escapeHtml } from "../utils/escapeHtml";
import { tienePermiso } from "../utils/permisos";
import Swal from "sweetalert2";

/**
 * Remito cargado que todavía no entró al stock de Trigotuc:
 *  - los de API (2026-12-28): esperan que el responsable de la incubadora controle
 *    las cantidades y los valide: entra lo que contó y la diferencia queda registrada.
 *    En el de API + consumo (2026-12-30) el consumo ya entró al cargarlo: se
 *    muestran y se cuentan solo las líneas de API;
 *  - los que cargó la GRANJA y quedaron en viaje (hasta el 2026-12-26): se reciben
 *    escribiendo el código de envío anotado en el papel.
 */

const incubablesDe = (remito) =>
  (remito.lineas || [])
    .filter((l) => TIPOS_HUEVO_INCUBABLES.includes(l.tipo))
    .reduce((s, l) => s + l.huevos, 0);

const RemitoEnViaje = ({ remito, constantes, onRecibido }) => {
  const [saving, setSaving] = useState(false);
  // El API lo valida el responsable de la incubadora: controla (y corrige) las cantidades.
  const esApi = remitoLlevaApi(remito.clase);
  const esMixto = remito.clase === "mixto";
  const puede = !esApi || tienePermiso("repro.recepcion-huevos.validar-api");
  const conControl = esApi && puede;
  const [contados, setContados] = useState(() => (remito.lineas || []).map((l) => String(l.huevos)));
  const contado = (i) => Number(contados[i]) || 0;
  // Las líneas que se controlan acá, con su índice en el remito. En el mixto, solo
  // las de API: el consumo ya entró.
  const visibles = (remito.lineas || [])
    .map((l, i) => ({ ...l, i }))
    .filter((l) => !esMixto || TIPOS_HUEVO_INCUBABLES.includes(l.tipo));
  const totalContado = visibles.reduce((s, l) => s + contado(l.i), 0);
  const hayCambios = visibles.some((l) => contado(l.i) !== l.huevos);
  const totalVisible = visibles.reduce((s, l) => s + l.huevos, 0);
  const entran = conControl ? totalContado : esMixto ? totalVisible : remito.huevosTotales;
  const consumoYaEntro = esMixto ? remito.huevosTotales - totalVisible : 0;
  const datosRecepcion = (codigo) => ({
    codigo,
    lineas: conControl
      ? (remito.lineas || []).map((l, i) => ({
          lote: l.lote?._id || l.lote,
          galpon: l.galpon,
          tipo: l.tipo,
          huevos: contado(i),
        }))
      : undefined,
  });

  const api = conControl ? totalContado : incubablesDe(remito);
  const huevosPorCajon = constantes?.huevosPorCajon ?? 144;
  const clase = CLASES_REMITO.find((c) => c.key === remito.clase);
  // El color de la tarjeta dice de qué es el remito de un vistazo: verde el API,
  // azul el consumo (los mismos colores que en el listado). Los remitos
  // anteriores, con todo junto, quedan en amarillo.
  const color = clase?.clase || "warning";

  // Un remito puede traer varios galpones: se listan para que se pueda
  // controlar contra el papel antes de aceptarlo. Los remitos viejos no
  // guardaban el galpón en la línea: se usa el del plantel.
  const porPlantel = {};
  for (const l of visibles) {
    const galpon = l.galpon ?? l.lote?.galpon;
    const n = `${galpon != null ? `Galpón ${galpon} · ` : ""}#${l.lote?.numeroLote ?? "?"}`;
    if (!porPlantel[n]) porPlantel[n] = [];
    porPlantel[n].push(l);
  }

  const handleRecibir = async () => {
    if (conControl && contados.some((v) => v === "" || !Number.isInteger(Number(v)) || Number(v) < 0)) {
      Swal.fire("Revisá las cantidades", "Poné cuántos huevos llegaron en cada línea (0 si no llegó ninguno).", "warning");
      return;
    }
    const resumen =
      (conControl && hayCambios
        ? `Hay <strong>diferencia</strong>: estaban cargados <strong>${formatearNumero(totalVisible)}</strong> y contaste ` +
          `<strong>${formatearNumero(entran)}</strong>. Queda registrada en el remito; el stock de la granja no cambia.<br/>`
        : "") +
      `Entran <strong>${formatearNumero(entran)}</strong> huevos a Trigotuc` +
      (esApi || (!remito.clase && api > 0)
        ? ` (${formatearNumero(api)} de API incubable).`
        : ".");

    // Sin código (remito anterior): una confirmación como antes.
    if (!remito.requiereCodigo) {
      const { isConfirmed } = await Swal.fire({
        icon: "question",
        title: `¿${esApi ? "Validar" : "Recibir"} el remito ${escapeHtml(remito.numeroRemito)}?`,
        html: resumen,
        showCancelButton: true,
        confirmButtonText: esApi ? "Sí, validar" : "Sí, recibir",
        cancelButtonText: "Cancelar",
      });
      if (!isConfirmed) return;
      setSaving(true);
      try {
        await recibirRemitoHuevos(remito._id, datosRecepcion());
        await terminar();
      } catch (err) {
        Swal.fire("Error", err.message || "No se pudo recibir el remito.", "error");
        setSaving(false);
      }
      return;
    }

    // Con código: se valida en el mismo cartel, así un error de tipeo no obliga
    // a empezar de nuevo.
    const { isConfirmed } = await Swal.fire({
      icon: "question",
      title: `Recibir el remito ${escapeHtml(remito.numeroRemito)}`,
      html:
        `${resumen}<br/>` +
        `<span class="text-muted">Escribí el <strong>código de envío</strong> que figura en el remito de papel.</span>`,
      input: "text",
      inputPlaceholder: "Código de envío",
      inputAttributes: {
        autocapitalize: "characters",
        autocomplete: "off",
        maxlength: "12",
        style: "text-transform:uppercase; letter-spacing:.25em; font-family:monospace; text-align:center",
      },
      showCancelButton: true,
      confirmButtonText: "Recibir",
      cancelButtonText: "Cancelar",
      showLoaderOnConfirm: true,
      allowOutsideClick: () => !Swal.isLoading(),
      preConfirm: async (codigo) => {
        if (!String(codigo || "").trim()) {
          Swal.showValidationMessage("Escribí el código del remito de papel");
          return false;
        }
        try {
          return await recibirRemitoHuevos(remito._id, datosRecepcion(codigo));
        } catch (err) {
          Swal.showValidationMessage(err.message || "No se pudo recibir el remito");
          return false;
        }
      },
    });
    if (!isConfirmed) return;
    setSaving(true);
    await terminar();
  };

  const terminar = async () => {
    await onRecibido();
    Swal.fire({
      icon: "success",
      title: `Remito ${escapeHtml(remito.numeroRemito)} ${esApi ? "validado" : "recibido"}`,
      text: `${formatearNumero(entran)} huevos disponibles en ${esApi ? "la incubadora" : "Trigotuc"}`,
      timer: 2600,
      showConfirmButton: false,
    });
  };

  return (
    <div className="col-12 col-md-6 col-xxl-4">
      <div className={`card shadow-sm h-100 border border-2 border-${color}`}>
        <div
          className={`card-header bg-${color} ${clase ? "text-white" : "text-dark"} d-flex justify-content-between align-items-center gap-2 py-1`}
        >
          <span className="fw-bold text-uppercase">
            <i className={`bi ${clase?.icono || "bi-truck"} me-2`}></i>
            {clase ? clase.label : etiquetaClaseRemito(null)}
          </span>
          <span className="d-flex align-items-center gap-2">
            <span className="fw-semibold">Remito {remito.numeroRemito}</span>
            <span className="badge bg-light text-dark">{esApi ? "A validar" : "En viaje"}</span>
          </span>
        </div>
        <div className={`card-body d-flex flex-column bg-${color}-subtle py-2 px-3 small`}>
          <div className="text-muted small mb-2">
            {formatearFechaLocal(remito.fecha)} · desde {remito.origen || "Cañete"}
            {remito.registradoPor?.nombreUsuario && ` · cargó ${remito.registradoPor.nombreUsuario}`}
          </div>
          {esMixto && consumoYaEntro > 0 && (
            <div className="alert alert-light border py-1 px-2 small mb-2">
              <i className="bi bi-egg me-1 text-primary"></i>
              Trae también <strong>{formatearNumero(consumoYaEntro)}</strong> de consumo, que ya entró a la venta al cargarlo.
              Acá se valida solo el API.
            </div>
          )}

          <div className="row g-2 text-center mb-2">
            <div className="col-6">
              <div className="border rounded px-2 py-1 bg-white lh-sm">
                <div className="text-muted small">Huevos</div>
                <div className="fw-bold fs-6 mb-0">{formatearNumero(entran)}</div>
                <div className="text-muted" style={{ fontSize: ".75rem" }}>
                  {textoDesglose(entran, huevosPorCajon)}
                </div>
              </div>
            </div>
            <div className="col-6">
              <div className="border rounded px-2 py-1 bg-white lh-sm">
                <div className="text-muted small">API incubable</div>
                <div className="fw-bold fs-6 mb-0 text-success">{formatearNumero(api)}</div>
                <div className="text-muted" style={{ fontSize: ".75rem" }}>
                  {esApi ? "entra a la incubadora" : "el resto va a venta"}
                </div>
              </div>
            </div>
          </div>

          <div className="table-responsive mb-2">
            <table className="table table-sm align-middle mb-0">
              <thead className="table-light">
                <tr>
                  <th className="small">Galpón / plantel</th>
                  <th className="small">Tipo</th>
                  <th className="small text-end">Huevos</th>
                </tr>
              </thead>
              <tbody>
                {Object.entries(porPlantel).map(([numeroLote, lineas]) =>
                  lineas.map((l, i) => (
                    <tr key={l.i}>
                      {i === 0 && (
                        <td className="fw-semibold text-nowrap" rowSpan={lineas.length}>
                          {numeroLote}
                        </td>
                      )}
                      <td className="small">
                        {TIPOS_HUEVO.find((t) => t.key === l.tipo)?.label || l.tipo}
                        {TIPOS_HUEVO_INCUBABLES.includes(l.tipo) && (
                          <span className="badge bg-success ms-1" style={{ fontSize: ".65rem" }}>
                            API
                          </span>
                        )}
                      </td>
                      <td className="small text-end fw-semibold">
                        {conControl ? (
                          <>
                            <input
                              type="number"
                              min="0"
                              className={`form-control form-control-sm text-end ms-auto ${
                                contado(l.i) !== l.huevos ? "border-warning" : ""
                              }`}
                              style={{ width: 105 }}
                              value={contados[l.i]}
                              onChange={(e) =>
                                setContados((prev) => prev.map((v, j) => (j === l.i ? e.target.value : v)))
                              }
                              disabled={saving}
                              aria-label={`Huevos que llegaron: ${numeroLote}`}
                            />
                            {contado(l.i) !== l.huevos && (
                              <span className="text-muted fw-normal" style={{ fontSize: ".72rem" }}>
                                cargado {formatearNumero(l.huevos)}
                              </span>
                            )}
                          </>
                        ) : (
                          formatearNumero(l.huevos)
                        )}
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>

          {remito.observaciones && (
            <div className="text-muted small mb-3">
              <i className="bi bi-chat-left-text me-1"></i>
              {remito.observaciones}
            </div>
          )}

          {puede && (
            <button className={`btn btn-sm btn-${color} mt-auto`} onClick={handleRecibir} disabled={saving}>
              {saving && <span className="spinner-border spinner-border-sm me-1"></span>}
              <i className={`bi ${esApi ? "bi-check2-circle" : "bi-box-arrow-in-down"} me-1`}></i>
              {esApi ? "Validar e ingresar" : "Recibir en Trigotuc"}
            </button>
          )}
          <div className={`form-text text-center ${puede ? "mt-1" : "mt-auto"}`}>
            {!puede
              ? "Esperando que lo valide el responsable de la incubadora"
              : esApi && !remito.requiereCodigo
              ? "Controlá las cantidades: si alguna no coincide, poné lo que contaste"
              : remito.requiereCodigo
              ? "Controlá contra el papel y escribí el código de envío"
              : "Controlá contra el papel antes de aceptar"}
          </div>
        </div>
      </div>
    </div>
  );
};

export default RemitoEnViaje;
