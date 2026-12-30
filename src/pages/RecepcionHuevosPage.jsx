import React, { useState, useEffect, useCallback } from "react";
import Layout from "../components/Layout";
import Pagination from "../components/Pagination";
import RemitoEnViaje from "../components/RemitoEnViaje";
import BotonExcel from "../components/BotonExcel";
import {
  obtenerConstantesReproductores,
  obtenerRemitosHuevos,
  obtenerRemitosPendientes,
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
  remitoLlevaApi,
} from "../utils/reproductoresUtils";
import { avisarPedidoAjuste, esSuperadmin } from "../utils/pedidoAjuste";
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

// De qué es el remito: API o consumo. Los anteriores al 2026-10-04 llevaban todo
// junto.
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

// El API cargado espera la validación de la incubadora (2026-12-28); lo demás sin
// recibir es lo que la granja dejó en viaje.
const textoPendiente = (r) => (remitoLlevaApi(r.clase) ? "A validar" : "En viaje");

// Lo contado al validar que no coincidió con lo cargado: "entraron 1.400 (−100)".
const textoDiferencia = (r) =>
  r.diferenciaValidacion
    ? `entraron ${formatearNumero(r.huevosTotales + r.diferenciaValidacion)} (${r.diferenciaValidacion > 0 ? "+" : ""}${formatearNumero(r.diferenciaValidacion)})`
    : "";

// ── Modal: carga de un remito ───────────────────────────────────────────────
// La granja manda el remito SOLO en papel, con el camión: lo carga acá quien recibe
// en Trigotuc (2026-12-26, pedido del usuario). El huevo sale del stock de la granja; el
// consumo entra en el acto y el API queda a validar por la incubadora (2026-12-28).
// El número es el del talonario.
//
// Cada fila es un GALPÓN (con su plantel): el backend consume FIFO por fecha de
// recolección de ese galpón. Si la granja todavía no cargó esa recolección, se
// recibe igual y el stock del galpón queda en negativo hasta que la carguen.
// Con `remito` el modal edita en vez de cargar. Editar es revertir y volver a
// aplicar: por eso lo que ese remito ya tiene tomado vuelve a contar como
// disponible en la granja, y arranca precargado con sus propias cantidades.
const RemitoModal = ({ stockGranja, constantes, remito, onClose, onGuardado }) => {
  const editando = !!remito;
  // API o consumo (2026-10-04): van en remitos separados, o los dos en el mismo
  // papel (API + consumo, 2026-12-30). Un remito anterior (sin clase) se sigue
  // editando con todos los tipos.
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
      // El faltante sin cubrir también vuelve: está restado del stock (negativo).
      const e = mapa.get(id);
      const salieron = l.huevos + (l.rotosCarga || 0);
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

  // Líneas efectivas del remito y los galpones que quedan en negativo.
  // Lo que sale del galpón es lo que viaja MÁS lo que se rompió cargándolo: el
  // control es contra esa suma, no contra lo que viaja.
  // Pasarse NO bloquea: son huevos que llegaron y la granja no cargó todavía.
  const lineas = [];
  const excedidos = [];
  for (const entrada of entradas) {
    for (const tipo of keysVisibles) {
      const huevos = cantidad(entrada.id, tipo);
      const rotosCarga = cantidadRota(entrada.id, tipo);
      if (huevos <= 0 && rotosCarga <= 0) continue;
      const queda = (entrada.porTipo[tipo] || 0) - huevos - rotosCarga;
      if (queda < 0)
        excedidos.push(`${etiquetaGalpon(entrada.galpon)} ${etiquetaTipoHuevo(tipo)}: ${formatearNumero(queda)}`);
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
      Swal.fire("¿Qué trae el remito?", "Elegí si trae API, consumo o API + consumo.", "warning");
      return;
    }
    if (!numeroRemito.trim()) {
      Swal.fire("Falta el número", "Cargá el número del remito de papel.", "warning");
      return;
    }
    if (lineas.length === 0) {
      Swal.fire("Remito vacío", "Cargá cuántos huevos llegaron de al menos un galpón.", "warning");
      return;
    }
    if (huevosTotales === 0) {
      Swal.fire(
        "No viaja nada",
        "Todo lo cargado figura como roto. Si no llegó ningún huevo no hay remito.",
        "warning"
      );
      return;
    }
    if (excedidos.length > 0) {
      const { isConfirmed } = await Swal.fire({
        icon: "warning",
        title: "La granja queda en negativo",
        html:
          `La granja todavía no cargó la recolección de estos huevos. Su stock queda en:<br/><strong>${excedidos.map(escapeHtml).join("<br/>")}</strong>` +
          `<div class="mt-3">Controlá que el galpón y la cantidad sean los del papel. Cuando carguen la recolección se acomoda solo.</div>`,
        showCancelButton: true,
        confirmButtonText: "Está bien, recibir",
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
      if (await avisarPedidoAjuste(guardado, "El cambio del remito")) return;
      Swal.fire({
        icon: "success",
        title: `Remito ${escapeHtml(guardado.numeroRemito)} ${editando ? "actualizado" : guardado.recibido === false ? "cargado" : "recibido"}`,
        text:
          `${formatearNumero(guardado.huevosTotales)} huevos ` +
          (guardado.recibido !== false
            ? "disponibles en Trigotuc"
            : guardado.clase === "mixto"
            ? "cargados: el consumo ya está disponible y el API queda a validar por el responsable de la incubadora"
            : guardado.clase === "api"
            ? "a validar por el responsable de la incubadora"
            : "en viaje a Trigotuc"),
        timer: 2600,
        showConfirmButton: false,
      });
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
                <i className="bi bi-box-arrow-in-down me-2"></i>
                {editando ? `Editar remito ${remito.numeroRemito}` : "Cargar el remito que llegó"}
              </h5>
              <button className="btn-close btn-close-white" onClick={onClose} disabled={saving}></button>
            </div>

            <div className="modal-body">
              <form id="form-remito-huevos" onSubmit={handleSubmit}>
                {editando && !esSuperadmin() && (
                  <div className="alert alert-warning small mb-3">
                    <i className="bi bi-shield-lock me-1"></i>
                    Cambiar las cantidades mueve el stock de la granja: lo tiene que{" "}
                    <strong>autorizar el Super Admin</strong> y se aplica cuando lo aprueba.
                  </div>
                )}
                <div className="alert alert-light border small mb-3">
                  <i className="bi bi-info-circle me-1"></i>
                  Copiá del remito de papel cuántos huevos llegaron de cada galpón. Al guardar
                  salen del stock de la granja. El <strong>consumo</strong> entra directo a la venta;
                  el <strong>API</strong> queda <strong>a validar</strong> y entra a la incubadora
                  cuando lo controla su responsable. Si el papel trae los dos, elegí{" "}
                  <strong>API + consumo</strong>. Si la granja todavía no cargó
                  esa recolección, se recibe igual y su stock queda en <strong>negativo</strong>{" "}
                  hasta que la carguen.
                </div>

                {/* API, consumo o los dos en el mismo papel (30/12). */}
                <div className="row g-3 mb-3">
                  <div className="col-md-10 col-lg-8">
                    <label className="form-label fw-semibold">
                      ¿Qué trae el remito? <span className="text-danger">*</span>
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
                            {c.key === "mixto"
                              ? "los dos en el mismo papel"
                              : c.tipos.map((k) => etiquetaTipoHuevo(k)).join(" + ")}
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
                    <div className="form-text">El que figura en el remito de papel</div>
                  </div>
                  <div className="col-md-4">
                    <label className="form-label fw-semibold">Fecha del remito</label>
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

                <h6 className="fw-bold text-secondary mb-1">Huevos que llegaron</h6>
                <p className="text-muted small mb-2">
                  De cada galpón y tipo se cargan dos cosas:{" "}
                  <span className="text-secondary">
                    <i className="bi bi-truck"></i> <strong>llegan</strong>
                  </span>{" "}
                  es lo que entra a Trigotuc (el total del remito de papel), y{" "}
                  <span className="text-danger">
                    <i className="bi bi-droplet-half"></i> <strong>rotos</strong>
                  </span>{" "}
                  lo que se cayó o se rompió cargando el camión: sale de la granja pero no
                  viaja ni entra a Trigotuc. Los dos descuentan stock del galpón.
                </p>

                {tiposVisibles.length === 0 ? (
                  <div className="alert alert-info small">
                    <i className="bi bi-hand-index me-1"></i>
                    Elegí arriba si el remito trae API o consumo.
                  </div>
                ) : entradas.length === 0 ? (
                  <div className="alert alert-warning small">
                    <i className="bi bi-exclamation-triangle me-1"></i>
                    No hay planteles en postura ni huevos en la granja.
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
                              // Pasarse deja el galpón en negativo: avisa, no bloquea.
                              const queda = disponible - cargado - roto;
                              const excede = cargado + roto > 0 && queda < 0;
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
                                      title="Huevos que llegaron a Trigotuc"
                                    >
                                      <i className="bi bi-truck me-1"></i>llegan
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
                                    {disponible !== 0 ? `en granja ${formatearNumero(disponible)}` : "sin cargar"}
                                    {excede && (
                                      <span className="d-block text-warning-emphasis fw-semibold">
                                        queda en {formatearNumero(queda)}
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
                                title="Completar con todo lo que hay en la granja de este galpón"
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
                        <strong>Entran a Trigotuc:</strong> {formatearNumero(huevosTotales)} huevos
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
                        <i className="bi bi-exclamation-triangle me-1"></i>
                        <strong>La granja queda en negativo</strong> (falta que carguen esa
                        recolección): {excedidos.join(", ")}.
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
                <i className="bi bi-check-lg me-1"></i>
                {editando ? "Guardar cambios" : "Recibir remito"}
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
              {remito.codigoEnvio && (
                <div className="col-md-4">
                  <span className="text-muted">Código de envío:</span>{" "}
                  <strong className="font-monospace">{remito.codigoEnvio}</strong>
                </div>
              )}
              <div className="col-12">
                <span className="text-muted">Recepción:</span>{" "}
                {remito.recibido === false
                  ? remito.clase === "mixto"
                    ? "el consumo ya entró; el API está a validar por el responsable de la incubadora"
                    : remito.clase === "api"
                    ? "a validar por el responsable de la incubadora"
                    : "en viaje, todavía no se recibió"
                  : remito.recibidoPor
                  ? `${remitoLlevaApi(remito.clase) ? "validó" : "recibió"} ${remito.recibidoPor.nombreUsuario}${
                      remito.fechaRecepcion ? ` el ${formatearFechaLocal(remito.fechaRecepcion)}` : ""
                    }`
                  : "anterior a la recepción"}
              </div>
              {remito.registradoPor?.nombreUsuario && (
                <div className="col-12">
                  <span className="text-muted">Cargó:</span> {remito.registradoPor.nombreUsuario}
                </div>
              )}
              {remito.lineas.some((l) => l.validados != null) && (
                <div className="col-12">
                  <i className="bi bi-exclamation-triangle text-warning me-1"></i>
                  <span className="text-muted">Diferencia al validar:</span>{" "}
                  <strong>{textoDiferencia(remito) || "entre líneas (el total coincide)"}</strong>{" "}
                  <span className="text-muted">— el stock de la granja no se modificó.</span>
                </div>
              )}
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
                    <td className="text-end">
                      {formatearNumero(l.huevos)}
                      {l.validados != null && (
                        <span className="d-block small text-warning-emphasis fw-semibold">
                          contados {formatearNumero(l.validados)}
                        </span>
                      )}
                    </td>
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
/**
 * Recepción de huevos — la puerta de entrada del huevo a Trigotuc.
 *
 * Desde el 2026-12-26 es UNA sola pantalla (antes: Remitos de Huevos, que cargaba la
 * granja, y Recepción de huevos, que lo aceptaba con un código). La granja manda el
 * remito en papel y quien recibe lo carga acá. El consumo entra directo; el API lo
 * valida el responsable de la incubadora (2026-12-28).
 */
const RecepcionHuevosPage = () => {
  const [constantes, setConstantes] = useState(null);
  const [remitos, setRemitos] = useState([]);
  const [pendientes, setPendientes] = useState([]);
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
      const [cons, rems, pend, granja] = await Promise.all([
        obtenerConstantesReproductores(),
        obtenerRemitosHuevos(),
        obtenerRemitosPendientes(),
        // Con los galpones en postura en cero: se recibe aunque no haya recolección.
        obtenerStockGranja({ conPostura: true }),
      ]);
      setConstantes(cons);
      setRemitos(Array.isArray(rems) ? rems : []);
      setPendientes(Array.isArray(pend) ? pend : []);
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
      text:
        "Los huevos vuelven al stock de la granja. Solo se puede si ninguno se incubó ni se vendió." +
        (esSuperadmin() ? "" : " Lo tiene que autorizar el Super Admin."),
      input: "text",
      inputPlaceholder: "Motivo (opcional)",
      showCancelButton: true,
      confirmButtonText: esSuperadmin() ? "Sí, anular" : "Pedir autorización",
      cancelButtonText: "Cancelar",
      confirmButtonColor: "#dc3545",
    });
    if (!isConfirmed) return;
    try {
      const r = await anularRemitoHuevos(remito._id, value || undefined);
      await cargar();
      if (await avisarPedidoAjuste(r, "La anulación del remito")) return;
      Swal.fire({ icon: "success", title: "Remito anulado", timer: 1600, showConfirmButton: false });
    } catch (err) {
      Swal.fire("No se puede anular", err.message, "error");
    }
  };

  const aValidar = pendientes.filter((r) => remitoLlevaApi(r.clase));
  const enViaje = pendientes.filter((r) => !remitoLlevaApi(r.clase));

  // Totales de lo que sigue en la granja, por tipo.
  const granjaPorTipo = TIPOS_HUEVO_KEYS.reduce(
    (acc, k) => ({ ...acc, [k]: stockGranja.reduce((s, e) => s + (e.porTipo[k] || 0), 0) }),
    {}
  );
  const totalGranja = sumarTiposHuevo(granjaPorTipo);

  // Remitos recibidos con huevos cuya recolección la granja todavía no cargó: su
  // stock está en negativo por eso. Se completan solos al cargarla.
  const conFaltante = remitos.filter((r) => !r.anulado && r.faltanteTotal > 0);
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
        { header: "Recibió",  valor: (r) => r.recibidoPor?.nombreUsuario || "" },
        { header: "Fecha",    valor: (r) => formatearFechaLocal(r.fecha) },
        { header: "Origen",   valor: (r) => r.origen || "" },
        { header: "Galpones",  valor: (r) => galponesDeRemito(constantes, r) },
        { header: "Planteles", valor: (r) => [...new Set(r.lineas.map((l) => `#${l.numeroLote}`))].join(" ") },
        ...TIPOS_HUEVO.map((t) => ({
          header: t.label,
          valor: (r) => r.totales?.[t.key] ?? 0,
        })),
        { header: "Total huevos", valor: (r) => r.huevosTotales ?? 0 },
        { header: "Entraron",      valor: (r) => (r.anulado || r.recibido === false ? "" : r.huevosTotales + (r.diferenciaValidacion || 0)) },
        { header: "Diferencia al validar", valor: (r) => r.diferenciaValidacion || 0 },
        { header: "Rotos carga",  valor: (r) => r.rotosCargaTotales ?? 0 },
        { header: "Estado",       valor: (r) => (r.anulado ? "Anulado" : r.recibido === false ? textoPendiente(r) : "Recibido") },
        { header: "Observaciones", valor: (r) => r.observaciones },
      ],
    });

  return (
    <Layout>
      <div className="container-fluid py-4">
        <div className="d-flex flex-wrap justify-content-between align-items-center gap-2 mb-4">
          <div>
            <h1 className="h3 fw-bold mb-1">
              <i className="bi bi-box-arrow-in-down text-success me-2"></i>Recepción de huevos
            </h1>
            <p className="text-muted mb-0 small">
              Cargá acá el remito de papel que llega con el camión. El consumo entra directo; el API
              lo valida el responsable de la incubadora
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
              disabled={loading || stockGranja.length === 0}
              title={
                stockGranja.length === 0
                  ? "No hay planteles en postura ni huevos en la granja"
                  : "Cargar el remito de papel que llegó"
              }
            >
              <i className="bi bi-plus-lg me-1"></i>Cargar remito
            </button>
          </div>
        </div>

        {loading ? (
          <div className="text-center py-5">
            <div className="spinner-border text-success"></div>
          </div>
        ) : (
          <>
            {/* API cargado que espera la validación de la incubadora (28/12). */}
            {aValidar.length > 0 && (
              <div className="mb-4">
                <h5 className="fw-bold text-secondary mb-1">API a validar</h5>
                <p className="text-muted small mb-2">
                  Ya salió de la granja, pero no entra al stock de la incubadora hasta que su
                  responsable controla las cantidades y lo valida.
                </p>
                <div className="row g-3">
                  {aValidar.map((r) => (
                    <RemitoEnViaje key={`${r._id}-${r.updatedAt}`} remito={r} constantes={constantes} onRecibido={cargar} />
                  ))}
                </div>
              </div>
            )}

            {/* Los que había cargado la granja y quedaron en viaje (hasta el 26/12). */}
            {enViaje.length > 0 && (
              <div className="mb-4">
                <h5 className="fw-bold text-secondary mb-1">Remitos en viaje sin recibir</h5>
                <p className="text-muted small mb-2">
                  Los había cargado la granja: no los cargues de nuevo, recibilos acá con el código
                  del papel.
                </p>
                <div className="row g-3">
                  {enViaje.map((r) => (
                    <RemitoEnViaje key={r._id} remito={r} constantes={constantes} onRecibido={cargar} />
                  ))}
                </div>
              </div>
            )}

            {conFaltante.length > 0 && (
              <div className="alert alert-warning mb-4">
                <div className="fw-bold mb-1">
                  <i className="bi bi-hourglass-split me-1"></i>
                  Falta que la granja cargue recolecciones
                </div>
                <div className="small mb-2">
                  Estos huevos ya llegaron, pero no están cargados en{" "}
                  <strong>Recolección de huevos</strong>: por eso la granja está en negativo. Se
                  acomoda solo cuando los carguen.
                </div>
                <ul className="small mb-0 ps-3">
                  {conFaltante.map((r) => (
                    <li key={r._id}>
                      <strong>Remito {r.numeroRemito}</strong>: {formatearNumero(r.faltanteTotal)} huevos
                      <span className="text-muted d-block">{detalleFaltante(r)}</span>
                    </li>
                  ))}
                </ul>
              </div>
            )}

            {/* Lo que hay en la granja (negativo: llegó y falta cargar la recolección). El stock ya recibido en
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
                      <strong className={granjaPorTipo[t.key] < 0 ? "text-danger" : t.clase}>
                        {formatearNumero(granjaPorTipo[t.key])}
                      </strong>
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
                              {textoDiferencia(r) && (
                                <span className="d-block small text-warning-emphasis text-nowrap">{textoDiferencia(r)}</span>
                              )}
                            </td>
                            <td className="text-center">
                              {r.anulado ? (
                                <span className="badge bg-secondary">Anulado</span>
                              ) : r.recibido === false ? (
                                <span className="badge bg-warning text-dark">{textoPendiente(r)}</span>
                              ) : (
                                <span
                                  className="badge bg-success"
                                  title={r.recibidoPor ? `Recibió ${r.recibidoPor.nombreUsuario}` : ""}
                                >
                                  Recibido
                                </span>
                              )}
                              {!r.anulado && r.faltanteTotal > 0 && (
                                <span className="badge bg-danger-subtle text-danger-emphasis d-block mt-1" title={detalleFaltante(r)}>
                                  <i className="bi bi-hourglass-split me-1"></i>sin recolección {formatearNumero(r.faltanteTotal)}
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
                            <span className="badge bg-warning text-dark">{textoPendiente(r)}</span>
                          ) : (
                            <span className="badge bg-success">Recibido</span>
                          )}
                          {!r.anulado && r.faltanteTotal > 0 && (
                            <span className="badge bg-danger-subtle text-danger-emphasis">
                              sin recolección {formatearNumero(r.faltanteTotal)}
                            </span>
                          )}
                        </div>
                        <div className="row g-2 small">
                          <div className="col-6">
                            <span className="text-muted">Fecha:</span>{" "}
                            {formatearFechaLocal(r.fecha)}
                          </div>
                          <div className="col-6">
                            <span className="text-muted">Total:</span>{" "}
                            <strong>{formatearNumero(r.huevosTotales)}</strong>
                            {textoDiferencia(r) && (
                              <span className="d-block text-warning-emphasis">{textoDiferencia(r)}</span>
                            )}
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

export default RecepcionHuevosPage;
