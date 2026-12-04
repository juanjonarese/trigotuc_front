import React, { useState, useEffect } from "react";
import { useNavigate } from "react-router-dom";
import Layout from "../components/Layout";
import BotonExcel from "../components/BotonExcel";
import CalibreTable from "../components/CalibreTable";
import { BADGE_ESPECIE, especieDe, etiquetaEspecie, mismoEntero, claveEntero, claveTrozado, hayVariasEspecies, nombrarEspecie, textoCalibre } from "../utils/especies";
import {
  obtenerStockCamaraMostrador,
  obtenerStockHuevosMostrador,
  obtenerStockPollitosMostrador,
  registrarSalidaMostrador,
  obtenerSalidasMostrador,
  editarSalidaMostrador,
  eliminarSalidaMostrador,
} from "../services/api";
import Swal from "sweetalert2";
import { escapeHtml } from "../utils/escapeHtml";
import { exportarLibroExcel } from "../utils/exportarExcel";

const TIPOS_LABEL = { filet: "Filet", pata: "Pata muslo", alita: "Alita", menudo: "Menudo", carcaza: "Carcaza", trocitos: "Trocitos" };
const fmt = (n) => new Intl.NumberFormat("es-AR", { maximumFractionDigits: 2 }).format(n);
const hoyISO = () => new Date().toLocaleDateString("en-CA"); // YYYY-MM-DD en tz local

// Convierte el `detalle` guardado de un movimiento a formato editable.
const detalleAEditable = (detalle = []) => {
  const enteros = [];
  const trozados = [];
  const huevos = [];
  let pollitos = 0;
  for (const d of detalle) {
    if (d.clase === "pollito") {
      pollitos += Number(d.pollitos) || 0;
      continue;
    }
    if (d.clase === "huevo") {
      huevos.push({ tipo: d.tipo, maples: Number(d.maples) });
      continue;
    }
    if (d.clase === "entero") {
      enteros.push({ especie: especieDe(d), calibre: Number(d.calibre), cajones: Number(d.cajones) });
    } else if (d.clase === "trozado") {
      const cajas = Number(d.cajas);
      const kgCaja = d.kgCaja != null ? Number(d.kgCaja) : (cajas ? Number(d.kg) / cajas : 0);
      trozados.push({ especie: especieDe(d), tipo: d.tipo, clase: d.claseTrozado || "A", cajas, kgCaja });
    }
  }
  // `tienePollitos`: la línea de pollitos aparece en el modal solo si la salida
  // los llevaba (en 0 se quita, como el resto).
  return { enteros, trozados, huevos, pollitos: String(pollitos || ""), tienePollitos: pollitos > 0 };
};

// Resumen legible de una salida para la tabla.
const resumenLineas = (detalle = [], etiquetasHuevo = {}) => {
  const partes = [];
  for (const d of detalle) {
    if (d.clase === "entero")
      partes.push(`${etiquetaEspecie(especieDe(d))} Cal. ${d.calibre}: ${fmt(d.cajones)} caj`);
    else if (d.clase === "trozado")
      partes.push(
        `${etiquetaEspecie(especieDe(d))} ${TIPOS_LABEL[d.tipo] || d.tipo}` +
        `${d.claseTrozado ? ` ${d.claseTrozado}` : ""}: ${fmt(d.cajas)} cajas`
      );
    else if (d.clase === "huevo")
      partes.push(`${etiquetasHuevo[d.tipo] || d.tipo}: ${fmt(d.maples)} maples`);
    else if (d.clase === "pollito")
      partes.push(`Pollitos: ${fmt(d.pollitos)}`);
  }
  return partes;
};

// ── Stock para la venta (2026-10-05) ────────────────────────────────────────
// Todo lo que el mostrador puede vender, a la vista antes de cargar la salida:
// el pollo de la cámara Trigotuc (entero por calibre y trozado) y el huevo de
// venta (consumo, doble yema y el API que se mandó a venta). Antes el stock del
// entero solo se veía adentro del desplegable de calibres.
// Una columna del panel (pollo entero, trozado, huevo o pollitos) y sus renglones.
const Columna = ({ titulo, icono, total, unidad, vacio, children }) => (
  <div className="col-12 col-sm-6 col-lg-3">
    <div className="border rounded h-100 bg-white">
      <div className="d-flex justify-content-between align-items-baseline px-2 py-1 border-bottom bg-light">
        <span className="fw-semibold small">
          <i className={`bi ${icono} me-1`}></i>
          {titulo}
        </span>
        <span className="fw-bold">
          {fmt(total)} <span className="text-muted small fw-normal">{unidad}</span>
        </span>
      </div>
      <div className="px-2 py-1 small" style={{ maxHeight: 180, overflowY: "auto" }}>
        {total === 0 ? <span className="text-muted">{vacio}</span> : children}
      </div>
    </div>
  </div>
);

const Fila = ({ izq, der }) => (
  <div className="d-flex justify-content-between border-bottom py-1">
    <span>{izq}</span>
    <span className="fw-semibold text-nowrap">{der}</span>
  </div>
);

const StockVenta = ({ enteros, trozados, huevos, huevosPorMaple, huevosPorMapleTipo, pollitos }) => {
  const variasEspEnteros = hayVariasEspecies(enteros);
  const variasEspTroz = hayVariasEspecies(trozados);
  const totalCajones = enteros.reduce((a, e) => a + (e.cajones || 0), 0);
  const totalCajas = trozados.reduce((a, t) => a + (t.cajas || 0), 0);
  const totalMaples = huevos.reduce((a, h) => a + (h.maples || 0), 0);


  return (
    <div className="card border-0 shadow-sm mb-3">
      <div className="card-body py-2">
        <div className="fw-semibold mb-2">
          <i className="bi bi-box-seam me-1 text-success"></i>Stock para la venta
        </div>
        <div className="row g-2">
          <Columna titulo="Pollo entero" icono="bi-box" total={totalCajones} unidad="cajones" vacio="Sin stock en la cámara">
            {[...enteros]
              .filter((e) => e.cajones > 0)
              .sort((a, b) => String(especieDe(a)).localeCompare(String(especieDe(b))) || a.calibre - b.calibre)
              .map((e) => (
                <Fila key={claveEntero(e)} izq={textoCalibre(e, variasEspEnteros)} der={`${fmt(e.cajones)} caj.`} />
              ))}
          </Columna>
          <Columna titulo="Trozado" icono="bi-scissors" total={totalCajas} unidad="cajas" vacio="Sin trozado">
            {trozados.map((t) => (
              <Fila
                key={claveTrozado(t)}
                izq={`${variasEspTroz ? `${etiquetaEspecie(especieDe(t))} · ` : ""}${TIPOS_LABEL[t.tipo] || t.tipo} ${t.clase || "A"}`}
                der={`${fmt(t.cajas)} cajas`}
              />
            ))}
          </Columna>
          <Columna titulo="Huevo" icono="bi-egg" total={totalMaples} unidad="maples" vacio="Sin huevo de venta">
            {huevos.map((h) => (
              <Fila key={h.tipo} izq={h.etiqueta} der={`${fmt(h.maples)} maples`} />
            ))}
            <div className="text-muted pt-1" style={{ fontSize: ".72rem" }}>
              Maple de {huevosPorMaple} huevos (doble yema, de {huevosPorMapleTipo?.dobleYema ?? huevosPorMaple}).
            </div>
          </Columna>
          {/* Pollitos (2026-10-10): stock PROPIO del mostrador, lo que le envió
              Reproductoras. Se ve por envío, el más viejo primero (sale primero). */}
          <Columna titulo="Pollitos" icono="bi-feather" total={pollitos?.total || 0} unidad="pollitos" vacio="Sin pollitos: los envía Reproductoras">
            {(pollitos?.envios || []).map((e) => (
              <Fila
                key={e._id}
                izq={`${e.numero} · ${new Date(e.fecha).toLocaleDateString("es-AR", { day: "2-digit", month: "2-digit" })}`}
                der={`${fmt(e.disponibles)}`}
              />
            ))}
          </Columna>
        </div>
      </div>
    </div>
  );
};

const SalidaMostradorPage = () => {
  const navigate = useNavigate();
  const [tab, setTab] = useState("registrar");
  const [resumen, setResumen] = useState(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [lineas, setLineas] = useState([]);              // enteros: { calibre, cajones, pollos }
  const [trozadosLineas, setTrozadosLineas] = useState([]); // { tipo, clase, cajas, kgCaja }
  // Huevo (2026-09-21): el stock que ya llegó a Trigotuc por remito. Es OTRO
  // stock, no el de cámara: por eso viene de su propio endpoint. Se carga en
  // maples, que es como se vende en el mostrador.
  const [stockHuevos, setStockHuevos] = useState(null);
  const [maplesPorTipo, setMaplesPorTipo] = useState({}); // { [tipo]: "3" }
  // Pollitos (2026-10-10): el stock propio del mostrador, que le envía
  // Reproductoras. Por unidad.
  const [stockPollitos, setStockPollitos] = useState(null);
  const [pollitosVenta, setPollitosVenta] = useState("");

  // ── Solapa "Salidas del día" ──
  const [fecha, setFecha] = useState(hoyISO());
  const [salidas, setSalidas] = useState([]);
  const [loadingSalidas, setLoadingSalidas] = useState(false);
  const [editSalida, setEditSalida] = useState(null); // { _id, enteros, trozados, huevos }
  const [editSaving, setEditSaving] = useState(false);
  // Excel: las salidas del día elegido. Dos hojas porque son dos preguntas
  // distintas — "qué salidas hubo" y "cuánto salió de cada producto", que es la
  // que se usa para cuadrar el mostrador.
  const exportarExcel = () => {
    const lineas = salidas.flatMap((s) =>
      (s.detalle || []).map((d) => ({ s, d }))
    );

    exportarLibroExcel({
      nombreArchivo: "Frigorifico_salidas_mostrador",
      hojas: [
        {
          nombre: "Salidas",
          filas: salidas,
          columnas: [
            { header: "Fecha",   valor: (s) => new Date(s.fecha).toLocaleDateString("es-AR") },
            { header: "Hora",    valor: (s) => new Date(s.fecha).toLocaleTimeString("es-AR", { hour: "2-digit", minute: "2-digit" }) },
            { header: "Detalle", valor: (s) => resumenLineas(s.detalle, etiquetasHuevo).join(" · "), ancho: 45 },
            { header: "Registró", valor: (s) => s.registradoPor?.nombreUsuario },
          ],
        },
        {
          nombre: "Líneas",
          filas: lineas,
          columnas: [
            { header: "Fecha",   valor: (f) => new Date(f.s.fecha).toLocaleDateString("es-AR") },
            { header: "Hora",    valor: (f) => new Date(f.s.fecha).toLocaleTimeString("es-AR", { hour: "2-digit", minute: "2-digit" }) },
            { header: "Producto", valor: (f) => {
                if (f.d.clase === "huevo") return etiquetasHuevo[f.d.tipo] || f.d.tipo;
                if (f.d.clase === "pollito") return "Pollitos";
                const esp = etiquetaEspecie(especieDe(f.d));
                if (f.d.clase === "entero") return esp + " entero Cal." + f.d.calibre;
                return esp + " " + (TIPOS_LABEL[f.d.tipo] || f.d.tipo) + (f.d.claseTrozado ? " " + f.d.claseTrozado : "");
              } },
            { header: "Clase",   valor: (f) => f.d.clase },
            { header: "Calibre", valor: (f) => (f.d.clase === "entero" ? f.d.calibre : "") },
            { header: "Cajones", valor: (f) => (f.d.clase === "entero" ? f.d.cajones ?? 0 : "") },
            { header: "Cajas",   valor: (f) => (f.d.clase === "trozado" ? f.d.cajas ?? 0 : "") },
            { header: "Maples",  valor: (f) => (f.d.clase === "huevo" ? f.d.maples ?? 0 : "") },
            { header: "Huevos",  valor: (f) => (f.d.clase === "huevo" ? f.d.huevos ?? 0 : "") },
            { header: "Pollitos", valor: (f) => (f.d.clase === "pollito" ? f.d.pollitos ?? 0 : "") },
            { header: "Kg",      valor: (f) => (f.d.kg != null ? f.d.kg : "") },
            { header: "Registró", valor: (f) => f.s.registradoPor?.nombreUsuario },
          ],
        },
      ],
    });
  };


  const cargar = async () => {
    try {
      // Los tres stocks en paralelo: son independientes y la pantalla los muestra
      // juntos. Si el de huevos o el de pollitos falla no se cae la página — el
      // mostrador tiene que poder vender pollo igual.
      const [stock, huevos, pollitos] = await Promise.all([
        obtenerStockCamaraMostrador(),
        obtenerStockHuevosMostrador().catch(() => null),
        obtenerStockPollitosMostrador().catch(() => null),
      ]);
      setResumen(stock);
      setStockHuevos(huevos);
      setStockPollitos(pollitos);
    } catch {
      Swal.fire("Error", "No se pudo cargar el stock.", "error");
    } finally {
      setLoading(false);
    }
  };
  useEffect(() => { cargar(); }, []);

  const cargarSalidas = async () => {
    setLoadingSalidas(true);
    try {
      setSalidas(await obtenerSalidasMostrador(fecha));
    } catch {
      Swal.fire("Error", "No se pudieron cargar las salidas.", "error");
    } finally {
      setLoadingSalidas(false);
    }
  };
  useEffect(() => {
    if (tab === "salidas") cargarSalidas();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [tab, fecha]);

  const stockEnteros = resumen?.stockTrigotuc || [];
  const trozadosDisp = (resumen?.trozadosTrigotucDetalle || []).filter((t) => t.cajas > 0);
  // La columna de producto solo aparece si hay más de uno en la cámara.
  const variasEspeciesTroz = hayVariasEspecies(trozadosDisp);
  const huevosDisp = stockHuevos?.porTipo || [];
  const huevosPorMaple = stockHuevos?.huevosPorMaple ?? 30;
  // El maple depende del tipo (04/12: el doble yema lleva 15).
  const porMapleDe = (tipo) => stockHuevos?.huevosPorMapleTipo?.[tipo] ?? huevosPorMaple;
  // { apiSucio: "API sucio", ... } para poder nombrar los tipos en los resúmenes.
  const etiquetasHuevo = Object.fromEntries(huevosDisp.map((h) => [h.tipo, h.etiqueta]));

  const maples = (tipo) => Number(maplesPorTipo[tipo]) || 0;
  const setMaples = (tipo, val) => setMaplesPorTipo((prev) => ({ ...prev, [tipo]: val }));
  const huevosCargados = huevosDisp
    .filter((h) => maples(h.tipo) > 0)
    .map((h) => ({ tipo: h.tipo, maples: maples(h.tipo) }));
  const totalMaples = huevosCargados.reduce((s, h) => s + h.maples, 0);
  const totalHuevosCargados = huevosCargados.reduce((s, h) => s + h.maples * porMapleDe(h.tipo), 0);
  const pollitosDisp = stockPollitos?.total || 0;
  const pollitosCargados = Number(pollitosVenta) || 0;

  const handleSubmit = async (e) => {
    e.preventDefault();
    const calibresValidos = lineas.filter((l) => Number(l.cajones) > 0);
    const trozadosValidos = trozadosLineas.filter((t) => Number(t.cajas) > 0);

    if (calibresValidos.length === 0 && trozadosValidos.length === 0 && huevosCargados.length === 0 && pollitosCargados <= 0) {
      Swal.fire("Faltan datos", "Ingresá al menos un cajón, una caja, un maple o un pollito vendido.", "warning");
      return;
    }

    if (pollitosCargados > 0 && (!Number.isInteger(pollitosCargados) || pollitosCargados > pollitosDisp)) {
      Swal.fire(
        "Error",
        Number.isInteger(pollitosCargados)
          ? `Stock insuficiente de pollitos. Disponible: ${fmt(pollitosDisp)}.`
          : "Los pollitos se cargan por unidad, sin decimales.",
        "error"
      );
      return;
    }

    for (const h of huevosCargados) {
      const disp = huevosDisp.find((d) => d.tipo === h.tipo)?.maples || 0;
      if (h.maples > disp) {
        Swal.fire("Error", `Stock insuficiente de ${etiquetasHuevo[h.tipo]}. Disponible: ${disp} maples.`, "error");
        return;
      }
    }

    // Validar stock disponible
    for (const t of trozadosValidos) {
      const disp = trozadosDisp.find((d) => claveTrozado(d) === claveTrozado(t))?.cajas || 0;
      if (Number(t.cajas) > disp) {
        Swal.fire("Error", `Stock insuficiente de ${etiquetaEspecie(especieDe(t))} ${TIPOS_LABEL[t.tipo] || t.tipo} clase ${t.clase}. Disponible: ${disp} cajas.`, "error");
        return;
      }
    }
    for (const c of calibresValidos) {
      const disp = stockEnteros.find((s) => mismoEntero(s, c))?.cajones || 0;
      if (Number(c.cajones) > disp) {
        Swal.fire("Error", `Stock insuficiente de ${etiquetaEspecie(especieDe(c))} Cal. ${c.calibre}. Disponible: ${disp} cajones.`, "error");
        return;
      }
    }

    setSaving(true);
    try {
      await registrarSalidaMostrador({
        calibres: calibresValidos.map((c) => ({ especie: especieDe(c), calibre: Number(c.calibre), cajones: Number(c.cajones) })),
        trozados: trozadosValidos.map((t) => ({ especie: especieDe(t), tipo: t.tipo, clase: t.clase, cajas: Number(t.cajas), kgCaja: Number(t.kgCaja) })),
        huevos: huevosCargados,
        pollitos: pollitosCargados,
      });
      await Swal.fire({ icon: "success", title: "Salida registrada", text: "Se descontó el stock de Trigotuc.", timer: 1500, showConfirmButton: false });
      setLineas([]);
      setTrozadosLineas([]);
      setMaplesPorTipo({});
      setPollitosVenta("");
      cargar();
    } catch (err) {
      Swal.fire("Error", err.message || "No se pudo registrar la salida.", "error");
    } finally {
      setSaving(false);
    }
  };

  // ── Editar / borrar salidas ──
  const abrirEdicion = (salida) => setEditSalida({ _id: salida._id, ...detalleAEditable(salida.detalle) });

  const setEnteroCajones = (idx, val) =>
    setEditSalida((prev) => ({
      ...prev,
      enteros: prev.enteros.map((e, i) => (i === idx ? { ...e, cajones: val } : e)),
    }));
  const setTrozadoCajas = (idx, val) =>
    setEditSalida((prev) => ({
      ...prev,
      trozados: prev.trozados.map((t, i) => (i === idx ? { ...t, cajas: val } : t)),
    }));
  const setHuevoMaples = (idx, val) =>
    setEditSalida((prev) => ({
      ...prev,
      huevos: prev.huevos.map((h, i) => (i === idx ? { ...h, maples: val } : h)),
    }));

  const guardarEdicion = async () => {
    const calibres = editSalida.enteros
      .filter((e) => Number(e.cajones) > 0)
      .map((e) => ({ especie: especieDe(e), calibre: Number(e.calibre), cajones: Number(e.cajones) }));
    const trozados = editSalida.trozados
      .filter((t) => Number(t.cajas) > 0)
      .map((t) => ({ especie: especieDe(t), tipo: t.tipo, clase: t.clase, cajas: Number(t.cajas), kgCaja: Number(t.kgCaja) }));
    const huevos = (editSalida.huevos || [])
      .filter((h) => Number(h.maples) > 0)
      .map((h) => ({ tipo: h.tipo, maples: Number(h.maples) }));
    const pollitos = Number(editSalida.pollitos) || 0;

    if (calibres.length === 0 && trozados.length === 0 && huevos.length === 0 && pollitos <= 0) {
      Swal.fire("Sin cantidades", "Dejá al menos una línea con cantidad mayor a 0. Si querés eliminar toda la salida, usá Borrar.", "warning");
      return;
    }

    setEditSaving(true);
    try {
      await editarSalidaMostrador(editSalida._id, { calibres, trozados, huevos, pollitos });
      setEditSalida(null);
      await Swal.fire({ icon: "success", title: "Salida actualizada", text: "Se reajustó el stock de Trigotuc.", timer: 1400, showConfirmButton: false });
      cargar();
      cargarSalidas();
    } catch (err) {
      Swal.fire("Error", err.message || "No se pudo actualizar la salida.", "error");
    } finally {
      setEditSaving(false);
    }
  };

  const borrarSalida = async (salida) => {
    const detalleTxt = resumenLineas(salida.detalle, etiquetasHuevo).join(" · ") || "(sin detalle)";
    const r = await Swal.fire({
      icon: "warning",
      title: "¿Borrar salida?",
      html: `Se devolverá el stock (cámara, huevo y pollitos).<br><span class="text-muted small">${escapeHtml(detalleTxt)}</span>`,
      showCancelButton: true,
      confirmButtonText: "Sí, borrar",
      cancelButtonText: "Cancelar",
      confirmButtonColor: "#dc3545",
    });
    if (!r.isConfirmed) return;
    try {
      await eliminarSalidaMostrador(salida._id);
      await Swal.fire({ icon: "success", title: "Salida borrada", text: "Se devolvió el stock.", timer: 1400, showConfirmButton: false });
      cargar();
      cargarSalidas();
    } catch (err) {
      Swal.fire("Error", err.message || "No se pudo borrar la salida.", "error");
    }
  };

  return (
    <Layout>
      <div className="container-fluid">
        <div className="d-flex align-items-center gap-2 mb-4">
          <button className="btn btn-outline-secondary btn-sm" onClick={() => navigate("/frigorifico")}>
            <i className="bi bi-arrow-left"></i>
          </button>
          <h1 className="h3 mb-0">
            <i className="bi bi-shop me-2 text-secondary"></i>
            Salida de Mostrador — Trigotuc
          </h1>
        </div>

        {/* ── Solapas ── */}
        <ul className="nav nav-tabs mb-3">
          <li className="nav-item">
            <button className={`nav-link ${tab === "registrar" ? "active" : ""}`} onClick={() => setTab("registrar")}>
              <i className="bi bi-cart-dash me-1"></i> Registrar salida
            </button>
          </li>
          <li className="nav-item">
            <button className={`nav-link ${tab === "salidas" ? "active" : ""}`} onClick={() => setTab("salidas")}>
              <i className="bi bi-list-ul me-1"></i> Salidas del día
            </button>
          </li>
        </ul>

        {/* ══════════ TAB REGISTRAR ══════════ */}
        {tab === "registrar" && (
          <>
            <div className="alert alert-info py-2 small">
              <i className="bi bi-info-circle me-1"></i>
              Cargá lo que se vendió por mostrador. Descuenta el stock de la cámara <strong>Trigotuc</strong>,
              el huevo de venta y los pollitos que envió Reproductoras.
            </div>

            {loading ? (
              <div className="text-center p-4"><div className="spinner-border text-primary" role="status"></div></div>
            ) : (
              <>
              <StockVenta
                enteros={stockEnteros}
                trozados={trozadosDisp}
                huevos={huevosDisp}
                huevosPorMaple={huevosPorMaple}
                huevosPorMapleTipo={stockHuevos?.huevosPorMapleTipo}
                pollitos={stockPollitos}
              />
              <div className="card border-0 shadow-sm">
                <div className="card-body">
                  <form onSubmit={handleSubmit}>
                    {/* Enteros */}
                    {stockEnteros.length > 0 && (
                      <div className="mb-3">
                        <label className="form-label fw-semibold">Entero (por cajón)</label>
                        <CalibreTable lineas={lineas} onChange={setLineas} inputCajones showPollos={false} stockCalibres={stockEnteros} />
                      </div>
                    )}

                    {/* Trozados */}
                    {trozadosDisp.length > 0 ? (
                      <div className="mb-3">
                        <label className="form-label fw-semibold">Trozados (por caja)</label>
                        <table className="table table-sm table-bordered align-middle mb-0">
                          <thead className="table-light">
                            <tr>
                              {variasEspeciesTroz && <th>Producto</th>}
                              <th>Tipo</th>
                              <th>Clase</th>
                              <th className="text-end">Disponible</th>
                              <th style={{ width: "9rem" }}>Cajas vendidas</th>
                              <th className="text-muted small">kg/caja</th>
                            </tr>
                          </thead>
                          <tbody>
                            {trozadosDisp.map((t) => {
                              // La fila se identifica por (especie, tipo, clase): una pata
                              // de gallina no es una pata de pollo.
                              const linea =
                                trozadosLineas.find((l) => claveTrozado(l) === claveTrozado(t)) ||
                                { especie: especieDe(t), tipo: t.tipo, clase: t.clase, cajas: "", kgCaja: t.kgCaja };
                              return (
                                <tr key={claveTrozado(t)}>
                                  {variasEspeciesTroz && (
                                    <td>
                                      <span className={`badge ${BADGE_ESPECIE[especieDe(t)]}`}>
                                        {etiquetaEspecie(especieDe(t))}
                                      </span>
                                    </td>
                                  )}
                                  <td className="text-capitalize fw-semibold">{TIPOS_LABEL[t.tipo] || t.tipo}</td>
                                  <td><span className="badge bg-secondary">Clase {t.clase || "A"}</span></td>
                                  <td className="text-end text-muted">{fmt(t.cajas)} cajas</td>
                                  <td>
                                    <input
                                      type="number" min="0" max={t.cajas} step="1"
                                      className="form-control form-control-sm text-center"
                                      placeholder="0"
                                      value={linea.cajas}
                                      onChange={(e) => {
                                        const val = e.target.value;
                                        setTrozadosLineas((prev) => {
                                          const idx = prev.findIndex((l) => claveTrozado(l) === claveTrozado(t));
                                          const nueva = { especie: especieDe(t), tipo: t.tipo, clase: t.clase, cajas: val, kgCaja: t.kgCaja };
                                          return idx === -1 ? [...prev, nueva] : prev.map((l, i) => i === idx ? nueva : l);
                                        });
                                      }}
                                    />
                                  </td>
                                  <td className="text-muted small">{t.kgCaja} kg</td>
                                </tr>
                              );
                            })}
                          </tbody>
                        </table>
                      </div>
                    ) : stockEnteros.length === 0 && (
                      <p className="text-muted">No hay stock en la cámara Trigotuc.</p>
                    )}

                    {/* Huevos. OJO: no es stock de cámara — es el huevo que ya
                        llegó a Trigotuc por remito. Solo lo vendible: el API
                        incubable no aparece acá, y el backend lo rechaza igual. */}
                    {huevosDisp.length > 0 && (
                      <div className="mb-3">
                        <label className="form-label fw-semibold">
                          <i className="bi bi-egg me-1 text-warning"></i>
                          Huevos (por maple)
                        </label>
                        <table className="table table-sm table-bordered align-middle mb-0">
                          <thead className="table-light">
                            <tr>
                              <th>Tipo</th>
                              <th className="text-end">Disponible</th>
                              <th style={{ width: "9rem" }}>Maples vendidos</th>
                              <th className="text-muted small">Huevos</th>
                            </tr>
                          </thead>
                          <tbody>
                            {huevosDisp.map((h) => {
                              const cargado = maples(h.tipo);
                              const excede = cargado > h.maples;
                              return (
                                <tr key={h.tipo}>
                                  <td className="fw-semibold">{h.etiqueta}</td>
                                  <td className="text-end text-muted">
                                    {fmt(h.maples)} maples
                                    <span className="d-block small">({fmt(h.huevos)} huevos)</span>
                                  </td>
                                  <td>
                                    <input
                                      type="number" min="0" max={h.maples} step="1"
                                      className={`form-control form-control-sm text-center ${excede ? "is-invalid" : ""}`}
                                      placeholder="0"
                                      value={maplesPorTipo[h.tipo] ?? ""}
                                      onChange={(e) => setMaples(h.tipo, e.target.value)}
                                    />
                                  </td>
                                  <td className="text-muted small">
                                    {cargado > 0 ? `${fmt(cargado * porMapleDe(h.tipo))} huevos` : "—"}
                                  </td>
                                </tr>
                              );
                            })}
                          </tbody>
                        </table>
                        {totalMaples > 0 && (
                          <div className="form-text">
                            Total: <strong>{fmt(totalMaples)} maples</strong> ={" "}
                            {fmt(totalHuevosCargados)} huevos — sale del stock de huevo de
                            Trigotuc, lo más viejo primero.
                          </div>
                        )}
                      </div>
                    )}

                    {/* Pollitos (2026-10-10): stock propio del mostrador, por unidad.
                        Sale del envío más viejo primero. */}
                    {pollitosDisp > 0 && (
                      <div className="mb-3">
                        <label className="form-label fw-semibold">
                          <i className="bi bi-feather me-1 text-warning"></i>
                          Pollitos (por unidad)
                        </label>
                        <div className="d-flex align-items-center gap-2 flex-wrap">
                          <input
                            type="number" min="0" max={pollitosDisp} step="1"
                            className={`form-control form-control-sm text-center ${pollitosCargados > pollitosDisp ? "is-invalid" : ""}`}
                            style={{ maxWidth: "9rem" }}
                            placeholder="0"
                            value={pollitosVenta}
                            onChange={(e) => setPollitosVenta(e.target.value)}
                          />
                          <span className="text-muted small">de {fmt(pollitosDisp)} disponibles</span>
                        </div>
                      </div>
                    )}

                    <button
                      type="submit"
                      className="btn btn-primary"
                      disabled={
                        saving ||
                        (stockEnteros.length === 0 && trozadosDisp.length === 0 && huevosDisp.length === 0 && pollitosDisp === 0)
                      }
                    >
                      {saving && <span className="spinner-border spinner-border-sm me-1"></span>}
                      <i className="bi bi-cart-dash me-1"></i>
                      Registrar salida
                    </button>
                  </form>
                </div>
              </div>
              </>
            )}
          </>
        )}

        {/* ══════════ TAB SALIDAS DEL DÍA ══════════ */}
        {tab === "salidas" && (
          <div className="card border-0 shadow-sm">
            <div className="card-body">
              <div className="d-flex flex-wrap align-items-end gap-2 mb-3">
                <div>
                  <label className="form-label form-label-sm mb-1 fw-semibold">Fecha</label>
                  <input
                    type="date"
                    className="form-control form-control-sm"
                    value={fecha}
                    max={hoyISO()}
                    onChange={(e) => setFecha(e.target.value)}
                    style={{ maxWidth: "12rem" }}
                  />
                </div>
                <button className="btn btn-outline-secondary btn-sm" onClick={cargarSalidas} disabled={loadingSalidas}>
                  <i className="bi bi-arrow-clockwise me-1"></i> Actualizar
                </button>
                <BotonExcel
                  onClick={exportarExcel}
                  disabled={loadingSalidas || salidas.length === 0}
                  titulo="Descargar las salidas de esta fecha"
                />
              </div>

              {loadingSalidas ? (
                <div className="text-center p-4"><div className="spinner-border text-primary" role="status"></div></div>
              ) : salidas.length === 0 ? (
                <p className="text-muted mb-0"><i className="bi bi-inbox me-1"></i> No hay salidas registradas para esta fecha.</p>
              ) : (
                <div className="table-responsive">
                  <table className="table table-sm table-bordered align-middle mb-0">
                    <thead className="table-light">
                      <tr>
                        <th style={{ width: "5rem" }}>Hora</th>
                        <th>Detalle</th>
                        <th className="d-none d-md-table-cell">Registró</th>
                        <th style={{ width: "8rem" }} className="text-center">Acciones</th>
                      </tr>
                    </thead>
                    <tbody>
                      {salidas.map((s) => (
                        <tr key={s._id}>
                          <td className="text-muted small">
                            {new Date(s.fecha).toLocaleTimeString("es-AR", { hour: "2-digit", minute: "2-digit" })}
                          </td>
                          <td>
                            {resumenLineas(s.detalle, etiquetasHuevo).map((linea, i) => (
                              <span key={i} className="badge bg-light text-dark border me-1 mb-1">{linea}</span>
                            ))}
                          </td>
                          <td className="d-none d-md-table-cell text-muted small">{s.registradoPor?.nombreUsuario || "—"}</td>
                          <td className="text-center">
                            {/* La salida de un presupuesto de Forratuc (2026-10-21) se
                                anula desde el presupuesto, no desde acá. */}
                            {s.referencia?.presupuesto || s.referencia?.presupuestoId ? (
                              <span className="badge bg-secondary" title="Se anula desde Presupuestos de Forratuc">
                                <i className="bi bi-receipt me-1"></i>{s.referencia.presupuesto || "Presupuesto"}
                              </span>
                            ) : (
                              <>
                                <button className="btn btn-outline-primary btn-sm me-1" onClick={() => abrirEdicion(s)} title="Editar">
                                  <i className="bi bi-pencil"></i>
                                </button>
                                <button className="btn btn-outline-danger btn-sm" onClick={() => borrarSalida(s)} title="Borrar">
                                  <i className="bi bi-trash"></i>
                                </button>
                              </>
                            )}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          </div>
        )}
      </div>

      {/* ══════════ MODAL EDITAR SALIDA ══════════ */}
      {editSalida && (
        <div className="modal d-block" tabIndex="-1" style={{ background: "rgba(0,0,0,0.5)" }}>
          <div className="modal-dialog modal-dialog-centered">
            <div className="modal-content">
              <div className="modal-header">
                <h5 className="modal-title"><i className="bi bi-pencil me-2"></i>Editar salida</h5>
                <button type="button" className="btn-close" onClick={() => setEditSalida(null)} disabled={editSaving}></button>
              </div>
              <div className="modal-body">
                <p className="text-muted small">
                  Corregí las cantidades. Al guardar se reajusta el stock de la cámara Trigotuc.
                </p>

                {editSalida.enteros.length > 0 && (
                  <div className="mb-3">
                    <label className="form-label fw-semibold mb-1">
                      {nombrarEspecie(editSalida.enteros) ? "Entero (cajones)" : "Pollo entero (cajones)"}
                    </label>
                    <table className="table table-sm table-bordered align-middle mb-0">
                      <thead className="table-light"><tr><th>Calibre</th><th style={{ width: "9rem" }}>Cajones</th></tr></thead>
                      <tbody>
                        {editSalida.enteros.map((e, idx) => (
                          <tr key={claveEntero(e)}>
                            <td><span className="badge bg-primary">{textoCalibre(e, nombrarEspecie(editSalida.enteros))}</span></td>
                            <td>
                              <input type="number" min="0" step="1" className="form-control form-control-sm text-center"
                                value={e.cajones} onChange={(ev) => setEnteroCajones(idx, ev.target.value)} />
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}

                {editSalida.trozados.length > 0 && (
                  <div className="mb-2">
                    <label className="form-label fw-semibold mb-1">Trozados (cajas)</label>
                    <table className="table table-sm table-bordered align-middle mb-0">
                      <thead className="table-light"><tr>
                        {hayVariasEspecies(editSalida.trozados) && <th>Producto</th>}
                        <th>Tipo</th><th>Clase</th><th style={{ width: "9rem" }}>Cajas</th>
                      </tr></thead>
                      <tbody>
                        {editSalida.trozados.map((t, idx) => (
                          <tr key={claveTrozado(t)}>
                            {hayVariasEspecies(editSalida.trozados) && (
                              <td>
                                <span className={`badge ${BADGE_ESPECIE[especieDe(t)]}`}>
                                  {etiquetaEspecie(especieDe(t))}
                                </span>
                              </td>
                            )}
                            <td className="fw-semibold">{TIPOS_LABEL[t.tipo] || t.tipo}</td>
                            <td><span className="badge bg-secondary">Clase {t.clase}</span></td>
                            <td>
                              <input type="number" min="0" step="1" className="form-control form-control-sm text-center"
                                value={t.cajas} onChange={(ev) => setTrozadoCajas(idx, ev.target.value)} />
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}

                {editSalida.huevos?.length > 0 && (
                  <div className="mb-2">
                    <label className="form-label fw-semibold mb-1">
                      <i className="bi bi-egg me-1 text-warning"></i>Huevos (maples)
                    </label>
                    <table className="table table-sm table-bordered align-middle mb-0">
                      <thead className="table-light"><tr><th>Tipo</th><th style={{ width: "9rem" }}>Maples</th><th className="text-muted small">Huevos</th></tr></thead>
                      <tbody>
                        {editSalida.huevos.map((h, idx) => (
                          <tr key={h.tipo}>
                            <td className="fw-semibold">{etiquetasHuevo[h.tipo] || h.tipo}</td>
                            <td>
                              <input type="number" min="0" step="1" className="form-control form-control-sm text-center"
                                value={h.maples} onChange={(ev) => setHuevoMaples(idx, ev.target.value)} />
                            </td>
                            <td className="text-muted small">
                              {Number(h.maples) > 0 ? `${fmt(Number(h.maples) * porMapleDe(h.tipo))} huevos` : "—"}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}

                {editSalida.tienePollitos && (
                  <div className="mb-2">
                    <label className="form-label fw-semibold mb-1">
                      <i className="bi bi-feather me-1 text-warning"></i>Pollitos
                    </label>
                    <input
                      type="number" min="0" step="1"
                      className="form-control form-control-sm text-center"
                      style={{ maxWidth: "9rem" }}
                      value={editSalida.pollitos}
                      onChange={(ev) => setEditSalida((prev) => ({ ...prev, pollitos: ev.target.value }))}
                    />
                  </div>
                )}

                <p className="text-muted small mb-0 mt-2">
                  <i className="bi bi-info-circle me-1"></i>
                  Poné una línea en 0 para quitarla. Para eliminar toda la salida usá Borrar.
                  {editSalida.huevos?.length > 0 && " Los huevos vuelven a la partida de la que salieron."}
                </p>
              </div>
              <div className="modal-footer">
                <button className="btn btn-outline-secondary" onClick={() => setEditSalida(null)} disabled={editSaving}>Cancelar</button>
                <button className="btn btn-primary" onClick={guardarEdicion} disabled={editSaving}>
                  {editSaving && <span className="spinner-border spinner-border-sm me-1"></span>}
                  <i className="bi bi-check-lg me-1"></i> Guardar cambios
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </Layout>
  );
};

export default SalidaMostradorPage;
