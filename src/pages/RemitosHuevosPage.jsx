import React, { useState, useEffect, useCallback } from "react";
import Layout from "../components/Layout";
import Pagination from "../components/Pagination";
import BotonExcel from "../components/BotonExcel";
import {
  obtenerConstantesReproductores,
  obtenerRemitosHuevos,
  obtenerStockGranja,
  crearRemitoHuevos,
  editarRemitoHuevos,
  anularRemitoHuevos,
} from "../services/api";
import { formatearFechaLocal, ajustarFechaParaGuardar, obtenerFechaHoy } from "../utils/dateUtils";
import {
  formatearNumero,
  textoDesglose,
  TIPOS_HUEVO,
  TIPOS_HUEVO_KEYS,
  etiquetaTipoHuevo,
  sumarTiposHuevo,
  nombreGalpon,
  CLASES_REMITO,
  etiquetaClaseRemito,
} from "../utils/reproductoresUtils";
import { exportarTablaExcel } from "../utils/exportarExcel";
import { escapeHtml } from "../utils/escapeHtml";
import Swal from "sweetalert2";

const ITEMS_POR_PAGINA = 10;

const tiposVacios = () => TIPOS_HUEVO_KEYS.reduce((acc, k) => ({ ...acc, [k]: "" }), {});

const textoGalpon = (constantes, galpon) =>
  galpon == null ? "?" : nombreGalpon(constantes?.galpones, "postura", galpon);

// Galpones de un remito, sin repetir. Los remitos viejos no guardaban el galpón
// en la línea: se toma el del plantel.
const galponesDeRemito = (constantes, remito) =>
  [...new Set(remito.lineas.map((l) => l.galpon ?? l.lote?.galpon).filter((g) => g != null))]
    .sort((a, b) => a - b)
    .map((g) => textoGalpon(constantes, g))
    .join(", ");

// De qué es el remito: API o consumo. Los remitos anteriores al 2026-10-04
// llevaban todo junto. No se elige a quién va: el remito queda en su solapa de
// Recepción de huevos y ahí lo acepta el responsable.
const BadgeClase = ({ clase }) => {
  const c = CLASES_REMITO.find((x) => x.key === clase);
  return c ? (
    <span className={`badge bg-${c.clase}`}>
      <i className={`bi ${c.icono} me-1`}></i>
      {c.label}
    </span>
  ) : (
    <span className="badge bg-light text-muted border">{etiquetaClaseRemito(null)}</span>
  );
};

// El código que la granja escribe en el papel, bien grande para copiarlo sin error.
const mostrarCodigo = (remito) =>
  Swal.fire({
    icon: "info",
    title: `Remito ${escapeHtml(remito.numeroRemito)}`,
    html:
      `<div class="mb-2">Escribí este <strong>código de envío</strong> en el remito de papel:</div>` +
      `<div class="display-5 fw-bold font-monospace border rounded py-2 my-2" style="letter-spacing:.3em">${remito.codigoEnvio}</div>` +
      `<div class="text-muted small">Sin este código no lo pueden recibir en Trigotuc.</div>`,
    confirmButtonText: "Ya lo anoté",
    allowOutsideClick: false,
  });

// ── Modal: carga de un remito ───────────────────────────────────────────────
// El remito es el papel con el que los huevos salen de la granja y entran a
// Trigotuc. Puede llevar varios galpones; de cada uno se dice cuánto va de cada
// tipo. El número es el del talonario: lo carga el usuario.
//
// Cada fila es un GALPÓN (con su plantel): el remito tiene que decir de qué
// galpón salen los huevos. De cada galpón solo se puede mandar lo que tiene en la
// granja: el backend consume FIFO por fecha de recolección de ese galpón.
// Con `remito` el modal edita en vez de cargar. Editar es revertir y volver a
// aplicar: por eso lo que ese remito ya tiene tomado vuelve a contar como
// disponible en la granja, y arranca precargado con sus propias cantidades.
const RemitoModal = ({ stockGranja, constantes, remito, onClose, onGuardado }) => {
  const editando = !!remito;
  // API o consumo (2026-10-04): van en remitos separados. Un remito anterior
  // (sin clase) se sigue editando con todos los tipos.
  const [claseRemito, setClaseRemito] = useState(remito?.clase || null);
  const tiposVisibles = claseRemito
    ? TIPOS_HUEVO.filter((t) => CLASES_REMITO.find((c) => c.key === claseRemito).tipos.includes(t.key))
    : editando
    ? TIPOS_HUEVO
    : [];
  const keysVisibles = tiposVisibles.map((t) => t.key);
  const lineasPrevias = remito?.lineas || [];
  const idLote = (l) => String(l.lote?._id || l.lote);
  // Los remitos viejos no guardaban el galpón en la línea: se toma el del plantel.
  const galponLinea = (l) => l.galpon ?? l.lote?.galpon ?? null;
  // Clave de una fila: galpón + plantel.
  const clave = (galpon, loteId) => `${galpon ?? ""}|${loteId}`;

  const [numeroRemito, setNumeroRemito] = useState(remito?.numeroRemito || "");
  const [fecha, setFecha] = useState(
    remito?.fecha ? String(remito.fecha).slice(0, 10) : obtenerFechaHoy()
  );
  const [observaciones, setObservaciones] = useState(remito?.observaciones || "");
  // { ["galpon|loteId"]: { apiLimpioCinta: "", apiSucio: "", ... } }
  const [cantidades, setCantidades] = useState(() => {
    const inicial = {};
    for (const l of lineasPrevias) {
      const id = clave(galponLinea(l), idLote(l));
      const previo = Number(inicial[id]?.[l.tipo]) || 0;
      inicial[id] = { ...(inicial[id] || tiposVacios()), [l.tipo]: String(previo + l.huevos) };
    }
    return inicial;
  });
  // Lo que se rompió cargando el camión, con la misma forma que `cantidades`.
  // Va aparte porque no es lo mismo que se manda: sale de la granja pero no
  // viaja, así que no entra en el total del remito de papel.
  const [rotos, setRotos] = useState(() => {
    const inicial = {};
    for (const l of lineasPrevias) {
      if (!l.rotosCarga) continue;
      const id = clave(galponLinea(l), idLote(l));
      const previo = Number(inicial[id]?.[l.tipo]) || 0;
      inicial[id] = { ...(inicial[id] || tiposVacios()), [l.tipo]: String(previo + l.rotosCarga) };
    }
    return inicial;
  });
  const [saving, setSaving] = useState(false);

  // Disponible efectivo: lo que hay en la granja MÁS lo que este mismo remito
  // tomó, porque al guardar se devuelve primero.
  const entradas = (() => {
    const mapa = new Map();
    for (const e of stockGranja) {
      const id = clave(e.galpon, String(e.lote));
      mapa.set(id, { ...e, id, lote: String(e.lote), porTipo: { ...e.porTipo } });
    }
    for (const l of lineasPrevias) {
      const galpon = galponLinea(l);
      const id = clave(galpon, idLote(l));
      if (!mapa.has(id)) {
        mapa.set(id, {
          id,
          lote: idLote(l),
          galpon,
          numeroLote: l.numeroLote,
          huevosDisponibles: 0,
          porTipo: TIPOS_HUEVO_KEYS.reduce((acc, k) => ({ ...acc, [k]: 0 }), {}),
        });
      }
      // Vuelve lo que viajó Y lo que se rompió cargando: los dos habían salido
      // de la granja, y al guardar el backend devuelve los dos antes de reaplicar.
      // Menos el faltante que sigue sin cubrir: eso nunca salió de una recolección.
      const e = mapa.get(id);
      const salieron = l.huevos + (l.rotosCarga || 0) - (l.faltante || 0);
      e.porTipo[l.tipo] = (e.porTipo[l.tipo] || 0) + salieron;
      e.huevosDisponibles = (e.huevosDisponibles || 0) + salieron;
    }
    return [...mapa.values()].sort(
      (a, b) => (a.galpon ?? 0) - (b.galpon ?? 0) || a.numeroLote - b.numeroLote
    );
  })();

  const huevosPorCajon = constantes?.huevosPorCajon ?? 144;
  const huevosPorBandeja = constantes?.huevosPorBandeja ?? 12;

  const valor = (id, tipo) => cantidades[id]?.[tipo] ?? "";
  const cantidad = (id, tipo) => Number(valor(id, tipo)) || 0;
  const valorRoto = (id, tipo) => rotos[id]?.[tipo] ?? "";
  const cantidadRota = (id, tipo) => Number(valorRoto(id, tipo)) || 0;

  const handleCantidad = (id, tipo, value) =>
    setCantidades((prev) => ({
      ...prev,
      [id]: { ...(prev[id] || tiposVacios()), [tipo]: value },
    }));

  const handleRoto = (id, tipo, value) =>
    setRotos((prev) => ({
      ...prev,
      [id]: { ...(prev[id] || tiposVacios()), [tipo]: value },
    }));

  const etiquetaGalpon = (galpon) =>
    galpon == null ? "Galpón ?" : nombreGalpon(constantes?.galpones, "postura", galpon);

  // Carga de una vez todo lo que ese galpón tiene en la granja. Si ya hay rotos
  // anotados se descuentan: el resto es lo que puede viajar.
  const cargarTodo = (entrada) =>
    setCantidades((prev) => ({
      ...prev,
      [entrada.id]: TIPOS_HUEVO_KEYS.reduce((acc, k) => {
        if (!keysVisibles.includes(k)) return { ...acc, [k]: prev[entrada.id]?.[k] ?? "" };
        const viajan = (entrada.porTipo[k] || 0) - cantidadRota(entrada.id, k);
        return { ...acc, [k]: viajan > 0 ? String(viajan) : "" };
      }, {}),
    }));

  // Líneas efectivas del remito y lo que supera lo cargado en la granja.
  // Lo que sale del galpón es lo que viaja MÁS lo que se rompió cargándolo: el
  // control es contra esa suma, no contra lo que viaja.
  // Desde el 18/12 pasarse NO bloquea: es el FALTANTE de recolección (huevos
  // juntados pero sin cargar), que hay que cargar en Recolección dentro de 24 hs.
  const lineas = [];
  const excedidos = [];
  for (const entrada of entradas) {
    for (const tipo of keysVisibles) {
      const huevos = cantidad(entrada.id, tipo);
      const rotosCarga = cantidadRota(entrada.id, tipo);
      if (huevos <= 0 && rotosCarga <= 0) continue;
      const faltan = huevos + rotosCarga - (entrada.porTipo[tipo] || 0);
      if (faltan > 0)
        excedidos.push(`${etiquetaGalpon(entrada.galpon)} ${etiquetaTipoHuevo(tipo)}: faltan ${formatearNumero(faltan)}`);
      lineas.push({
        lote: entrada.lote,
        galpon: entrada.galpon,
        numeroLote: entrada.numeroLote,
        tipo,
        huevos,
        rotosCarga,
      });
    }
  }

  const totalesPorTipo = TIPOS_HUEVO_KEYS.reduce(
    (acc, k) => ({ ...acc, [k]: lineas.filter((l) => l.tipo === k).reduce((s, l) => s + l.huevos, 0) }),
    {}
  );
  const huevosTotales = sumarTiposHuevo(totalesPorTipo);
  const rotosTotales = lineas.reduce((s, l) => s + l.rotosCarga, 0);

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!claseRemito && !editando) {
      Swal.fire("¿API o consumo?", "Elegí qué lleva el remito: van en remitos separados.", "warning");
      return;
    }
    if (!numeroRemito.trim()) {
      Swal.fire("Falta el número", "Cargá el número del remito de papel.", "warning");
      return;
    }
    if (lineas.length === 0) {
      Swal.fire("Remito vacío", "Cargá cuántos huevos salen de al menos un galpón.", "warning");
      return;
    }
    if (huevosTotales === 0) {
      Swal.fire(
        "No viaja nada",
        "Todo lo cargado figura como roto. Si no salió ningún huevo no hay remito.",
        "warning"
      );
      return;
    }
    if (excedidos.length > 0) {
      const { isConfirmed } = await Swal.fire({
        icon: "warning",
        title: "Remito con faltante de recolección",
        html:
          `Estos huevos todavía no están cargados en Recolección:<br/><strong>${excedidos.map(escapeHtml).join("<br/>")}</strong>` +
          `<div class="mt-3">El remito sale igual, pero hay <strong>24 hs</strong> para cargar esas recolecciones. ` +
          `Si no, <strong>no se va a poder emitir ningún remito nuevo</strong> hasta completarlas.</div>`,
        showCancelButton: true,
        confirmButtonText: "Emitir igual",
        cancelButtonText: "Volver",
      });
      if (!isConfirmed) return;
    }

    setSaving(true);
    try {
      const payload = {
        numeroRemito: numeroRemito.trim(),
        ...(claseRemito ? { clase: claseRemito } : {}),
        fecha: ajustarFechaParaGuardar(fecha),
        lineas: lineas.map(({ lote, galpon, tipo, huevos, rotosCarga }) => ({
          lote,
          galpon,
          tipo,
          huevos,
          rotosCarga,
        })),
        observaciones: observaciones || undefined,
      };
      const guardado = editando
        ? await editarRemitoHuevos(remito._id, payload)
        : await crearRemitoHuevos(payload);
      await onGuardado();
      if (!editando && guardado.codigoEnvio) {
        await mostrarCodigo(guardado);
      } else {
        Swal.fire({
          icon: "success",
          title: `Remito ${escapeHtml(guardado.numeroRemito)} actualizado`,
          text: `${formatearNumero(guardado.huevosTotales)} huevos en viaje a Trigotuc`,
          timer: 2600,
          showConfirmButton: false,
        });
      }
    } catch (err) {
      Swal.fire("Error", err.message || "No se pudo guardar el remito.", "error");
      setSaving(false);
    }
  };

  return (
    <>
      <div className="modal show d-block" tabIndex="-1">
        <div className="modal-dialog modal-xl modal-dialog-scrollable">
          <div className="modal-content">
            <div className="modal-header bg-success text-white">
              <h5 className="modal-title">
                <i className="bi bi-truck me-2"></i>
                {editando ? `Editar remito ${remito.numeroRemito}` : "Nuevo remito a Trigotuc"}
              </h5>
              <button className="btn-close btn-close-white" onClick={onClose} disabled={saving}></button>
            </div>

            <div className="modal-body">
              <form id="form-remito-huevos" onSubmit={handleSubmit}>
                <div className="alert alert-light border small mb-3">
                  <i className="bi bi-info-circle me-1"></i>
                  Cargá cuántos huevos salen de cada galpón. De cada galpón sale primero el
                  huevo más viejo. Lo que no cargues sigue en la granja para el próximo remito.
                  Si mandás huevos juntados que todavía no cargaste en Recolección, el remito
                  sale igual con <strong>faltante</strong>: hay 24 hs para cargar esa recolección.
                </div>

                {/* API o consumo: van en remitos separados porque los recibe
                    gente distinta en Trigotuc. */}
                <div className="row g-3 mb-3">
                  <div className="col-md-8 col-lg-6">
                    <label className="form-label fw-semibold">
                      ¿Qué lleva el remito? <span className="text-danger">*</span>
                    </label>
                    <div className="btn-group w-100">
                      {CLASES_REMITO.map((c) => (
                        <button
                          key={c.key}
                          type="button"
                          className={`btn ${claseRemito === c.key ? `btn-${c.clase}` : `btn-outline-${c.clase}`}`}
                          onClick={() => setClaseRemito(c.key)}
                        >
                          <i className={`bi ${c.icono} me-1`}></i>
                          {c.label}
                          <span className="d-block small" style={{ fontSize: ".72rem" }}>
                            {c.tipos.map((k) => etiquetaTipoHuevo(k)).join(" + ")}
                          </span>
                        </button>
                      ))}
                    </div>
                    {editando && !remito.clase && (
                      <div className="form-text">
                        Remito anterior a la separación: puede quedar con API y consumo juntos.
                      </div>
                    )}
                  </div>
                </div>

                <div className="row g-3 mb-4">
                  <div className="col-md-4">
                    <label className="form-label fw-semibold">
                      Número de remito <span className="text-danger">*</span>
                    </label>
                    <input
                      type="text"
                      className="form-control"
                      value={numeroRemito}
                      onChange={(e) => setNumeroRemito(e.target.value)}
                      placeholder="Ej: 0001-00012345"
                      required
                    />
                    <div className="form-text">El del talonario de papel</div>
                  </div>
                  <div className="col-md-4">
                    <label className="form-label fw-semibold">Fecha</label>
                    <input
                      type="date"
                      className="form-control"
                      value={fecha}
                      onChange={(e) => setFecha(e.target.value)}
                      required
                    />
                  </div>
                  <div className="col-md-4">
                    <label className="form-label fw-semibold">
                      Observaciones <span className="text-muted fw-normal">(opcional)</span>
                    </label>
                    <input
                      type="text"
                      className="form-control"
                      value={observaciones}
                      onChange={(e) => setObservaciones(e.target.value)}
                    />
                  </div>
                </div>

                <h6 className="fw-bold text-secondary mb-1">Huevos en la granja</h6>
                <p className="text-muted small mb-2">
                  De cada galpón y tipo se cargan dos cosas:{" "}
                  <span className="text-secondary">
                    <i className="bi bi-truck"></i> <strong>van</strong>
                  </span>{" "}
                  es lo que viaja y entra a Trigotuc (el total del remito de papel), y{" "}
                  <span className="text-danger">
                    <i className="bi bi-droplet-half"></i> <strong>rotos</strong>
                  </span>{" "}
                  lo que se cayó o se rompió cargando el camión: sale de la granja pero no
                  viaja ni entra a Trigotuc. Los dos descuentan stock del galpón.
                </p>

                {tiposVisibles.length === 0 ? (
                  <div className="alert alert-info small">
                    <i className="bi bi-hand-index me-1"></i>
                    Elegí arriba si el remito es de API o de consumo.
                  </div>
                ) : entradas.length === 0 ? (
                  <div className="alert alert-warning small">
                    <i className="bi bi-exclamation-triangle me-1"></i>
                    No hay planteles en postura ni huevos en la granja sin remitir.
                  </div>
                ) : (
                  <div className="table-responsive">
                    <table className="table table-sm align-middle">
                      <thead className="table-light">
                        <tr>
                          <th>Galpón</th>
                          {tiposVisibles.map((t) => (
                            <th className="text-center" key={t.key} style={{ minWidth: 175 }}>
                              {t.label}
                            </th>
                          ))}
                          <th className="text-end">En granja</th>
                          <th></th>
                        </tr>
                      </thead>
                      <tbody>
                        {entradas.map((entrada) => (
                          <tr key={entrada.id}>
                            <td className="text-nowrap">
                              <span className="fw-bold">{etiquetaGalpon(entrada.galpon)}</span>
                              <span className="text-muted small d-block">
                                Plantel #{entrada.numeroLote}
                              </span>
                            </td>
                            {tiposVisibles.map((t) => {
                              const disponible = entrada.porTipo[t.key] || 0;
                              const cargado = cantidad(entrada.id, t.key);
                              const roto = cantidadRota(entrada.id, t.key);
                              // Pasarse es faltante de recolección (18/12): avisa, no bloquea.
                              const faltan = cargado + roto - disponible;
                              const excede = faltan > 0;
                              return (
                                <td key={t.key}>
                                  {/* Dos campos por celda: lo que viaja y lo que
                                      se rompió cargando. El de rotos está siempre
                                      a la vista aunque casi nunca se use: si hay
                                      que ir a buscarlo, no se carga. */}
                                  <div className="input-group input-group-sm">
                                    <span
                                      className="input-group-text px-1 text-secondary"
                                      style={{ fontSize: ".7rem", minWidth: 42 }}
                                      title="Huevos que viajan en el camión"
                                    >
                                      <i className="bi bi-truck me-1"></i>van
                                    </span>
                                    <input
                                      type="number"
                                      className={`form-control form-control-sm ${excede ? "border-warning" : ""}`}
                                      min="0"
                                      value={valor(entrada.id, t.key)}
                                      onChange={(e) =>
                                        handleCantidad(entrada.id, t.key, e.target.value)
                                      }
                                      placeholder="0"
                                    />
                                  </div>
                                  <div className="input-group input-group-sm mt-1">
                                    <span
                                      className="input-group-text px-1 text-danger"
                                      style={{ fontSize: ".7rem", minWidth: 42 }}
                                      title="Huevos que se cayeron o se rompieron CARGANDO el camión. Salen de la granja pero no viajan ni entran a Trigotuc."
                                    >
                                      <i className="bi bi-droplet-half me-1"></i>rotos
                                    </span>
                                    <input
                                      type="number"
                                      className={`form-control form-control-sm ${excede ? "border-warning" : ""}`}
                                      min="0"
                                      value={valorRoto(entrada.id, t.key)}
                                      onChange={(e) => handleRoto(entrada.id, t.key, e.target.value)}
                                      placeholder="0"
                                    />
                                  </div>
                                  <div className="form-text">
                                    {disponible > 0 ? `hay ${formatearNumero(disponible)}` : "sin cargar"}
                                    {excede && (
                                      <span className="d-block text-warning-emphasis fw-semibold">
                                        <i className="bi bi-hourglass-split me-1"></i>
                                        faltan {formatearNumero(faltan)} (24 hs)
                                      </span>
                                    )}
                                  </div>
                                </td>
                              );
                            })}
                            <td className="text-end fw-semibold">
                              {formatearNumero(entrada.huevosDisponibles)}
                            </td>
                            <td className="text-end">
                              <button
                                type="button"
                                className="btn btn-sm btn-outline-secondary"
                                onClick={() => cargarTodo(entrada)}
                                title="Mandar todo lo que hay de este galpón"
                              >
                                Todo
                              </button>
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}

                {(huevosTotales > 0 || rotosTotales > 0) && (
                  <div className={`alert py-2 mt-3 ${excedidos.length ? "alert-warning" : "alert-success"}`}>
                    <div className="row g-2 small">
                      <div className="col-12">
                        <strong>Van en el remito:</strong> {formatearNumero(huevosTotales)} huevos
                        <span className="text-muted">
                          {" "}
                          ({textoDesglose(huevosTotales, huevosPorCajon, huevosPorBandeja)}) en{" "}
                          {lineas.length} {lineas.length === 1 ? "línea" : "líneas"}
                        </span>
                      </div>
                      {TIPOS_HUEVO.filter((t) => totalesPorTipo[t.key] > 0).map((t) => (
                        <div className="col-md-3" key={t.key}>
                          <strong className={t.clase}>{t.label}:</strong>{" "}
                          {formatearNumero(totalesPorTipo[t.key])}
                        </div>
                      ))}
                    </div>
                    {rotosTotales > 0 && (
                      <div className="mt-2 pt-2 border-top small">
                        <i className="bi bi-droplet-half text-danger me-1"></i>
                        <strong>Rotos cargando:</strong> {formatearNumero(rotosTotales)} huevos —
                        salen de la granja pero no viajan ni entran a Trigotuc. El total del remito
                        de papel sigue siendo {formatearNumero(huevosTotales)}.
                      </div>
                    )}
                    {excedidos.length > 0 && (
                      <div className="mt-2 pt-2 border-top small">
                        <i className="bi bi-hourglass-split me-1"></i>
                        <strong>Faltante de recolección</strong> (sale igual; cargá esas
                        recolecciones dentro de 24 hs o se frenan los remitos nuevos):{" "}
                        {excedidos.join(", ")}.
                      </div>
                    )}
                  </div>
                )}
              </form>
            </div>

            <div className="modal-footer">
              <button className="btn btn-outline-secondary" onClick={onClose} disabled={saving}>
                Cancelar
              </button>
              <button
                type="submit"
                form="form-remito-huevos"
                className="btn btn-success"
                disabled={saving || huevosTotales === 0}
              >
                {saving && <span className="spinner-border spinner-border-sm me-1"></span>}
                <i className="bi bi-check-lg me-1"></i>Cargar remito
              </button>
            </div>
          </div>
        </div>
      </div>
      <div className="modal-backdrop show"></div>
    </>
  );
};

// ── Modal: detalle de un remito ─────────────────────────────────────────────
const DetalleRemitoModal = ({ remito, constantes, onClose }) => (
  <>
    <div className="modal show d-block" tabIndex="-1">
      <div className="modal-dialog modal-lg modal-dialog-scrollable">
        <div className="modal-content">
          <div className={`modal-header text-white ${remito.anulado ? "bg-secondary" : "bg-primary"}`}>
            <h5 className="modal-title">
              <i className="bi bi-file-earmark-text me-2"></i>Remito {remito.numeroRemito}
            </h5>
            <button className="btn-close btn-close-white" onClick={onClose}></button>
          </div>
          <div className="modal-body">
            <div className="row g-2 small mb-3">
              <div className="col-md-4">
                <span className="text-muted">Fecha:</span> {formatearFechaLocal(remito.fecha)}
              </div>
              <div className="col-md-4">
                <span className="text-muted">Origen:</span> {remito.origen || "Cañete"}
              </div>
              <div className="col-md-4">
                <span className="text-muted">Total:</span>{" "}
                <strong>{formatearNumero(remito.huevosTotales)}</strong> huevos
              </div>
              <div className="col-md-4">
                <BadgeClase clase={remito.clase} />
              </div>
              <div className="col-md-4">
                <span className="text-muted">Código de envío:</span>{" "}
                <strong className="font-monospace">{remito.codigoEnvio || "—"}</strong>
              </div>
              <div className="col-12">
                <span className="text-muted">Recepción:</span>{" "}
                {remito.recibido === false
                  ? "en viaje, todavía no se recibió"
                  : remito.recibidoPor
                  ? `controló ${remito.recibidoPor.nombreUsuario}${
                      remito.fechaRecepcion ? ` el ${formatearFechaLocal(remito.fechaRecepcion)}` : ""
                    }`
                  : "anterior a la recepción"}
              </div>
              {remito.rotosCargaTotales > 0 && (
                <div className="col-12">
                  <i className="bi bi-droplet-half text-danger me-1"></i>
                  <span className="text-muted">Rotos cargando el camión:</span>{" "}
                  <strong className="text-danger">
                    {formatearNumero(remito.rotosCargaTotales)}
                  </strong>{" "}
                  <span className="text-muted">
                    — salieron de la granja pero no viajaron. No están en Trigotuc.
                  </span>
                </div>
              )}
              {remito.observaciones && (
                <div className="col-12">
                  <span className="text-muted">Observaciones:</span> {remito.observaciones}
                </div>
              )}
              {remito.anulado && (
                <div className="col-12">
                  <span className="badge bg-secondary">Anulado</span>{" "}
                  {remito.motivoAnulado && (
                    <span className="text-muted">— {remito.motivoAnulado}</span>
                  )}
                </div>
              )}
            </div>

            <table className="table table-sm align-middle">
              <thead className="table-light">
                <tr>
                  <th>Galpón</th>
                  <th>Plantel</th>
                  <th>Tipo</th>
                  <th className="text-end">Huevos</th>
                  <th className="text-end">Rotos</th>
                  <th>Recolecciones de origen</th>
                </tr>
              </thead>
              <tbody>
                {remito.lineas.map((l, i) => (
                  <tr key={i}>
                    <td className="fw-bold text-nowrap">
                      {textoGalpon(constantes, l.galpon ?? l.lote?.galpon)}
                    </td>
                    <td>#{l.numeroLote ?? l.lote?.numeroLote ?? "?"}</td>
                    <td>{etiquetaTipoHuevo(l.tipo)}</td>
                    <td className="text-end">{formatearNumero(l.huevos)}</td>
                    <td className="text-end text-danger">
                      {l.rotosCarga > 0 ? formatearNumero(l.rotosCarga) : "-"}
                    </td>
                    <td className="small text-muted">
                      {l.consumos?.length
                        ? l.consumos
                            .map((c) => `${formatearFechaLocal(c.fecha)} (${formatearNumero(c.huevos)})`)
                            .join(" · ")
                        : "-"}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <div className="modal-footer">
            <button className="btn btn-outline-secondary" onClick={onClose}>
              Cerrar
            </button>
          </div>
        </div>
      </div>
    </div>
    <div className="modal-backdrop show"></div>
  </>
);

// ── Página ──────────────────────────────────────────────────────────────────
const RemitosHuevosPage = () => {
  const [constantes, setConstantes] = useState(null);
  const [remitos, setRemitos] = useState([]);
  const [stockGranja, setStockGranja] = useState([]);
  const [loading, setLoading] = useState(true);
  const [modalAbierto, setModalAbierto] = useState(false);
  // Remito que se está editando; null = alta.
  const [editando, setEditando] = useState(null);
  const [detalle, setDetalle] = useState(null);
  const [pagina, setPagina] = useState(1);

  const cargar = useCallback(async () => {
    setLoading(true);
    try {
      const [cons, rems, granja] = await Promise.all([
        obtenerConstantesReproductores(),
        obtenerRemitosHuevos(),
        // Con los galpones en postura en cero: se puede remitir con faltante (18/12).
        obtenerStockGranja({ conPostura: true }),
      ]);
      setConstantes(cons);
      setRemitos(Array.isArray(rems) ? rems : []);
      setStockGranja(Array.isArray(granja) ? granja : []);
    } catch (err) {
      Swal.fire("Error", err.message || "No se pudieron cargar los remitos.", "error");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    cargar();
  }, [cargar]);

  const handleAnular = async (remito) => {
    const { isConfirmed, value } = await Swal.fire({
      icon: "warning",
      title: `¿Anular el remito ${escapeHtml(remito.numeroRemito)}?`,
      text: "Los huevos vuelven al stock de la granja. Solo se puede si ninguno se incubó ni se vendió.",
      input: "text",
      inputPlaceholder: "Motivo (opcional)",
      showCancelButton: true,
      confirmButtonText: "Sí, anular",
      cancelButtonText: "Cancelar",
      confirmButtonColor: "#dc3545",
    });
    if (!isConfirmed) return;
    try {
      await anularRemitoHuevos(remito._id, value || undefined);
      await cargar();
      Swal.fire({ icon: "success", title: "Remito anulado", timer: 1600, showConfirmButton: false });
    } catch (err) {
      Swal.fire("No se puede anular", err.message, "error");
    }
  };

  // Totales de lo que sigue en la granja, por tipo.
  const granjaPorTipo = TIPOS_HUEVO_KEYS.reduce(
    (acc, k) => ({ ...acc, [k]: stockGranja.reduce((s, e) => s + (e.porTipo[k] || 0), 0) }),
    {}
  );
  const totalGranja = sumarTiposHuevo(granjaPorTipo);

  // Faltantes de recolección (18/12): remitos vigentes con huevos que salieron sin
  // la recolección cargada. Con uno vencido (24 hs) no se emite ningún remito nuevo.
  const ahora = Date.now();
  const conFaltante = remitos
    .filter((r) => !r.anulado && r.faltanteTotal > 0)
    .sort((a, b) => new Date(a.venceFaltante) - new Date(b.venceFaltante));
  const vencidos = conFaltante.filter((r) => r.venceFaltante && new Date(r.venceFaltante).getTime() <= ahora);
  const bloqueado = vencidos.length > 0;
  const tiempoRestante = (r) => {
    const ms = new Date(r.venceFaltante).getTime() - ahora;
    if (ms <= 0) return "vencido";
    const h = Math.floor(ms / 3600000);
    const m = Math.floor((ms % 3600000) / 60000);
    return h > 0 ? `quedan ${h} h ${m} min` : `quedan ${m} min`;
  };
  const detalleFaltante = (r) =>
    (r.lineas || [])
      .filter((l) => l.faltante > 0)
      .map((l) => `${textoGalpon(constantes, l.galpon)} ${etiquetaTipoHuevo(l.tipo)}: ${formatearNumero(l.faltante)}`)
      .join(" · ");

  const remitosPagina = remitos.slice((pagina - 1) * ITEMS_POR_PAGINA, pagina * ITEMS_POR_PAGINA);

  const exportarExcel = () =>
    exportarTablaExcel({
      filas: remitos,
      nombreHoja: "Remitos",
      nombreArchivo: "Reproductoras_remitos_huevos",
      columnas: [
        { header: "Remito",   valor: (r) => r.numeroRemito },
        { header: "Clase",    valor: (r) => etiquetaClaseRemito(r.clase) },
        { header: "Código",   valor: (r) => r.codigoEnvio || "" },
        { header: "Controló", valor: (r) => r.recibidoPor?.nombreUsuario || "" },
        { header: "Fecha",    valor: (r) => formatearFechaLocal(r.fecha) },
        { header: "Origen",   valor: (r) => r.origen || "" },
        { header: "Galpones",  valor: (r) => galponesDeRemito(constantes, r) },
        { header: "Planteles", valor: (r) => [...new Set(r.lineas.map((l) => `#${l.numeroLote}`))].join(" ") },
        ...TIPOS_HUEVO.map((t) => ({
          header: t.label,
          valor: (r) => r.totales?.[t.key] ?? 0,
        })),
        { header: "Total huevos", valor: (r) => r.huevosTotales ?? 0 },
        { header: "Rotos carga",  valor: (r) => r.rotosCargaTotales ?? 0 },
        { header: "Estado",       valor: (r) => (r.anulado ? "Anulado" : "Vigente") },
        { header: "Observaciones", valor: (r) => r.observaciones },
      ],
    });

  return (
    <Layout>
      <div className="container-fluid py-4">
        <div className="d-flex flex-wrap justify-content-between align-items-center gap-2 mb-4">
          <div>
            <h1 className="h3 fw-bold mb-1">
              <i className="bi bi-truck text-success me-2"></i>Remitos de Huevos
            </h1>
            <p className="text-muted mb-0 small">
              Envío de la granja a Trigotuc — lo que no se envía queda en stock en la granja
            </p>
          </div>
          <div className="d-flex gap-2 align-items-center">
            <BotonExcel
              onClick={exportarExcel}
              disabled={remitos.length === 0}
              titulo="Descargar los remitos"
            />
            <button
              className="btn btn-success"
              onClick={() => setModalAbierto(true)}
              disabled={loading || stockGranja.length === 0 || bloqueado}
              title={
                bloqueado
                  ? "Hay un remito con faltante de recolección vencido: cargá primero esas recolecciones"
                  : stockGranja.length === 0
                  ? "No hay planteles en postura ni huevos en la granja"
                  : "Cargar un remito"
              }
            >
              <i className="bi bi-plus-lg me-1"></i>Nuevo remito
            </button>
          </div>
        </div>

        {loading ? (
          <div className="text-center py-5">
            <div className="spinner-border text-success"></div>
          </div>
        ) : (
          <>
            {/* Faltantes de recolección (18/12): qué falta cargar y cuánto queda. */}
            {conFaltante.length > 0 && (
              <div className={`alert ${bloqueado ? "alert-danger" : "alert-warning"} mb-4`}>
                <div className="fw-bold mb-1">
                  <i className={`bi ${bloqueado ? "bi-lock-fill" : "bi-hourglass-split"} me-1`}></i>
                  {bloqueado
                    ? "No se pueden emitir remitos nuevos: hay faltantes de recolección vencidos"
                    : "Remitos con faltante de recolección"}
                </div>
                <div className="small mb-2">
                  Salieron huevos que todavía no están cargados en <strong>Recolección de huevos</strong>.
                  Al cargar esas recolecciones se completan solas. Hay 24 hs desde que se emitió cada remito.
                </div>
                <ul className="small mb-0 ps-3">
                  {conFaltante.map((r) => {
                    const vencido = vencidos.includes(r);
                    return (
                      <li key={r._id}>
                        <strong>Remito {r.numeroRemito}</strong>: faltan {formatearNumero(r.faltanteTotal)} huevos
                        {" — "}
                        <span className={vencido ? "fw-bold text-danger" : ""}>{tiempoRestante(r)}</span>
                        <span className="text-muted d-block">{detalleFaltante(r)}</span>
                      </li>
                    );
                  })}
                </ul>
              </div>
            )}

            {/* Lo que hay en la granja para remitir. El stock ya recibido en
                Trigotuc no va acá: se ve en Stock de Huevos. */}
            <div className="card shadow-sm mb-4">
              <div className="card-header bg-white fw-bold">
                <i className="bi bi-house me-1"></i>En la granja
                <span className="text-muted fw-normal small ms-2">sin remitir</span>
              </div>
              <div className="card-body">
                <div className="h4 fw-bold mb-2">{formatearNumero(totalGranja)} huevos</div>
                <div className="row g-2 small">
                  {TIPOS_HUEVO.map((t) => (
                    <div className="col-6 col-md-4 col-lg-2" key={t.key}>
                      <span className="text-muted">{t.label}:</span>{" "}
                      <strong className={t.clase}>{formatearNumero(granjaPorTipo[t.key])}</strong>
                    </div>
                  ))}
                </div>
              </div>
            </div>

            <h5 className="fw-bold text-secondary mb-3">Remitos cargados</h5>
            {remitos.length === 0 ? (
              <div className="card shadow-sm">
                <div className="card-body text-center py-5 text-muted">
                  <i className="bi bi-inbox fs-1 d-block mb-2"></i>
                  Todavía no se cargó ningún remito.
                </div>
              </div>
            ) : (
              <>
                {/* Desktop */}
                <div className="card shadow-sm d-none d-md-block">
                  <div className="table-responsive">
                    <table className="table table-hover align-middle mb-0">
                      <thead className="table-light">
                        <tr>
                          <th>Remito</th>
                          <th>Clase</th>
                          <th>Código</th>
                          <th>Fecha</th>
                          <th>Galpones</th>
                          {TIPOS_HUEVO.map((t) => (
                            <th className="text-end" key={t.key} title={t.label}>
                              {t.corto}
                            </th>
                          ))}
                          <th className="text-end">Total</th>
                          <th className="text-center">Estado</th>
                          <th></th>
                        </tr>
                      </thead>
                      <tbody>
                        {remitosPagina.map((r) => (
                          <tr key={r._id} className={r.anulado ? "text-muted" : ""}>
                            <td className="fw-bold">{r.numeroRemito}</td>
                            <td className="small">
                              <BadgeClase clase={r.clase} />
                            </td>
                            <td>
                              {r.codigoEnvio ? (
                                <button
                                  type="button"
                                  className="btn btn-sm btn-light border font-monospace fw-bold"
                                  onClick={() => mostrarCodigo(r)}
                                  title="Ver el código para el remito de papel"
                                >
                                  {r.codigoEnvio}
                                </button>
                              ) : (
                                <span className="text-muted small">—</span>
                              )}
                            </td>
                            <td>{formatearFechaLocal(r.fecha)}</td>
                            <td className="small">
                              {galponesDeRemito(constantes, r)}
                              <span className="text-muted d-block">
                                {[...new Set(r.lineas.map((l) => l.numeroLote))]
                                  .map((n) => `#${n}`)
                                  .join(" ")}
                              </span>
                            </td>
                            {TIPOS_HUEVO.map((t) => (
                              <td className="text-end" key={t.key}>
                                {formatearNumero(r.totales?.[t.key] || 0)}
                              </td>
                            ))}
                            <td className="text-end fw-semibold">
                              {formatearNumero(r.huevosTotales)}
                            </td>
                            <td className="text-center">
                              {r.anulado ? (
                                <span className="badge bg-secondary">Anulado</span>
                              ) : r.recibido === false ? (
                                <span className="badge bg-warning text-dark">En viaje</span>
                              ) : (
                                <span
                                  className="badge bg-success"
                                  title={r.recibidoPor ? `Controló ${r.recibidoPor.nombreUsuario}` : ""}
                                >
                                  Recibido
                                </span>
                              )}
                              {!r.anulado && r.faltanteTotal > 0 && (
                                <span className="badge bg-danger-subtle text-danger-emphasis d-block mt-1" title={detalleFaltante(r)}>
                                  <i className="bi bi-hourglass-split me-1"></i>faltan {formatearNumero(r.faltanteTotal)}
                                </span>
                              )}
                            </td>
                            <td className="text-end">
                              <div className="btn-group btn-group-sm">
                                <button
                                  className="btn btn-outline-primary"
                                  onClick={() => setDetalle(r)}
                                  title="Ver detalle"
                                >
                                  <i className="bi bi-eye"></i>
                                </button>
                                {!r.anulado && (
                                  <>
                                    <button
                                      className="btn btn-outline-secondary"
                                      onClick={() => setEditando(r)}
                                      title="Editar"
                                    >
                                      <i className="bi bi-pencil"></i>
                                    </button>
                                    <button
                                      className="btn btn-outline-danger"
                                      onClick={() => handleAnular(r)}
                                      title="Anular"
                                    >
                                      <i className="bi bi-x-circle"></i>
                                    </button>
                                  </>
                                )}
                              </div>
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </div>

                {/* Mobile */}
                <div className="d-md-none">
                  {remitosPagina.map((r) => (
                    <div className="card shadow-sm mb-2" key={r._id}>
                      <div className="card-body">
                        <div className="d-flex justify-content-between mb-2">
                          <strong>
                            {r.numeroRemito} <BadgeClase clase={r.clase} />
                          </strong>
                          {r.anulado ? (
                            <span className="badge bg-secondary">Anulado</span>
                          ) : r.recibido === false ? (
                            <span className="badge bg-warning text-dark">En viaje</span>
                          ) : (
                            <span className="badge bg-success">Recibido</span>
                          )}
                          {!r.anulado && r.faltanteTotal > 0 && (
                            <span className="badge bg-danger-subtle text-danger-emphasis">
                              faltan {formatearNumero(r.faltanteTotal)}
                            </span>
                          )}
                        </div>
                        {r.codigoEnvio && (
                          <div className="small mb-2">
                            <span className="text-muted">Código:</span>{" "}
                            <strong className="font-monospace">{r.codigoEnvio}</strong>
                          </div>
                        )}
                        <div className="row g-2 small">
                          <div className="col-6">
                            <span className="text-muted">Fecha:</span>{" "}
                            {formatearFechaLocal(r.fecha)}
                          </div>
                          <div className="col-6">
                            <span className="text-muted">Total:</span>{" "}
                            <strong>{formatearNumero(r.huevosTotales)}</strong>
                          </div>
                          <div className="col-12">
                            <span className="text-muted">Galpones:</span>{" "}
                            {galponesDeRemito(constantes, r)}
                          </div>
                          {TIPOS_HUEVO.filter((t) => r.totales?.[t.key] > 0).map((t) => (
                            <div className="col-6" key={t.key}>
                              <span className="text-muted">{t.label}:</span>{" "}
                              <strong className={t.clase}>
                                {formatearNumero(r.totales[t.key])}
                              </strong>
                            </div>
                          ))}
                        </div>
                        <div className="d-flex gap-2 mt-3">
                          <button
                            className="btn btn-sm btn-outline-primary flex-fill"
                            onClick={() => setDetalle(r)}
                          >
                            <i className="bi bi-eye me-1"></i>Detalle
                          </button>
                          {!r.anulado && (
                            <>
                              <button
                                className="btn btn-sm btn-outline-secondary flex-fill"
                                onClick={() => setEditando(r)}
                              >
                                <i className="bi bi-pencil me-1"></i>Editar
                              </button>
                              <button
                                className="btn btn-sm btn-outline-danger flex-fill"
                                onClick={() => handleAnular(r)}
                              >
                                <i className="bi bi-x-circle me-1"></i>Anular
                              </button>
                            </>
                          )}
                        </div>
                      </div>
                    </div>
                  ))}
                </div>

                <Pagination
                  currentPage={pagina}
                  totalItems={remitos.length}
                  itemsPerPage={ITEMS_POR_PAGINA}
                  onPageChange={setPagina}
                />
              </>
            )}
          </>
        )}
      </div>

      {editando && (
        <RemitoModal
          stockGranja={stockGranja}
          constantes={constantes}
          remito={editando}
          onClose={() => setEditando(null)}
          onGuardado={async () => {
            setEditando(null);
            await cargar();
          }}
        />
      )}

      {modalAbierto && (
        <RemitoModal
          stockGranja={stockGranja}
          constantes={constantes}
          onClose={() => setModalAbierto(false)}
          onGuardado={async () => {
            setModalAbierto(false);
            await cargar();
          }}
        />
      )}

      {detalle && (
        <DetalleRemitoModal
          remito={detalle}
          constantes={constantes}
          onClose={() => setDetalle(null)}
        />
      )}
    </Layout>
  );
};

export default RemitosHuevosPage;
