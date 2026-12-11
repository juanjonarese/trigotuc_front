import React, { useState, useEffect, useMemo } from "react";
import { useNavigate } from "react-router-dom";
import Swal from "sweetalert2";
import Layout from "../../components/Layout";
import SelectorRubro from "../../components/forratuc/SelectorRubro";
import {
  obtenerProductosForratuc,
  obtenerConstantesProductosForratuc,
  obtenerCodigoPropuestoBolsa,
  obtenerSeriesCodigoForratuc,
  guardarProductoForratuc,
  obtenerRubrosForratuc,
} from "../../services/api";

/**
 * Productos de Forratuc (2026-11-02; por empresa desde el 2026-11-04).
 *
 * Forratuc vende los suyos (alimento balanceado y otros: los da de alta y los
 * administra enteros; uno nuevo lleva stock por depósito) y los de la AVÍCOLA
 * (pollo, trozado, huevo, pollitos), que administra la avícola en Avícola →
 * Productos: de esos, acá solo se cambia si Forratuc los vende. Inactivo = no
 * aparece para vender; no se borra.
 *
 * CÓDIGOS LIBRES (2026-12-07, pedido del usuario: "es muy engorroso"): se
 * escriben y se editan; el sistema SUGIERE (botones bajo el código) el
 * siguiente libre de cada serie — en la bolsa nueva, el de su categoría — y
 * avisa si el código ya lo tiene otro. Del 03/12 al 07/12 los ponía el sistema.
 */

const ORIGEN = {
  camara: "Cámara (Trigotuc / Cañete)",
  huevo: "Stock de huevo",
  pollito: "Pollitos del mostrador",
  deposito: "Depósito (Trigotuc / Forrajería)",
};

const vacio = () => ({ _id: null, propio: true, base: false, codigo: "", nombre: "", rubro: "otros", unidadVenta: "unidad", categoria: "", activo: true });

const ForratucProductosPage = () => {
  const navigate = useNavigate();
  const [productos, setProductos] = useState([]);
  const [constantes, setConstantes] = useState(null);
  const [rubrosPropios, setRubrosPropios] = useState([]);
  const [loading, setLoading] = useState(true);
  const [filtro, setFiltro] = useState("");
  const [verInactivos, setVerInactivos] = useState(false);
  // Filtro por depósito (2026-11-25, pedido del usuario: "todos, o los de
  // Producción solo, y así"): "todos" | "comun" (en todos los depósitos) |
  // "en:<depósito>" (está ahí) | "solo:<depósito>" (está solo ahí).
  const [filtroDeposito, setFiltroDeposito] = useState("todos");
  const [form, setForm] = useState(null);
  const [saving, setSaving] = useState(false);
  // Series de código de los "otros" (03/12): se piden al abrir el alta.
  const [series, setSeries] = useState([]);
  const nuevoProducto = async () => {
    setForm(vacio());
    setSeries(await obtenerSeriesCodigoForratuc().catch(() => []));
  };

  const cargar = async () => {
    try {
      const [ps, cs, rs] = await Promise.all([
        obtenerProductosForratuc(), obtenerConstantesProductosForratuc(), obtenerRubrosForratuc().catch(() => []),
      ]);
      setProductos(ps);
      setConstantes(cs);
      setRubrosPropios(rs);
    } catch (err) {
      Swal.fire("Error", err.message || "No se pudieron cargar los productos.", "error");
    } finally {
      setLoading(false);
    }
  };
  useEffect(() => { cargar(); }, []);

  // En qué depósitos está: los de depósito, según `depositos` (vacío = todos);
  // pollo, huevo y pollitos (de la avícola) se venden solo en la Forrajería.
  const depositosDe = (p) =>
    p.origen !== "deposito" ? ["forrajeria"]
      : p.depositos?.length ? p.depositos : (constantes?.depositos || []).map((d) => d.key);
  const pasaDeposito = (p) => {
    if (filtroDeposito === "todos") return true;
    if (filtroDeposito === "comun") return p.origen === "deposito" && !p.depositos?.length;
    if (filtroDeposito === "usoInterno") return !!p.usoInterno;
    if (filtroDeposito === "venta") return !p.usoInterno;
    const [modo, key] = filtroDeposito.split(":");
    const ds = depositosDe(p);
    return modo === "solo" ? ds.length === 1 && ds[0] === key : ds.includes(key);
  };

  const etiquetaRubro = (k) => constantes?.rubros?.find((r) => r.key === k)?.etiqueta || k;
  // Categoría del alimento (2026-11-12): bovinos, parrilleros, ponedoras, porcinos, equinos.
  const categorias = constantes?.categoriasAlimento || [];
  const etiquetaCategoria = (k) => categorias.find((c) => c.key === k)?.etiqueta || "Sin categoría";

  // Agrupados por rubro, en el orden del alta; el alimento, además, por categoría.
  const grupos = useMemo(() => {
    const q = filtro.trim().toLowerCase();
    const visibles = productos.filter(
      (p) => (verInactivos || p.activo) && (!q || `${p.codigo} ${p.nombre}`.toLowerCase().includes(q)) && pasaDeposito(p)
    );
    const ordenCat = (p) => {
      const i = categorias.findIndex((c) => c.key === p.categoria);
      return i < 0 ? categorias.length : i;
    };
    const porGrupo = new Map();
    for (const p of visibles) {
      // Con categoría (también los de "otros", 19/11) va con el alimento de esa categoría.
      const conCategoria = p.rubro === "alimento" || (p.categoria && p.origen === "deposito");
      // Un rubro creado por el usuario (25/11) es su propio grupo.
      const propio = !conCategoria && p.rubro === "otros" && p.rubroPropioNombre;
      // Uno de "otros" que se muestra con la avícola (25/11) va en ese grupo.
      const vista = !conCategoria && p.rubro === "otros" && !propio && p.rubroVista;
      const clave = conCategoria ? `alimento|${p.categoria || ""}` : propio ? `propio|${p.rubroPropio}` : vista || p.rubro;
      if (!porGrupo.has(clave)) {
        const titulo = conCategoria
          ? `${etiquetaRubro("alimento")} — ${etiquetaCategoria(p.categoria)}`
          : propio || etiquetaRubro(vista || p.rubro);
        porGrupo.set(clave, { clave, titulo, rubro: conCategoria ? "alimento" : vista || p.rubro, orden: ordenCat(p), items: [] });
      }
      porGrupo.get(clave).items.push(p);
    }
    // Los grupos de alimento, juntos y en el orden de las categorías.
    const lista = [...porGrupo.values()];
    const primeroAlimento = lista.findIndex((g) => g.rubro === "alimento");
    if (primeroAlimento < 0) return lista;
    const alimento = lista.filter((g) => g.rubro === "alimento").sort((a, b) => a.orden - b.orden);
    const resto = lista.filter((g) => g.rubro !== "alimento");
    resto.splice(primeroAlimento, 0, ...alimento);
    return resto;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [productos, filtro, verInactivos, constantes, filtroDeposito]);

  const set = (cambios) => setForm((f) => ({ ...f, ...cambios }));
  // Rubro (25/11): los del sistema + los que crea el usuario (SelectorRubro).
  const selectorRubro = form && (
    <SelectorRubro
      value={{ rubro: form.rubro, rubroPropio: form.rubroPropio, rubroVista: form.rubroVista }}
      onChange={(v) => set(v)}
      sistema={constantes?.rubrosNuevo || []}
      propios={rubrosPropios}
      vista={constantes?.rubrosVista || []}
      onRubrosCambiaron={async () => {
        setRubrosPropios(await obtenerRubrosForratuc().catch(() => rubrosPropios));
        setProductos(await obtenerProductosForratuc().catch(() => productos));
      }}
    />
  );
  // En qué depósitos está (25/11, pedido del usuario: hay productos solo de
  // Producción). Vacío = en todos; se muestran todos tildados.
  const depositosCatalogo = constantes?.depositos || [];
  const enDeposito = (k) => !form?.depositos?.length || form.depositos.includes(k);
  const alternarDeposito = (k) => {
    const actuales = depositosCatalogo.map((d) => d.key).filter(enDeposito);
    const nuevos = actuales.includes(k) ? actuales.filter((x) => x !== k) : [...actuales, k];
    set({ depositos: nuevos.length === depositosCatalogo.length ? [] : nuevos });
  };
  const etiquetaDepositoCorta = (k) => (depositosCatalogo.find((d) => d.key === k)?.etiqueta || k).replace(/^Depósito /, "");

  // Una bolsa de alimento (2026-11-06): se elige el alimento del catálogo único
  // (Planta → Alimentos) y los kg; el nombre sale solo ("Postura Fase 1 x 40 kg").
  const esBolsa = !!form?.propio && (!!form.alimento || (!form._id && form.rubro === "alimento"));
  const alimentos = constantes?.alimentos || [];
  const nombreAlimento = (k) => alimentos.find((a) => a.key === k)?.nombre || "";
  const nombreBolsa = form && esBolsa && form.alimento && Number(String(form.kgBolsa).replace(",", ".")) > 0
    ? `${nombreAlimento(form.alimento)} x ${Number(String(form.kgBolsa).replace(",", ".")).toLocaleString("es-AR")} kg`
    : "";

  // Bolsa nueva (30/11, pedido del usuario): primero la categoría, que da la
  // serie del código (se propone solo); los kg, de la lista.
  const bolsaNueva = esBolsa && !form?._id;
  const serieDe = (k) => categorias.find((c) => c.key === k)?.serie;
  const elegirCategoriaBolsa = async (categoria) => {
    set({ categoria });
    if (!bolsaNueva || !categoria) return;
    try {
      // Se propone el siguiente de la serie, sin pisar uno que ya se escribió.
      const { codigo } = await obtenerCodigoPropuestoBolsa(categoria);
      setForm((f) => (f && f.categoria === categoria
        ? { ...f, codigoSugerido: codigo, ...(!f.codigo?.trim() || f.codigo === f.codigoSugerido ? { codigo } : {}) }
        : f));
    } catch { /* sin propuesta: se escribe a mano */ }
  };

  // CÓDIGO LIBRE (07/12, pedido del usuario: "es muy engorroso"): se escribe y
  // se edita; el sistema solo sugiere el siguiente libre de cada serie.
  const otroNuevo = !!form && !form._id && form.propio && !esBolsa;
  const sugerencias = !form || form._id ? []
    : bolsaNueva
      ? (form.codigoSugerido ? [{ codigo: form.codigoSugerido, detalle: `siguiente de la serie ${serieDe(form.categoria)}xx` }] : [])
      : otroNuevo
        ? series.filter((s) => s.siguiente).map((s) => ({ codigo: s.siguiente, detalle: `serie ${s.serie}xx · último ${s.ultimo}` }))
        : [];
  const codigoEscrito = String(form?.codigo || "").trim();
  const codigoRepetido = codigoEscrito
    ? productos.find((p) => p._id !== form._id && String(p.codigo || "").trim() === codigoEscrito)
    : null;

  const guardar = async (e) => {
    e.preventDefault();
    if (!codigoEscrito) return Swal.fire("Falta el código", "Escribí el código del producto (o tocá una sugerencia).", "warning");
    if (codigoRepetido) return Swal.fire("Código repetido", `El código ${codigoEscrito} ya lo tiene "${codigoRepetido.nombre}".`, "warning");
    if (esBolsa) {
      if (!form.alimento) return Swal.fire("Falta el alimento", "Elegí el alimento de la bolsa.", "warning");
      if (!(Number(String(form.kgBolsa).replace(",", ".")) > 0)) return Swal.fire("Faltan los kg", "Poné de cuántos kg es la bolsa.", "warning");
    } else if (!form.nombre.trim()) return Swal.fire("Falta el nombre", "Poné el nombre del producto.", "warning");
    if (form.origen === "deposito" || (!form._id && form.propio)) {
      if (depositosCatalogo.length && !depositosCatalogo.some((d) => enDeposito(d.key)))
        return Swal.fire("Depósitos", "Tildá al menos un depósito donde está el producto.", "warning");
    }
    // Uso interno (11/12): va con los depósitos (solo los de depósito propios).
    const depositosPayload = form.propio && (form.origen === "deposito" || !form._id)
      ? { depositos: form.depositos || [], usoInterno: !!form.usoInterno } : {};
    setSaving(true);
    try {
      // De uno de la avícola, solo si Forratuc lo vende. De una bolsa de
      // alimento, el alimento y los kg (el nombre sale de ahí). El código, en
      // todos (libre de nuevo desde el 07/12).
      await guardarProductoForratuc(form._id, esBolsa
        ? {
            codigo: codigoEscrito,
            activo: form.activo, rubro: "alimento", alimento: form.alimento,
            kgBolsa: String(form.kgBolsa).replace(",", "."), categoria: form.categoria || "",
            ...depositosPayload,
          }
        : form.propio
        ? {
            codigo: codigoEscrito,
            nombre: form.nombre.trim(),
            activo: form.activo,
            ...(form.base ? {} : {
              rubro: form.rubro, unidadVenta: form.unidadVenta, categoria: form.categoria || "",
              rubroPropio: form.rubro === "otros" ? form.rubroPropio || null : null,
              rubroVista: form.rubro === "otros" && !form.rubroPropio ? form.rubroVista || null : null,
            }),
            ...depositosPayload,
          }
        : { codigo: codigoEscrito, activo: form.activoAca });
      Swal.fire({ icon: "success", title: "Producto guardado", timer: 1300, showConfirmButton: false });
      setForm(null);
      cargar();
    } catch (err) {
      Swal.fire("Error", err.message || "No se pudo guardar.", "error");
    } finally {
      setSaving(false);
    }
  };

  return (
    <Layout>
      <div className="container-fluid">
        <div className="d-flex flex-wrap gap-2 justify-content-between align-items-center mb-4">
          <h1 className="h3 mb-0">
            <button className="btn btn-outline-secondary btn-sm me-2 align-middle" onClick={() => navigate("/forratuc")}>
              <i className="bi bi-arrow-left"></i>
            </button>
            <i className="bi bi-upc me-2 text-secondary"></i>
            Productos
          </h1>
          <button className="btn btn-primary btn-sm" onClick={nuevoProducto}>
            <i className="bi bi-plus-lg me-1"></i>Nuevo producto
          </button>
        </div>

        <div className="card border-0 shadow-sm">
          <div className="card-body">
            <div className="d-flex flex-wrap align-items-center gap-3 mb-3">
              <input className="form-control form-control-sm" style={{ maxWidth: 320 }}
                placeholder="Buscar por código o nombre" value={filtro} onChange={(e) => setFiltro(e.target.value)} />
              <div className="form-check mb-0">
                <input id="verInactivos" type="checkbox" className="form-check-input" checked={verInactivos}
                  onChange={(e) => setVerInactivos(e.target.checked)} />
                <label htmlFor="verInactivos" className="form-check-label small">Ver inactivos</label>
              </div>
              <select className="form-select form-select-sm" style={{ maxWidth: 260 }} value={filtroDeposito}
                onChange={(e) => setFiltroDeposito(e.target.value)} title="Filtrar por depósito">
                <option value="todos">Todos los productos</option>
                <option value="venta">Los que se venden</option>
                <option value="usoInterno">Uso interno</option>
                <option value="comun">En todos los depósitos</option>
                <optgroup label="Están en…">
                  {(constantes?.depositos || []).map((d) => <option key={d.key} value={`en:${d.key}`}>{d.etiqueta}</option>)}
                </optgroup>
                <optgroup label="Solo en…">
                  {(constantes?.depositos || []).map((d) => (
                    <option key={d.key} value={`solo:${d.key}`}>Solo {d.etiqueta.replace(/^Depósito /, "")}</option>
                  ))}
                </optgroup>
              </select>
            </div>

            {loading ? (
              <div className="text-center p-4"><div className="spinner-border text-primary" role="status"></div></div>
            ) : grupos.length === 0 ? (
              <div className="text-muted text-center py-4">Ningún producto coincide.</div>
            ) : (
              grupos.map(({ clave, titulo, items }) => (
                <div key={clave} className="mb-3">
                  <div className="fw-semibold small text-uppercase text-primary mb-1">{titulo}</div>
                  {/* Anchos fijos: cada rubro es su tabla y así las columnas quedan alineadas entre todas. */}
                  <table className="table table-sm table-hover align-middle mb-0" style={{ tableLayout: "fixed" }}>
                    <tbody>
                      {items.map((p) => (
                        <tr key={p._id} className={p.activo ? "" : "text-muted"} role="button"
                          onClick={() => setForm({ ...p })} title={p.propio ? undefined : `De ${p.empresaNombre}: acá solo se cambia si se vende`}>
                          <td className="fw-semibold" style={{ width: "8rem" }}>{p.codigo}</td>
                          <td className="text-truncate">
                            {p.nombre}
                            {!p.activo && <span className="badge bg-secondary ms-2">Inactivo</span>}
                            {p.depositos?.length > 0 && (
                              <span className="badge bg-info-subtle text-info-emphasis border ms-2 fw-normal" title="Depósitos donde está">
                                Solo {p.depositos.map(etiquetaDepositoCorta).join(" y ")}
                              </span>
                            )}
                            {p.usoInterno && (
                              <span className="badge bg-warning-subtle text-warning-emphasis border ms-2 fw-normal" title="No se vende ni sale en el Stock">
                                Uso interno
                              </span>
                            )}
                          </td>
                          {/* Origen = la empresa dueña del producto (2026-11-04). */}
                          <td className="small text-muted d-none d-md-table-cell" style={{ width: "12rem" }}>{p.empresaNombre}</td>
                          <td className="small text-muted" style={{ width: "7rem" }}>por {p.unidadVenta === "cajon" ? "cajón" : p.unidadVenta}</td>
                          <td className="text-end" style={{ width: "3rem" }}>
                            <i className="bi bi-pencil text-primary"></i>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              ))
            )}
          </div>
        </div>

        {/* ══════════ MODAL: ALTA / EDICIÓN ══════════ */}
        {form && (
          <>
            <div className="modal d-block" tabIndex="-1" role="dialog">
              <div className="modal-dialog" role="document">
                <form className="modal-content" onSubmit={guardar}>
                  <div className="modal-header">
                    <h5 className="modal-title">{form._id ? "Editar producto" : "Nuevo producto"}</h5>
                    <button type="button" className="btn-close" onClick={() => setForm(null)} disabled={saving}></button>
                  </div>
                  <div className="modal-body">
                    <div className="row g-3">
                      <div className="col-4">
                        <label className="form-label fw-semibold small mb-1">Código</label>
                        {/* Libre desde el 07/12: se escribe; abajo, las sugerencias. */}
                        <input className={`form-control${codigoRepetido ? " is-invalid" : ""}`} value={form.codigo || ""} maxLength={20}
                          placeholder={bolsaNueva && !form.categoria ? "O elegí la categoría" : "Escribí el código"}
                          onChange={(e) => set({ codigo: e.target.value })} />
                        {codigoRepetido && <div className="invalid-feedback">Ya lo tiene "{codigoRepetido.nombre}"</div>}
                      </div>
                      <div className="col-8">
                        <label className="form-label fw-semibold small mb-1">Nombre</label>
                        <input className="form-control" value={esBolsa ? nombreBolsa : form.nombre} disabled={!form.propio || esBolsa}
                          placeholder={esBolsa ? "Sale del alimento y los kg" : undefined}
                          onChange={(e) => set({ nombre: e.target.value })} />
                      </div>
                      {sugerencias.length > 0 && (
                        <div className="col-12 mt-2">
                          <div className="small text-muted mb-1">
                            <i className="bi bi-lightbulb me-1"></i>Códigos libres que podés usar (tocá uno, o escribí el que quieras):
                          </div>
                          <div className="d-flex flex-wrap gap-1">
                            {sugerencias.map((s) => (
                              <button key={s.codigo} type="button" title={s.detalle}
                                className={`btn btn-sm ${codigoEscrito === s.codigo ? "btn-primary" : "btn-outline-primary"}`}
                                onClick={() => set({ codigo: s.codigo })}>
                                {s.codigo} <span className="opacity-75 small">· {s.detalle}</span>
                              </button>
                            ))}
                          </div>
                        </div>
                      )}
                      {esBolsa ? (
                        <>
                          {!form._id && (
                            <div className="col-12">
                              <label className="form-label fw-semibold small mb-1">Rubro</label>
                              {selectorRubro}
                            </div>
                          )}
                          <div className="col-8">
                            <label className="form-label fw-semibold small mb-1">Alimento</label>
                            <select className="form-select" value={form.alimento || ""} disabled={!!form._id}
                              onChange={(e) => set({ alimento: e.target.value })}>
                              <option value="">— Elegí —</option>
                              {alimentos.filter((a) => a.activo || a.key === form.alimento)
                                .map((a) => <option key={a.key} value={a.key}>{a.nombre}</option>)}
                            </select>
                          </div>
                          <div className="col-4">
                            <label className="form-label fw-semibold small mb-1">Bolsa de (kg)</label>
                            <select className="form-select" value={String(form.kgBolsa ?? "")}
                              onChange={(e) => set({ kgBolsa: e.target.value })}>
                              <option value="">—</option>
                              {(constantes?.kgBolsaHabituales || [25, 30, 35, 40]).map((k) => <option key={k} value={String(k)}>{k} kg</option>)}
                            </select>
                          </div>
                          <div className="col-12">
                            <label className="form-label fw-semibold small mb-1">Categoría{bolsaNueva && " (propone el código de su serie)"}</label>
                            <select className="form-select" value={form.categoria || ""}
                              onChange={(e) => elegirCategoriaBolsa(e.target.value)}>
                              <option value="">{bolsaNueva ? "— Elegí —" : "— Sin categoría —"}</option>
                              {categorias.map((c) => <option key={c.key} value={c.key}>{c.etiqueta}{bolsaNueva ? ` (${c.serie}xx)` : ""}</option>)}
                            </select>
                          </div>
                          <div className="col-12 small text-muted">
                            <i className="bi bi-info-circle me-1"></i>
                            Cada tamaño de bolsa es su artículo, con su precio y su stock. El nombre del alimento se
                            cambia en <strong>Planta → Alimentos</strong> y cambia en toda la app (planta, stock, ventas y envío a granjas).
                          </div>
                        </>
                      ) : !form.propio ? (
                        <div className="col-12 small text-muted">
                          <i className="bi bi-info-circle me-1"></i>
                          Producto de <strong>{form.empresaNombre}</strong>: el nombre y de dónde sale lo administra
                          ella (Avícola → Productos). Acá se cambia el código de Forratuc y si Forratuc lo vende.
                          {form.codigos?.avicola && form.codigos.avicola !== form.codigo && (
                            <> En la avícola es el código <strong>{form.codigos.avicola}</strong>.</>
                          )}
                        </div>
                      ) : form.base ? (
                        <div className="col-12 small text-muted">
                          {etiquetaRubro(form.rubro)} · se vende por {form.unidadVenta === "cajon" ? "cajón" : form.unidadVenta} · sale de {ORIGEN[form.origen] || form.origen}.
                          De los productos que ya existían se cambian nombre y si está activo.
                        </div>
                      ) : (
                        <>
                          <div className="col-6">
                            <label className="form-label fw-semibold small mb-1">Rubro</label>
                            {selectorRubro}
                          </div>
                          <div className="col-6">
                            <label className="form-label fw-semibold small mb-1">Se vende por</label>
                            <select className="form-select" value={form.unidadVenta} onChange={(e) => set({ unidadVenta: e.target.value })}>
                              {(constantes?.unidadesNuevo || []).map((u) => <option key={u.key} value={u.key}>{u.etiqueta}</option>)}
                            </select>
                          </div>
                          {/* Categoría también para los de "otros" (19/11, pedido del
                              usuario: muchos alimentos se dieron de alta en "otros"). */}
                          <div className="col-12">
                            <label className="form-label fw-semibold small mb-1">Categoría</label>
                            <select className="form-select" value={form.categoria || ""}
                              onChange={(e) => set({ categoria: e.target.value })}>
                              <option value="">— Sin categoría —</option>
                              {categorias.map((c) => <option key={c.key} value={c.key}>{c.etiqueta}</option>)}
                            </select>
                          </div>
                          <div className="col-12 small text-muted">
                            Lleva stock por depósito: entra con "Ingresar mercadería" en Stock y sale con el presupuesto.
                            Con categoría se agrupa con el alimento de esa categoría en Productos, Stock y la planilla de conteo.
                          </div>
                        </>
                      )}
                      {form.propio && (form.origen === "deposito" || !form._id) && depositosCatalogo.length > 0 && (
                        <div className="col-12">
                          <label className="form-label fw-semibold small mb-1">Depósitos donde está</label>
                          <div className="d-flex flex-wrap gap-3">
                            {depositosCatalogo.map((d) => (
                              <div key={d.key} className="form-check">
                                <input id={`dep-${d.key}`} type="checkbox" className="form-check-input"
                                  checked={enDeposito(d.key)} onChange={() => alternarDeposito(d.key)} />
                                <label htmlFor={`dep-${d.key}`} className="form-check-label">{d.etiqueta}</label>
                              </div>
                            ))}
                          </div>
                          <div className="small text-muted">
                            Fuera de esos depósitos no se ingresa, no se vende, no se pide a Producción ni sale en el conteo.
                          </div>
                          <div className="form-check mt-2">
                            <input id="usoInterno" type="checkbox" className="form-check-input"
                              checked={!!form.usoInterno} onChange={(e) => set({ usoInterno: e.target.checked })} />
                            <label htmlFor="usoInterno" className="form-check-label">Uso interno (no se vende)</label>
                          </div>
                          <div className="small text-muted">
                            No sale en el Stock ni en la planilla de conteo de Forratuc, no se vende ni se pide a Producción. Producción lo sigue viendo en su depósito.
                          </div>
                        </div>
                      )}
                      <div className="col-12">
                        {form.propio ? (
                          <div className="form-check">
                            <input id="activo" type="checkbox" className="form-check-input" checked={form.activo}
                              onChange={(e) => set({ activo: e.target.checked })} />
                            <label htmlFor="activo" className="form-check-label">Activo (aparece para vender)</label>
                          </div>
                        ) : (
                          <>
                            <div className="form-check">
                              <input id="activo" type="checkbox" className="form-check-input" checked={form.activoAca}
                                onChange={(e) => set({ activoAca: e.target.checked })} />
                              <label htmlFor="activo" className="form-check-label">Forratuc lo vende</label>
                            </div>
                            {!form.activoDuena && (
                              <div className="small text-warning-emphasis mt-1">
                                <i className="bi bi-exclamation-triangle me-1"></i>
                                {form.empresaNombre} lo tiene inactivo: no se vende aunque esté tildado.
                              </div>
                            )}
                          </>
                        )}
                      </div>
                    </div>
                  </div>
                  <div className="modal-footer">
                    <button type="button" className="btn btn-outline-secondary" onClick={() => setForm(null)} disabled={saving}>Cancelar</button>
                    <button type="submit" className="btn btn-success" disabled={saving}>
                      {saving ? <span className="spinner-border spinner-border-sm me-1"></span> : <i className="bi bi-check-lg me-1"></i>}
                      Guardar
                    </button>
                  </div>
                </form>
              </div>
            </div>
            <div className="modal-backdrop show"></div>
          </>
        )}
      </div>
    </Layout>
  );
};

export default ForratucProductosPage;
