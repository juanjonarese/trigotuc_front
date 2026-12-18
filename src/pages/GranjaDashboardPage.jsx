import React, { useState, useEffect, useCallback, useRef } from "react";
import { tienePermiso } from "../utils/permisos";
import * as XLSX from "xlsx";
import { useNavigate } from "react-router-dom";
import Layout from "../components/Layout";
import Pagination from "../components/Pagination";
import BotonExcel from "../components/BotonExcel";
import { escapeHtml } from "../utils/escapeHtml";
import { cadaTanto } from "../utils/sondeo";
import {
  BADGE_ESPECIE, especieDe, especieDelLote, etiquetaEspecie, claveEntero, claveTrozado,
  nombrarEspecie, textoCalibre, conEspecie,
} from "../utils/especies";
import CalibreTable, { calcularCajones } from "../components/CalibreTable";
import DesgloseFaena from "../components/DesgloseFaena";
import { TrozarCamaraModal, TrozadosCamaraLista } from "../components/TrozarCamaraModal";
import { RenderCamaraModal, EnviosRenderLista } from "../components/RenderCamaraModal";
import { ReservaTrozadoModal } from "../components/ReservaTrozadoModal";
import { obtenerResumenStock, obtenerLotes, eliminarLote, actualizarLote, obtenerMovimientosCamara } from "../services/api";
import Swal from "sweetalert2";
import { exportarTablaExcel } from "../utils/exportarExcel";

const fmtNum = (n) =>
  n != null ? new Intl.NumberFormat("es-AR", { maximumFractionDigits: 2 }).format(n) : "—";

// ── Modal editar lote ────────────────────────────────────────────────────────
const EditarLoteModal = ({ lote, onClose, onGuardado }) => {
  const calibreRef = useRef(null);
  const [saving, setSaving] = useState(false);
  const [lineas, setLineas] = useState(
    (lote.calibres || []).map((c) => ({ especie: especieDe(c), calibre: c.calibre, pollos: c.pollos }))
  );
  const [form, setForm] = useState({
    // Se guarda `unidadesFaenadas`; lo recibido se reconstruye sumándole de vuelta
    // los muertos y los que volvieron a granja. Este modal no edita muertos: el
    // backend usa los del lote para volver a derivar las faenadas.
    unidadesRecibidas:
      lote.unidadesFaenadas != null
        ? String(Number(lote.unidadesFaenadas) + Number(lote.muertos || 0) + Number(lote.pollosSinFaenar || 0))
        : "",
    kgVivos:             lote.kgVivos             != null ? String(lote.kgVivos)             : "",
    unidadesDecomisadas: lote.unidadesDecomisadas != null ? String(lote.unidadesDecomisadas) : "",
    kgDecomisados:       lote.kgDecomisados       != null ? String(lote.kgDecomisados)       : "",
    unidadesTrozadas:    lote.unidadesTrozadas     != null ? String(lote.unidadesTrozadas)    : "",
    kgTrozados:          lote.kgTrozados           != null ? String(lote.kgTrozados)          : "",
    observaciones:       lote.observaciones || "",
  });

  const handleSubmit = async (e) => {
    e.preventDefault();
    const lineasFinales = calibreRef.current?.getLineas() ?? lineas;
    const calibresPayload = lineasFinales
      .filter((l) => Number(l.pollos) > 0)
      .map((l) => ({ calibre: Number(l.calibre), pollos: Number(l.pollos) }));
    if (calibresPayload.length === 0) {
      Swal.fire("Faltan datos", "Ingresá al menos un calibre con pollos.", "warning"); return;
    }
    setSaving(true);
    try {
      await actualizarLote(lote._id, {
        calibres:            calibresPayload,
        unidadesRecibidas:   form.unidadesRecibidas   !== "" ? Number(form.unidadesRecibidas)   : undefined,
        kgVivos:             form.kgVivos             !== "" ? Number(form.kgVivos)             : undefined,
        unidadesDecomisadas: form.unidadesDecomisadas !== "" ? Number(form.unidadesDecomisadas) : undefined,
        kgDecomisados:       form.kgDecomisados       !== "" ? Number(form.kgDecomisados)       : undefined,
        unidadesTrozadas:    form.unidadesTrozadas     !== "" ? Number(form.unidadesTrozadas)    : undefined,
        kgTrozados:          form.kgTrozados           !== "" ? Number(form.kgTrozados)          : undefined,
        observaciones:       form.observaciones || undefined,
      });
      onGuardado();
      Swal.fire({ icon: "success", title: "Lote actualizado", timer: 1500, showConfirmButton: false });
    } catch (err) {
      Swal.fire("Error", err.message, "error");
    } finally {
      setSaving(false);
    }
  };

  const set = (campo, valor) => setForm((f) => ({ ...f, [campo]: valor }));

  return (
    <>
      <div className="modal show d-block" tabIndex="-1">
        <div className="modal-dialog modal-lg modal-dialog-scrollable">
          <div className="modal-content">
            <div className="modal-header bg-warning text-dark">
              <h5 className="modal-title">
                <i className="bi bi-pencil-square me-2"></i>
                Editar lote #{lote.numeroLote} — {new Date(lote.fechaIngreso).toLocaleDateString("es-AR")}
              </h5>
              <button className="btn-close" onClick={onClose} disabled={saving}></button>
            </div>
            <div className="modal-body">
              <form id="form-editar-lote" onSubmit={handleSubmit}>

                {/* Calibres */}
                <div className="mb-4">
                  <div className="fw-semibold mb-2 small text-uppercase text-muted" style={{ letterSpacing: "0.05em" }}>
                    Calibres en cámara
                  </div>
                  <CalibreTable ref={calibreRef} lineas={lineas} onChange={setLineas} especie={especieDelLote(lote)} showTotals />
                </div>

                {/* Datos de faena */}
                <div className="mb-4">
                  <div className="fw-semibold mb-2 small text-uppercase text-muted" style={{ letterSpacing: "0.05em" }}>
                    Datos de faena
                  </div>
                  <div className="row g-3">
                    <div className="col-6 col-md-3">
                      <label className="form-label fw-semibold small">Unidades recibidas</label>
                      <input type="number" className="form-control" min="0" placeholder="0"
                        value={form.unidadesRecibidas} onChange={(e) => set("unidadesRecibidas", e.target.value)} />
                      <div className="form-text small">Todo lo que bajó del camión, muertos incluidos.</div>
                    </div>
                    <div className="col-6 col-md-3">
                      <label className="form-label fw-semibold small">Kg vivos</label>
                      <input type="number" className="form-control" min="0" step="0.01" placeholder="0"
                        value={form.kgVivos} onChange={(e) => set("kgVivos", e.target.value)} />
                    </div>
                    <div className="col-6 col-md-3">
                      <label className="form-label fw-semibold small text-danger">Decomisados (u)</label>
                      <input type="number" className="form-control" min="0" placeholder="0"
                        value={form.unidadesDecomisadas} onChange={(e) => set("unidadesDecomisadas", e.target.value)} />
                    </div>
                    <div className="col-6 col-md-3">
                      <label className="form-label fw-semibold small text-danger">Decomisados (kg)</label>
                      <input type="number" className="form-control" min="0" step="0.01" placeholder="0"
                        value={form.kgDecomisados} onChange={(e) => set("kgDecomisados", e.target.value)} />
                    </div>
                    <div className="col-6 col-md-3">
                      <label className="form-label fw-semibold small text-warning">Trozados (u)</label>
                      <input type="number" className="form-control" min="0" placeholder="0"
                        value={form.unidadesTrozadas} onChange={(e) => set("unidadesTrozadas", e.target.value)} />
                    </div>
                    <div className="col-6 col-md-3">
                      <label className="form-label fw-semibold small text-warning">Trozados (kg)</label>
                      <input type="number" className="form-control" min="0" step="0.01" placeholder="0"
                        value={form.kgTrozados} onChange={(e) => set("kgTrozados", e.target.value)} />
                    </div>
                  </div>

                  {/* Cierre de faena en vivo. Los muertos no se editan acá: se
                      muestran los del lote, que son los que usa el backend. */}
                  <DesgloseFaena
                    className="mt-3"
                    unidadesRecibidas={form.unidadesRecibidas}
                    muertos={lote.muertos || 0}
                    pollosSinFaenar={lote.pollosSinFaenar || 0}
                    pollosCalibres={lineas.reduce((a, l) => a + (Number(l.pollos) || 0), 0)}
                    unidadesTrozadas={form.unidadesTrozadas}
                    unidadesDecomisadas={form.unidadesDecomisadas}
                  />
                </div>

                {/* Observaciones */}
                <div>
                  <label className="form-label fw-semibold small">Observaciones</label>
                  <textarea className="form-control" rows={2} value={form.observaciones}
                    onChange={(e) => set("observaciones", e.target.value)} />
                </div>

              </form>
            </div>
            <div className="modal-footer">
              <button className="btn btn-outline-secondary" onClick={onClose} disabled={saving}>Cancelar</button>
              <button type="submit" form="form-editar-lote" className="btn btn-warning" disabled={saving}>
                {saving && <span className="spinner-border spinner-border-sm me-1"></span>}
                <i className="bi bi-check-circle me-1"></i>Guardar cambios
              </button>
            </div>
          </div>
        </div>
      </div>
      <div className="modal-backdrop show"></div>
    </>
  );
};

// ────────────────────────────────────────────────────────────────────────────
// ── Cuenta corriente de stock ───────────────────────────────────────────────
// Cuánto suma o resta un movimiento, en cajones (pollo entero) y cajas (trozado).
//
// El `detalle` guarda SIEMPRE valores absolutos y la dirección la marca `tipo`
// (ver models/movimientoCamara.model.js). Por eso:
//   · ingreso        → suma
//   · salida         → resta
//   · transferencia  → 0: mueve entre cámaras nuestras, el total no cambia
//   · ajuste         → 0: son documentales ("edición manual del lote #13",
//                     "envío eliminado"). Guardan una FOTO de lo afectado, no un
//                     delta con signo, así que no se puede saber para qué lado
//                     van. Se listan igual, marcados, pero no mueven el saldo.
// La salida de mostrador lleva también huevo y pollitos en el mismo movimiento:
// no son stock de cámara y no se listan acá.
const esLineaDeCamara = (d) => d.clase === "entero" || d.clase === "trozado";

const movimientoEnUnidades = (m) => {
  // El trozado en cámara (2026-11-11) mueve para los dos lados en el mismo
  // movimiento: salen cajones de entero y entran cajas de trozado. La dirección
  // la dice cada línea (`sentido`), no el `tipo`.
  if (m.tipo === "transformacion") {
    let cajones = 0;
    let cajas = 0;
    for (const d of m.detalle || []) {
      const s = d.sentido === "entra" ? 1 : d.sentido === "sale" ? -1 : 0;
      if (d.clase === "entero") cajones += s * (Number(d.cajones) || 0);
      else if (d.clase === "trozado") cajas += s * (Number(d.cajas) || 0);
    }
    return { cajones, cajas, mueveSaldo: true };
  }
  let cajones = 0;
  let cajas = 0;
  for (const d of m.detalle || []) {
    if (d.clase === "entero") cajones += Number(d.cajones) || 0;
    else if (d.clase === "trozado") cajas += Number(d.cajas) || 0;
  }
  const signo = m.tipo === "ingreso" ? 1 : m.tipo === "salida" ? -1 : 0;
  return { cajones: cajones * signo, cajas: cajas * signo, mueveSaldo: signo !== 0 };
};

// Arma el extracto con saldo corriente. Los movimientos vienen del más nuevo al
// más viejo, así que el saldo se calcula HACIA ATRÁS desde el stock actual: así
// la primera fila siempre coincide con lo que hay hoy en cámara, aunque la
// consulta esté limitada a los últimos N movimientos y no arranque de cero.
const MOVIMIENTOS_POR_PAGINA = 100;

const armarCuentaCorriente = (movimientos, saldoActualCajones, saldoActualCajas) => {
  let cajones = saldoActualCajones;
  let cajas = saldoActualCajas;
  return movimientos.map((m) => {
    const delta = movimientoEnUnidades(m);
    const fila = { ...m, delta, saldoCajones: cajones, saldoCajas: cajas };
    // El saldo de la fila siguiente (más vieja) es el de esta menos su efecto.
    cajones -= delta.cajones;
    cajas -= delta.cajas;
    return fila;
  });
};

const GranjaDashboardPage = () => {
  const navigate = useNavigate();
  // Permisos (30/11): el historial y trozar / reservar / render son acciones de Stock.
  const mandaTodo = tienePermiso("frigo.stock.historial");
  const puedeGestionar = tienePermiso("frigo.stock.trozar");
  const puedeFaenar = tienePermiso("frigo.faena");

  const [resumen, setResumen] = useState({
    totalPollosVivos: 0,
    totalKg: 0,
    cajonesDisponibles: 0,
    porCalibre: [],
    stockCañete: [],
    stockTrigotuc: [],
    trozadosCañete: [],
    trozadosTrigotuc: [],
  });
  const [lotes, setLotes]         = useState([]);
  const [loading, setLoading]     = useState(true);
  const [error, setError]         = useState(null);
  const [loteEditar, setLoteEditar] = useState(null);
  const [mostrarTrozar, setMostrarTrozar] = useState(false);
  const [mostrarRender, setMostrarRender] = useState(false);
  const [modoReserva, setModoReserva] = useState(null); // "reservar" | "liberar"
  const [recargarTrozados, setRecargarTrozados] = useState(0);

  const [mostrarHistorial, setMostrarHistorial] = useState(false);
  const [historial, setHistorial] = useState([]);
  const [cargandoHistorial, setCargandoHistorial] = useState(false);
  const [filtroOrigen, setFiltroOrigen] = useState("");
  const [paginaMov, setPaginaMov] = useState(1);

  const cargarDatos = useCallback(async () => {
    try {
      const [resumenData, lotesData] = await Promise.all([
        obtenerResumenStock(),
        obtenerLotes(),
      ]);
      setResumen(resumenData);
      setLotes(lotesData.filter((l) => l.estado === "activo"));
      setError(null);
    } catch {
      setError("Error al cargar datos de la granja");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    cargarDatos();
    // Cada 60 s y solo con la pestaña a la vista (2026-12-18: conexiones de Atlas).
    return cadaTanto(cargarDatos, 60000);
  }, [cargarDatos]);

  const formatNum = fmtNum;

  // Extracto con saldo corriente, anclado al stock que hay HOY en cámara. Va
  // acá arriba porque lo usan tanto la tabla como la exportación a Excel.
  const cajasEnCamara = [
    ...(resumen.trozadosCañeteDetalle || []),
    ...(resumen.trozadosTrigotucDetalle || []),
  ].reduce((a, t) => a + (Number(t.cajas) || 0), 0);
  const cuentaCorriente = armarCuentaCorriente(
    historial,
    resumen.cajonesDisponibles || 0,
    cajasEnCamara
  );
  // El saldo se calcula sobre la lista COMPLETA y recién después se corta la
  // página: si se paginara antes, cada página volvería a arrancar del stock de hoy.
  const movimientosPagina = cuentaCorriente.slice(
    (paginaMov - 1) * MOVIMIENTOS_POR_PAGINA,
    paginaMov * MOVIMIENTOS_POR_PAGINA
  );

  // Historial de movimientos de stock (superadmin y admin)
  const cargarHistorial = async (origen = filtroOrigen) => {
    setCargandoHistorial(true);
    try {
      // El historial se pagina en pantalla, así que se trae completo. 3000 es el
      // tope que acepta el backend (movimientoCamara.services.js).
      const data = await obtenerMovimientosCamara({ origen, limite: 3000 });
      setHistorial(data);
      setPaginaMov(1);
    } catch (err) {
      Swal.fire("Error", err.message, "error");
    } finally {
      setCargandoHistorial(false);
    }
  };

  const toggleHistorial = () => {
    const abrir = !mostrarHistorial;
    setMostrarHistorial(abrir);
    if (abrir) cargarHistorial();
  };
  // Excel: el historial de movimientos tal cual la tabla, con el detalle de
  // líneas concatenado en una columna (cada movimiento puede tener varias).
  const exportarHistorialExcel = () => {
    const OP_LABEL = {
      faena: "Faena (ingreso)", venta_pos: "Venta POS", venta_mostrador: "Venta mostrador",
      despacho: "Despacho", envio_camara: "Envío entre cámaras", ajuste_manual: "Ajuste manual",
      trozado: "Trozado en cámara", render: "Envío a render", reserva_trozado: "Reserva para trozar",
    };
    const TIPOS = { filet: "Filet", pata: "Pata muslo", alita: "Alita", menudo: "Menudo", carcaza: "Carcaza", trocitos: "Trocitos" };
    const detalleTxt = (m) => {
      const nombrar = nombrarEspecie(m.detalle);
      // Solo lo de cámara: la salida de mostrador también lleva huevo y pollitos,
      // que no son de este stock y no tienen cajones ni cajas.
      return (m.detalle || []).filter(esLineaDeCamara).map((d) =>
        d.clase === "entero"
          ? textoCalibre(d, nombrar) + ": " + d.cajones + " caj"
          : conEspecie(d, TIPOS[d.tipo] || d.tipo, nombrar) + ": " + d.cajas + " cajas"
      ).join(" · ");
    };

    exportarTablaExcel({
      filas: cuentaCorriente,
      nombreHoja: "Movimientos de stock",
      nombreArchivo: "Frigorifico_historial_stock",
      columnas: [
        { header: "Fecha",     valor: (m) => new Date(m.fecha).toLocaleString("es-AR") },
        { header: "Origen",    valor: (m) => (m.origen === "dropbox" ? "POS (histórico)" : "Usuario") },
        { header: "Tipo",      valor: (m) => m.tipo },
        { header: "Operación", valor: (m) => OP_LABEL[m.operacion] || m.operacion },
        { header: "Cámara",    valor: (m) => m.camara },
        { header: "Cámara destino", valor: (m) => m.camaraDestino },
        { header: "Producto",  valor: (m) => m.producto },
        { header: "Detalle",   valor: (m) => detalleTxt(m), ancho: 40 },
        { header: "Entra cajones", valor: (m) => (m.delta.cajones > 0 ? m.delta.cajones : "") },
        { header: "Sale cajones",  valor: (m) => (m.delta.cajones < 0 ? -m.delta.cajones : "") },
        { header: "Entra cajas",   valor: (m) => (m.delta.cajas > 0 ? m.delta.cajas : "") },
        { header: "Sale cajas",    valor: (m) => (m.delta.cajas < 0 ? -m.delta.cajas : "") },
        { header: "Saldo cajones", valor: (m) => m.saldoCajones },
        { header: "Saldo cajas",   valor: (m) => m.saldoCajas },
        { header: "Referencia", valor: (m) => {
            const r = m.referencia || {};
            return [r.numeroTrozado, r.numeroRender, r.numeroLote != null ? "Lote #" + r.numeroLote : null, r.numeroEnvio, r.ticket]
              .filter(Boolean).join(" · ");
          } },
        { header: "Usuario",       valor: (m) => m.registradoPorNombre || m.registradoPor?.nombreUsuario },
        { header: "Observaciones", valor: (m) => m.observaciones },
      ],
    });
  };


  const cambiarFiltroOrigen = (origen) => {
    setFiltroOrigen(origen);
    cargarHistorial(origen);
  };

  const handleEliminarLote = async (lote) => {
    const confirm = await Swal.fire({
      title: "¿Eliminar carga?",
      html: `Se eliminará el lote del <strong>${new Date(lote.fechaIngreso).toLocaleDateString("es-AR")}</strong> y todas sus ventas y actualizaciones asociadas.`,
      icon: "warning",
      showCancelButton: true,
      confirmButtonColor: "#dc3545",
      confirmButtonText: "Sí, eliminar",
      cancelButtonText: "Cancelar",
    });
    if (!confirm.isConfirmed) return;
    try {
      await eliminarLote(lote._id);
      Swal.fire("Eliminado", "La carga fue eliminada.", "success");
      cargarDatos();
    } catch (err) {
      Swal.fire("Error", err.message || "No se pudo eliminar la carga.", "error");
    }
  };

  const imprimirLote = (lote) => {
    const totalCajones = (lote.calibres || []).reduce((a, c) => a + c.cajones, 0);
    const pctDecom = lote.unidadesFaenadas > 0
      ? (lote.unidadesDecomisadas / lote.unidadesFaenadas * 100).toFixed(2)
      : null;
    const pctTroz = lote.unidadesFaenadas > 0
      ? (lote.unidadesTrozadas / lote.unidadesFaenadas * 100).toFixed(2)
      : null;
    const promKg = lote.unidadesFaenadas > 0
      ? (lote.kgVivos / lote.unidadesFaenadas).toFixed(3)
      : null;

    const fmt = (n) => n != null ? new Intl.NumberFormat("es-AR", { maximumFractionDigits: 2 }).format(n) : "—";

    const calibresHtml = (lote.calibres || []).map(c =>
      `<span class="badge">${textoCalibre(c, nombrarEspecie(lote.calibres))}: ${fmt(c.cajones)} cajones (${fmt(c.cajones * 20)} kg)</span>`
    ).join("");

    const html = `<!DOCTYPE html>
<html lang="es">
<head>
  <meta charset="UTF-8"/>
  <title>Lote ${lote.numeroLote ? "#" + lote.numeroLote : ""}</title>
  <style>
    * { box-sizing: border-box; margin: 0; padding: 0; }
    body { font-family: Arial, sans-serif; font-size: 13px; color: #222; padding: 32px; }
    .header { display: flex; align-items: center; gap: 20px; border-bottom: 2px solid #222; padding-bottom: 16px; margin-bottom: 20px; }
    .header img { height: 60px; }
    .header-text h1 { font-size: 20px; font-weight: bold; }
    .header-text p { font-size: 12px; color: #555; }
    .title-row { display: flex; justify-content: space-between; align-items: baseline; margin-bottom: 16px; }
    .lote-num { font-size: 22px; font-weight: bold; }
    .fecha { font-size: 13px; color: #555; }
    section { margin-bottom: 18px; }
    section h2 { font-size: 13px; font-weight: bold; text-transform: uppercase; letter-spacing: 0.05em; color: #555; border-bottom: 1px solid #ddd; padding-bottom: 4px; margin-bottom: 10px; }
    .grid { display: grid; grid-template-columns: 1fr 1fr; gap: 6px 24px; }
    .row-item { display: flex; justify-content: space-between; padding: 3px 0; border-bottom: 1px dotted #e0e0e0; }
    .row-item span:first-child { color: #555; }
    .row-item strong { color: #111; }
    .badge { display: inline-block; background: #e8f0fe; color: #1a56db; border: 1px solid #c3d3f5; border-radius: 4px; padding: 2px 8px; margin: 2px; font-size: 12px; }
    .highlight { font-size: 18px; font-weight: bold; color: #16a34a; }
    .danger { color: #dc2626; }
    .warn { color: #d97706; }
    footer { margin-top: 32px; border-top: 1px solid #ddd; padding-top: 10px; font-size: 11px; color: #888; text-align: right; }
    @media print { body { padding: 16px; } button { display: none; } }
  </style>
</head>
<body>
  <div class="header">
    <img src="/logo_trigotuc.png" alt="Logo Trigotuc"/>
    <div class="header-text">
      <h1>Trigotuc <span style="color:#d97706">Avícola</span></h1>
      <p>Resumen de Lote de Faena</p>
    </div>
  </div>

  <div class="title-row">
    <div class="lote-num">Lote ${lote.numeroLote ? "#" + lote.numeroLote : "(sin número)"}</div>
    <div class="fecha">Fecha de ingreso: ${new Date(lote.fechaIngreso).toLocaleDateString("es-AR")}</div>
  </div>

  <section>
    <h2>Stock en cámara</h2>
    <div style="margin-bottom:8px">${calibresHtml}</div>
    <div class="grid">
      <div class="row-item"><span>Cajones totales</span><strong>${fmt(totalCajones)}</strong></div>
      <div class="row-item"><span>Kg totales</span><strong>${fmt(lote.pesoTotal)}</strong></div>
      ${lote.pesoPromedio > 0 ? `<div class="row-item"><span>Kg por pollo</span><strong>${fmt(lote.pesoPromedio)}</strong></div>` : ""}
    </div>
  </section>

  ${lote.kgVivos > 0 ? `
  <section>
    <h2>Datos de faena</h2>
    <div class="grid">
      ${lote.unidadesFaenadas > 0 ? `<div class="row-item"><span>Pollos vivos</span><strong>${fmt(lote.unidadesFaenadas)}</strong></div>` : ""}
      <div class="row-item"><span>Kg vivos</span><strong>${fmt(lote.kgVivos)}</strong></div>
      ${promKg ? `<div class="row-item"><span>Prom. kg/pollo vivo</span><strong>${promKg}</strong></div>` : ""}
      ${lote.unidadesDecomisadas > 0 ? `<div class="row-item"><span class="danger">Decomisados (u)</span><strong class="danger">${fmt(lote.unidadesDecomisadas)}${pctDecom ? " (" + pctDecom + "%)" : ""}</strong></div>` : ""}
      ${lote.kgDecomisados > 0 ? `<div class="row-item"><span class="danger">Decomisados (kg)</span><strong class="danger">${fmt(lote.kgDecomisados)}</strong></div>` : ""}
      ${lote.unidadesTrozadas > 0 ? `<div class="row-item"><span class="warn">Trozados (u)</span><strong class="warn">${fmt(lote.unidadesTrozadas)}${pctTroz ? " (" + pctTroz + "%)" : ""}</strong></div>` : ""}
      ${lote.kgTrozados > 0 ? `<div class="row-item"><span class="warn">Trozados (kg)</span><strong class="warn">${fmt(lote.kgTrozados)}</strong></div>` : ""}
    </div>
  </section>
  ` : ""}

  ${lote.rendimientoFaena != null ? `
  <section>
    <h2>Rendimiento de faena</h2>
    <div class="highlight">${fmt(lote.rendimientoFaena)}%</div>
  </section>
  ` : ""}

  ${lote.observaciones ? `
  <section>
    <h2>Observaciones</h2>
    <p>${escapeHtml(lote.observaciones)}</p>
  </section>
  ` : ""}

  <footer>Impreso el ${new Date().toLocaleDateString("es-AR")} — Trigotuc Avícola</footer>

  <script>window.onload = () => { window.print(); }<\/script>
</body>
</html>`;

    const win = window.open("", "_blank", "width=800,height=700");
    win.document.write(html);
    win.document.close();
  };

  const exportarLoteExcel = (lote) => {
    const totalCajones = (lote.calibres || []).reduce((a, c) => a + c.cajones, 0);
    const rows = [
      ["RESUMEN LOTE"],
      [""],
      ["Nro Lote",       lote.numeroLote ? `#${lote.numeroLote}` : "—"],
      ["Fecha ingreso",  new Date(lote.fechaIngreso).toLocaleDateString("es-AR")],
      ["Estado",         lote.estado],
      [""],
      ["STOCK EN CÁMARA"],
      ["Cajones totales", totalCajones],
      ["Kg totales",      lote.pesoTotal],
      ["Kg/pollo",        lote.pesoPromedio || "—"],
      [""],
      ...(lote.calibres || []).map(c => [textoCalibre(c, nombrarEspecie(lote.calibres)), `${c.cajones} cajones`]),
      [""],
      ["DATOS DE FAENA"],
      ["Pollos vivos",         lote.unidadesFaenadas || "—"],
      ["Kg vivos",             lote.kgVivos          || "—"],
      ["Prom. kg/pollo vivo",  lote.unidadesFaenadas > 0 ? Math.round(lote.kgVivos / lote.unidadesFaenadas * 1000) / 1000 : "—"],
      ["Decomisados (u)",      lote.unidadesDecomisadas || 0],
      ["Decomisados (kg)",     lote.kgDecomisados       || 0],
      ["Decomisados (%)",      lote.unidadesFaenadas > 0 ? `${Math.round(lote.unidadesDecomisadas / lote.unidadesFaenadas * 10000) / 100}%` : "—"],
      ["Trozados (u)",         lote.unidadesTrozadas    || 0],
      ["Trozados (kg)",        lote.kgTrozados          || 0],
      ["Trozados (%)",         lote.unidadesFaenadas > 0 ? `${Math.round(lote.unidadesTrozadas / lote.unidadesFaenadas * 10000) / 100}%` : "—"],
      ["Rendimiento faena",    lote.rendimientoFaena != null ? `${formatNum(lote.rendimientoFaena)}%` : "—"],
    ];
    const ws = XLSX.utils.aoa_to_sheet(rows);
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, "Lote");
    XLSX.writeFile(wb, `Lote_${lote.numeroLote || lote._id}_${new Date().toISOString().split("T")[0]}.xlsx`);
  };

const totalCañeteKg          = (resumen.stockCañete || []).reduce((a, c) => a + c.cajones * 20, 0);
  const totalTrigotucKg        = (resumen.stockTrigotuc || []).reduce((a, c) => a + c.cajones * 20, 0);
  const totalCañeteTrozadosKg  = (resumen.trozadosCañete || []).reduce((a, t) => a + t.kgTotal, 0);
  const totalTrigotucTrozadosKg = (resumen.trozadosTrigotuc || []).reduce((a, t) => a + t.kgTotal, 0);
  const TIPOS_LABEL = { filet: "Filet", pata: "Pata muslo", alita: "Alita", menudo: "Menudo", carcaza: "Carcaza", trocitos: "Trocitos" };
  const TIPOS_ORDER = ["filet", "pata", "alita", "menudo", "carcaza", "trocitos"];

  // Total combinado por tipo + clase (suma Cañete + Trigotuc), para mostrar A/B.
  const trozadosTotalesMap = {};
  for (const t of [...(resumen.trozadosCañeteDetalle || []), ...(resumen.trozadosTrigotucDetalle || [])]) {
    const clase = t.clase || "A";
    const k = `${t.tipo}|${clase}`;
    if (!trozadosTotalesMap[k]) trozadosTotalesMap[k] = { tipo: t.tipo, clase, cajas: 0, kgTotal: 0 };
    trozadosTotalesMap[k].cajas   += t.cajas;
    trozadosTotalesMap[k].kgTotal += t.kgTotal;
  }
  const trozadosTotales = Object.values(trozadosTotalesMap)
    .filter((t) => t.cajas > 0)
    .sort((a, b) => (TIPOS_ORDER.indexOf(a.tipo) - TIPOS_ORDER.indexOf(b.tipo)) || a.clase.localeCompare(b.clase));


  return (
    <Layout>
      <div className="container-fluid">
      {/* ── Header ── */}
      <div className="d-flex flex-wrap gap-2 justify-content-between align-items-center mb-4">
        <h1 className="h3 mb-0">
          <i className="bi bi-snow me-2 text-warning"></i>
          Frigorífico — Stock
        </h1>
        <div className="d-flex flex-wrap gap-2">
          {puedeFaenar && (
              <button
                className="btn btn-success btn-sm"
                onClick={() => navigate("/frigorifico/lotes/nuevo")}
              >
                <i className="bi bi-plus-circle me-1"></i>
                Nuevo Lote
              </button>
            )}
          {tienePermiso("frigo.envio-camara") && (
            <button
              className="btn btn-outline-secondary btn-sm"
              onClick={() => navigate("/frigorifico/envios")}
            >
              <i className="bi bi-truck me-1"></i>
              Envíos
            </button>
          )}
          <button
            className="btn btn-outline-secondary btn-sm"
            onClick={cargarDatos}
            title="Refrescar"
          >
            <i className="bi bi-arrow-clockwise"></i>
          </button>
        </div>
      </div>

      {error && <div className="alert alert-danger">{error}</div>}

      {/* ── Stock total ── */}
      <div className="card border-0 shadow-sm mb-2" style={{ background: "#f0f4f8" }}>
        <div className="card-header border-0 py-2" style={{ background: "transparent" }}>
          <h6 className="mb-0 text-secondary fw-semibold">
            <i className="bi bi-layers me-2"></i>
            Stock total — todas las cámaras
          </h6>
        </div>
        <div className="card-body py-3">
          {resumen.cajonesDisponibles === 0 && trozadosTotales.length === 0 ? (
            <p className="text-muted small mb-0">Sin stock en cámara.</p>
          ) : (
            <div className="d-flex flex-wrap gap-4">
              {/* Pollos faenados */}
              {resumen.cajonesDisponibles > 0 && (
                <div>
                  <div className="text-muted small mb-2">Faenado (entero)</div>
                  <div className="d-flex flex-wrap gap-2">
                    {/* ⚠️ La misma clave no es el calibre: pollo, gallina y gallo
                        comparten calibres y son stocks distintos. Cada tarjeta
                        lleva su especie o no se sabe qué se está mirando. */}
                    {(resumen.porCalibre || []).map((c) => (
                      <div key={claveEntero(c)} className="text-center border rounded px-2 py-1">
                        <span className={`badge d-block mb-1 ${BADGE_ESPECIE[especieDe(c)]}`}>
                          {etiquetaEspecie(especieDe(c))} · Cal. {c.calibre}
                        </span>
                        <div className="fw-bold small">{formatNum(c.cajones)} caj</div>
                        <div className="text-muted" style={{ fontSize: "0.72rem" }}>{formatNum(c.cajones * 20)} kg</div>
                      </div>
                    ))}
                    {(resumen.porCalibre || []).length > 1 && (
                      <div className="d-flex flex-column justify-content-center ms-1 border-start ps-3">
                        <div className="fw-bold">{formatNum(resumen.cajonesDisponibles)} caj</div>
                        <div className="text-muted small">{formatNum(resumen.totalKg)} kg</div>
                      </div>
                    )}
                  </div>
                </div>
              )}
              {/* Trozados */}
              {trozadosTotales.length > 0 && (
                <div>
                  <div className="text-muted small mb-2">Trozados</div>
                  <div className="d-flex flex-wrap gap-2">
                    {trozadosTotales.map((t) => (
                      <div key={claveTrozado(t)} className="text-center border rounded px-2 py-1">
                        <span className={`badge d-block mb-1 ${BADGE_ESPECIE[especieDe(t)]}`}>
                          {etiquetaEspecie(especieDe(t))} · {TIPOS_LABEL[t.tipo]} · {t.clase}
                        </span>
                        <div className="fw-bold small">{formatNum(t.cajas)} cajas</div>
                        <div className="text-muted" style={{ fontSize: "0.72rem" }}>{formatNum(t.kgTotal)} kg</div>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>
          )}
        </div>
      </div>

      {/* ── Separador sección cámaras ── */}
      {(totalCañeteKg > 0 || totalTrigotucKg > 0 || totalCañeteTrozadosKg > 0 || totalTrigotucTrozadosKg > 0 || (resumen.reservaTrozadoCañete || []).length > 0) && (
        <div className="d-flex align-items-center gap-2 mt-4 mb-3">
          <hr className="flex-grow-1 m-0" />
          <span className="text-muted fw-semibold text-uppercase px-2"
            style={{ fontSize: "0.72rem", letterSpacing: "0.08em", whiteSpace: "nowrap" }}>
            <i className="bi bi-snow me-1"></i>
            Distribución por cámara
          </span>
          <hr className="flex-grow-1 m-0" />
        </div>
      )}

      {/* ── Stock por cámara ── */}
      {(totalCañeteKg > 0 || totalTrigotucKg > 0 || totalCañeteTrozadosKg > 0 || totalTrigotucTrozadosKg > 0 || (resumen.reservaTrozadoCañete || []).length > 0) && (
        <div className="row g-3 mb-4">
          {/* Cámara Cañete */}
          <div className="col-12 col-md-6">
            <div className="card border-0 shadow-sm h-100">
              <div className="card-header bg-white py-2 d-flex justify-content-between align-items-center">
                <h6 className="mb-0">
                  <i className="bi bi-snow me-2 text-info"></i>
                  Cámara Cañete
                </h6>
                {puedeGestionar && (
                  <div className="d-flex gap-2">
                    {(resumen.stockCañete || []).some((c) => c.cajones > 0) && (
                      <button className="btn btn-outline-warning btn-sm py-0" onClick={() => setModoReserva("reservar")}
                        title="Apartar cajones para trozar en los próximos días (salen del stock para la venta)">
                        <i className="bi bi-bookmark-plus me-1"></i>Reservar
                      </button>
                    )}
                    {((resumen.stockCañete || []).some((c) => c.cajones > 0) ||
                      (resumen.reservaTrozadoCañete || []).some((c) => c.cajones > 0)) && (
                      <button className="btn btn-outline-info btn-sm py-0" onClick={() => setMostrarTrozar(true)}
                        title="Trozar pollo entero que está en esta cámara">
                        <i className="bi bi-scissors me-1"></i>Trozar
                      </button>
                    )}
                    {((resumen.stockCañete || []).some((c) => c.cajones > 0) ||
                      (resumen.trozadosCañete || []).some((t) => t.cajas > 0)) && (
                      <button className="btn btn-outline-danger btn-sm py-0" onClick={() => setMostrarRender(true)}
                        title="Mandar a render lo que no se vende o no está en condiciones de venta">
                        <i className="bi bi-recycle me-1"></i>Render
                      </button>
                    )}
                  </div>
                )}
              </div>
              <div className="card-body py-2">
                {(resumen.stockCañete || []).length === 0 && (resumen.trozadosCañete || []).length === 0 ? (
                  <p className="text-muted small mb-0">Sin stock</p>
                ) : (
                  <>
                    {(resumen.stockCañete || []).length > 0 && (
                      <>
                        <div className="text-muted small mb-1">Faenado (entero)</div>
                        <div className="d-flex flex-wrap gap-2 mb-2">
                          {(resumen.stockCañete || []).map((c) => (
                            <div key={claveEntero(c)} className="text-center border rounded px-2 py-1">
                              <span className={`badge d-block mb-1 ${BADGE_ESPECIE[especieDe(c)]}`}>
                                {etiquetaEspecie(especieDe(c))} · Cal. {c.calibre}
                              </span>
                              <div className="fw-bold small">{formatNum(c.cajones)} caj</div>
                              <div className="text-muted" style={{ fontSize: "0.72rem" }}>{formatNum(c.cajones * 20)} kg</div>
                            </div>
                          ))}
                        </div>
                      </>
                    )}
                    {((resumen.trozadosCañeteDetalle || resumen.trozadosCañete) || []).filter((t) => t.cajas > 0).length > 0 && (
                      <>
                        <div className="text-muted small mb-1">Trozados</div>
                        <div className="d-flex flex-wrap gap-2 mb-2">
                          {((resumen.trozadosCañeteDetalle || resumen.trozadosCañete) || []).filter((t) => t.cajas > 0).map((t) => (
                            <div key={claveTrozado(t)} className="text-center border rounded px-2 py-1">
                              <span className={`badge d-block mb-1 ${BADGE_ESPECIE[especieDe(t)]}`}>
                                {etiquetaEspecie(especieDe(t))} · {TIPOS_LABEL[t.tipo] || t.tipo}{t.clase ? ` · ${t.clase}` : ""}
                              </span>
                              <div className="fw-bold small">{formatNum(t.cajas)} caj</div>
                              <div className="text-muted" style={{ fontSize: "0.72rem" }}>{formatNum(t.kgTotal)} kg</div>
                            </div>
                          ))}
                        </div>
                      </>
                    )}
                  </>
                )}
                <div className="mt-1 text-muted small">
                  Total: <strong>{formatNum(totalCañeteKg + totalCañeteTrozadosKg)} kg</strong>
                </div>
                {(resumen.reservaTrozadoCañete || []).some((c) => c.cajones > 0) && (
                  <div className="mt-3 p-2 rounded border border-warning" style={{ background: "#fff8e6" }}>
                    <div className="d-flex justify-content-between align-items-center mb-1">
                      <span className="small fw-semibold">
                        <i className="bi bi-bookmark-fill text-warning me-1"></i>
                        Reservado para trozar <span className="text-muted fw-normal">(no está para la venta)</span>
                      </span>
                      {puedeGestionar && (
                        <button className="btn btn-link btn-sm p-0" onClick={() => setModoReserva("liberar")}>Liberar</button>
                      )}
                    </div>
                    <div className="d-flex flex-wrap gap-2">
                      {(resumen.reservaTrozadoCañete || []).filter((c) => c.cajones > 0).map((c) => (
                        <div key={claveEntero(c)} className="text-center border rounded px-2 py-1 bg-white">
                          <span className={`badge d-block mb-1 ${BADGE_ESPECIE[especieDe(c)]}`}>
                            {etiquetaEspecie(especieDe(c))} · Cal. {c.calibre}
                          </span>
                          <div className="fw-bold small">{formatNum(c.cajones)} caj</div>
                          <div className="text-muted" style={{ fontSize: "0.72rem" }}>{formatNum(c.cajones * 20)} kg</div>
                        </div>
                      ))}
                    </div>
                  </div>
                )}
              </div>
            </div>
          </div>
          {/* Cámara Trigotuc */}
          <div className="col-12 col-md-6">
            <div className="card border-0 shadow-sm h-100">
              <div className="card-header bg-white py-2">
                <h6 className="mb-0">
                  <i className="bi bi-snow2 me-2 text-primary"></i>
                  Cámara Trigotuc
                </h6>
              </div>
              <div className="card-body py-2">
                {(resumen.stockTrigotuc || []).length === 0 && (resumen.trozadosTrigotuc || []).length === 0 ? (
                  <p className="text-muted small mb-0">Sin stock</p>
                ) : (
                  <>
                    {(resumen.stockTrigotuc || []).length > 0 && (
                      <>
                        <div className="text-muted small mb-1">Faenado (entero)</div>
                        <div className="d-flex flex-wrap gap-2 mb-2">
                          {(resumen.stockTrigotuc || []).map((c) => (
                            <div key={claveEntero(c)} className="text-center border rounded px-2 py-1">
                              <span className={`badge d-block mb-1 ${BADGE_ESPECIE[especieDe(c)]}`}>
                                {etiquetaEspecie(especieDe(c))} · Cal. {c.calibre}
                              </span>
                              <div className="fw-bold small">{formatNum(c.cajones)} caj</div>
                              <div className="text-muted" style={{ fontSize: "0.72rem" }}>{formatNum(c.cajones * 20)} kg</div>
                            </div>
                          ))}
                        </div>
                      </>
                    )}
                    {((resumen.trozadosTrigotucDetalle || resumen.trozadosTrigotuc) || []).filter((t) => t.cajas > 0).length > 0 && (
                      <>
                        <div className="text-muted small mb-1">Trozados</div>
                        <div className="d-flex flex-wrap gap-2 mb-2">
                          {((resumen.trozadosTrigotucDetalle || resumen.trozadosTrigotuc) || []).filter((t) => t.cajas > 0).map((t) => (
                            <div key={claveTrozado(t)} className="text-center border rounded px-2 py-1">
                              <span className={`badge d-block mb-1 ${BADGE_ESPECIE[especieDe(t)]}`}>
                                {etiquetaEspecie(especieDe(t))} · {TIPOS_LABEL[t.tipo] || t.tipo}{t.clase ? ` · ${t.clase}` : ""}
                              </span>
                              <div className="fw-bold small">{formatNum(t.cajas)} caj</div>
                              <div className="text-muted" style={{ fontSize: "0.72rem" }}>{formatNum(t.kgTotal)} kg</div>
                            </div>
                          ))}
                        </div>
                      </>
                    )}
                  </>
                )}
                <div className="mt-1 text-muted small">
                  Total: <strong>{formatNum(totalTrigotucKg + totalTrigotucTrozadosKg)} kg</strong>
                </div>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* ── Trozados de enteros en cámara (2026-11-11) ── */}
      {puedeGestionar && (
        <TrozadosCamaraLista
          recargar={recargarTrozados}
          puedeAnular={puedeGestionar}
          onAnulado={() => { setRecargarTrozados((n) => n + 1); cargarDatos(); if (mostrarHistorial) cargarHistorial(); }}
        />
      )}

      {/* ── Envíos a render (2026-11-11) ── */}
      {puedeGestionar && (
        <EnviosRenderLista
          recargar={recargarTrozados}
          puedeAnular={puedeGestionar}
          onAnulado={() => { setRecargarTrozados((n) => n + 1); cargarDatos(); if (mostrarHistorial) cargarHistorial(); }}
        />
      )}

      {/* ── Historial de movimientos de stock (superadmin y admin) ── */}
      {mandaTodo && (
        <div className="card border-0 shadow-sm mt-4">
          <div className="card-header bg-white d-flex flex-wrap justify-content-between align-items-center gap-2">
            <h6 className="mb-0">
              <i className="bi bi-clock-history me-2 text-secondary"></i>
              Historial de movimientos de stock
            </h6>
            <div className="d-flex gap-2">
              {mostrarHistorial && (
                <select
                  className="form-select form-select-sm"
                  style={{ width: "auto" }}
                  value={filtroOrigen}
                  onChange={(e) => cambiarFiltroOrigen(e.target.value)}
                >
                  <option value="">Todos los orígenes</option>
                  <option value="usuario">Usuario (app)</option>
                </select>
              )}
              {mostrarHistorial && (
                <BotonExcel
                  onClick={exportarHistorialExcel}
                  disabled={historial.length === 0}
                  titulo="Descargar el historial de movimientos"
                />
              )}
              <button className="btn btn-outline-secondary btn-sm" onClick={toggleHistorial}>
                {mostrarHistorial ? "Ocultar" : "Ver historial"}
              </button>
            </div>
          </div>
          {mostrarHistorial && (
            <div className="card-body">
              {cargandoHistorial ? (
                <p className="text-muted small mb-0">Cargando…</p>
              ) : historial.length === 0 ? (
                <p className="text-muted small mb-0">Sin movimientos registrados.</p>
              ) : (
                <>
                <div className="alert alert-light border small py-2 mb-2">
                  <i className="bi bi-info-circle me-1"></i>
                  El saldo va como una cuenta corriente y es el que queda{" "}
                  <strong>después</strong> de cada movimiento, del más nuevo al más viejo. Arranca
                  del stock que hay hoy en cámara ({formatNum(resumen.cajonesDisponibles || 0)}{" "}
                  cajones y {formatNum(cajasEnCamara)} cajas) y se va hacia atrás, así que la
                  primera fila siempre coincide con la realidad aunque el listado esté limitado a
                  los últimos {formatNum(historial.length)} movimientos.
                </div>
                <div className="table-responsive">
                  <table className="table table-sm table-hover align-middle mb-0">
                    <thead>
                      <tr>
                        <th>Fecha</th>
                        <th>Origen</th>
                        <th>Operación</th>
                        <th>Cámara</th>
                        <th>Detalle</th>
                        <th className="text-end text-success">Entrada</th>
                        <th className="text-end text-danger">Salida</th>
                        <th className="text-end border-start">Saldo cajones</th>
                        <th className="text-end">Saldo cajas</th>
                      </tr>
                    </thead>
                    <tbody>
                      {movimientosPagina.map((m) => {
                        const opLabel = {
                          faena: "Faena (ingreso)", venta_pos: "Venta POS", despacho: "Despacho",
                          envio_camara: "Envío entre cámaras", ajuste_manual: "Ajuste manual",
                          trozado: m.referencia?.anulacion ? "Anulación de trozado" : "Trozado en cámara",
                          render: m.referencia?.anulacion ? "Anulación de render" : "Envío a render",
                          reserva_trozado: m.referencia?.liberacion ? "Liberación de reserva p/ trozar" : "Reserva para trozar",
                        }[m.operacion] || m.operacion;
                        const tipoBadge = {
                          ingreso: "success", salida: "danger", transferencia: "info", ajuste: "warning", transformacion: "primary",
                        }[m.tipo] || "secondary";
                        const detalleTxt = (m.detalle || []).filter(esLineaDeCamara).map((d) =>
                          d.clase === "entero"
                            ? `Cal.${d.calibre}: ${formatNum(d.cajones)} caj${d.sentido === "reserva" ? " (de la reserva)" : ""}`
                            : `${TIPOS_LABEL[d.tipo] || d.tipo}: ${formatNum(d.cajas)} cajas`
                        ).join(" · ");
                        const camaraTxt = m.camaraDestino
                          ? `${m.camara} → ${m.camaraDestino}`
                          : (m.camara || "—");
                        return (
                          <tr key={m._id}>
                            <td className="text-nowrap small">{new Date(m.fecha).toLocaleString("es-AR")}</td>
                            <td>
                              {/* "dropbox" es histórico: la integración con el POS
                                  se dio de baja en agosto 2026 y ya nada la escribe,
                                  pero quedan movimientos de junio con ese origen y
                                  etiquetarlos como "Usuario" sería mentir. */}
                              <span className={`badge ${m.origen === "dropbox" ? "bg-dark" : "bg-light text-dark border"}`}>
                                {m.origen === "dropbox" ? "POS (histórico)" : "Usuario"}
                              </span>
                            </td>
                            <td className="small">
                              <span className={`badge bg-${tipoBadge} me-1`}>{m.tipo}</span>
                              {opLabel}
                            </td>
                            <td className="small text-capitalize">{camaraTxt}</td>
                            <td className="small">{detalleTxt || "—"}</td>
                            <td className="text-end small text-success fw-semibold">
                              {m.delta.cajones > 0 || m.delta.cajas > 0
                                ? [
                                    m.delta.cajones > 0 && `${formatNum(m.delta.cajones)} caj`,
                                    m.delta.cajas > 0 && `${formatNum(m.delta.cajas)} cajas`,
                                  ]
                                    .filter(Boolean)
                                    .join(" · ")
                                : ""}
                            </td>
                            <td className="text-end small text-danger fw-semibold">
                              {m.delta.cajones < 0 || m.delta.cajas < 0
                                ? [
                                    m.delta.cajones < 0 && `${formatNum(-m.delta.cajones)} caj`,
                                    m.delta.cajas < 0 && `${formatNum(-m.delta.cajas)} cajas`,
                                  ]
                                    .filter(Boolean)
                                    .join(" · ")
                                : !m.delta.mueveSaldo
                                ? <span className="text-muted fw-normal" title="Los ajustes guardan una foto de lo afectado, no un movimiento con signo: no mueven el saldo.">no mueve saldo</span>
                                : ""}
                            </td>
                            <td className="text-end small fw-bold border-start">
                              {formatNum(m.saldoCajones)}
                            </td>
                            <td className="text-end small fw-bold">{formatNum(m.saldoCajas)}</td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
                <Pagination
                  currentPage={paginaMov}
                  totalItems={cuentaCorriente.length}
                  itemsPerPage={MOVIMIENTOS_POR_PAGINA}
                  onPageChange={setPaginaMov}
                />
                </>
              )}
            </div>
          )}
        </div>
      )}

      {localStorage.getItem("rolUsuario") !== "frigorifico" && (
        <p className="text-muted mt-2 small">
          <i className="bi bi-clock me-1"></i>
          Se actualiza automáticamente cada 30 segundos.
        </p>
      )}
      </div>

      {mostrarTrozar && (
        <TrozarCamaraModal
          onClose={() => setMostrarTrozar(false)}
          onGuardado={() => {
            setMostrarTrozar(false);
            setRecargarTrozados((n) => n + 1);
            cargarDatos();
            if (mostrarHistorial) cargarHistorial();
          }}
        />
      )}

      {modoReserva && (
        <ReservaTrozadoModal
          modo={modoReserva}
          onClose={() => setModoReserva(null)}
          onGuardado={() => {
            setModoReserva(null);
            cargarDatos();
            if (mostrarHistorial) cargarHistorial();
          }}
        />
      )}

      {mostrarRender && (
        <RenderCamaraModal
          onClose={() => setMostrarRender(false)}
          onGuardado={() => {
            setMostrarRender(false);
            setRecargarTrozados((n) => n + 1);
            cargarDatos();
            if (mostrarHistorial) cargarHistorial();
          }}
        />
      )}

      {loteEditar && (
        <EditarLoteModal
          lote={loteEditar}
          onClose={() => setLoteEditar(null)}
          onGuardado={() => { setLoteEditar(null); cargarDatos(); }}
        />
      )}
    </Layout>
  );
};

export default GranjaDashboardPage;
