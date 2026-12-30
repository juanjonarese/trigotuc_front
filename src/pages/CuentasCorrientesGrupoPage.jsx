import React, { useState, useEffect, useMemo } from "react";
import { useNavigate } from "react-router-dom";
import Swal from "sweetalert2";
import Layout from "../components/Layout";
import BotonExcel from "../components/BotonExcel";
import RegistrarPagoModal from "../components/forratuc/RegistrarPagoModal";
import CompensarModal from "../components/CompensarModal";
import NotaCuentaModal from "../components/NotaCuentaModal";
import { formatearFechaLocal } from "../utils/dateUtils";
import { escapeHtml } from "../utils/escapeHtml";
import { exportarTablaExcel } from "../utils/exportarExcel";
import { nombreEmpresa, colorEmpresa, clienteDeEmpresa } from "../utils/empresas";
import { conMediosTercero } from "../utils/pagoTercero";

// Advertencias de crédito (14/12): las de la empresa filtrada (o todas) + la de entre las dos.
const advertenciasDe = (lista, empresa) => (lista || []).filter((a) => !empresa || !a.empresa || a.empresa === empresa);
import { imprimirPresupuestoForratuc, imprimirReciboForratuc, imprimirNotaCredito, imprimirNotaCuenta } from "../utils/forratuc/imprimirForratuc";
import { imprimirResumenCuenta, movimientosDelPeriodo, debeVista, haberVista, conSigno, saldoTexto, siglaComprobante } from "../utils/forratuc/imprimirCuentaForratuc";
import { imprimirReciboAvicola, imprimirRemitoAvicola, imprimirNotaAvicola } from "../utils/imprimirCtaCteAvicola";
import {
  obtenerClientes,
  obtenerCuentasCorrientesGrupo,
  obtenerAdvertenciasCuentasGrupo,
  obtenerCuentaClienteGrupo,
  obtenerConstantesPresupuesto,
  obtenerConstantesCtaCteAvicola,
  obtenerCuentaClienteForratuc,
  registrarCobroForratuc,
  anularCobroForratuc,
  anularComprobanteForratuc,
  obtenerCuentaClienteAvicola,
  registrarCobroAvicola,
  anularCobroAvicola,
  anularComprobanteAvicola,
  ponerPreciosComprobanteAvicola,


} from "../services/api";

/**
 * Cuenta corriente UNIFICADA del grupo (2026-12-11, pedido del cliente).
 *
 * Un saldo por cliente que suma lo que debe en cada empresa, con un filtro por
 * empresa (Todas / Avícola / Forratuc) para ver solo la deuda y los movimientos
 * de una. Los números salen de la cuenta de cada empresa (el back no suma por su
 * cuenta).
 *
 * Desde el mismo 11/12 (pedido del usuario: "solo con la unificada podemos ver
 * todo") tiene TODAS las acciones de las pantallas de cada empresa, para
 * reemplazarlas cuando se pruebe: registrar pago, imprimir, anular, poner precios
 * a las órdenes de carga y el resumen de cuenta. Cada acción llama a la ruta de
 * SU empresa: el cobro sigue siendo de una empresa (decisión del usuario), así
 * que al registrar un pago se elige de cuál.
 * Desde el 12/12 es LA pantalla de cuentas corrientes: la abre el ítem "Cuentas
 * corrientes" de cada empresa (/avicola/… y /forratuc/cuentas-corrientes) y
 * reemplazó a las dos de antes. Cada uno ve las empresas cuya cuenta tiene
 * permiso (lo decide el back).
 */

const pesos = (n) => Number(n || 0).toLocaleString("es-AR", { style: "currency", currency: "ARS" });
const redondear = (n) => Math.round(n * 100) / 100;
// 21/12, pedido del usuario: saldo positivo (deuda) en verde, negativo (a favor) en rojo, como el signo.
const colorSaldo = (s) => (s > 0.005 ? "text-success" : s < -0.005 ? "text-danger" : "");
// Saldo CONTABLE (20/12, pedido del cliente): debe − haber, la deuda en positivo y el
// saldo a favor con signo negativo (21/12; del 20/12 al 21/12 decía "a favor").
// El nombre de arriba del papel del resumen.
const MARCA = { avicola: "TRIGOTUC AVÍCOLA", forratuc: "FORRATUC" };

// Rubros de la cuenta (16/12, pedido del cliente: distinguir pollitos, pollo eviscerado y
// Forratuc —alimento, huevos y lo demás—; el flete va con su mercadería). Los calcula el
// back (services/rubrosCuenta.services.js); acá, el color de cada uno.
const RUBROS = [
  { key: "pollitos", nombre: "Pollitos", color: "#fde68a" },
  { key: "pollo", nombre: "Pollo eviscerado", color: "#fecaca" },
  { key: "forratuc", nombre: "Forratuc", color: "#bbf7d0" },
];
const nombreRubro = (k) => RUBROS.find((r) => r.key === k)?.nombre || k;
const BadgeRubro = ({ rubro }) => (
  <span className="badge me-1 fw-normal" style={{ background: RUBROS.find((r) => r.key === rubro)?.color, color: "#212529" }}>
    {nombreRubro(rubro)}
  </span>
);

const BadgeEmpresa = ({ clave }) => (
  <span className="badge me-1" style={{ background: colorEmpresa(clave), color: "#212529" }}>
    {nombreEmpresa(clave)}
  </span>
);

const pedirMotivo = async (titulo, html) => {
  const { value, isConfirmed } = await Swal.fire({
    title: titulo, html, input: "text",
    inputPlaceholder: "Por qué se anula (ej. cheque rechazado)",
    inputValidator: (v) => (!v?.trim() ? "Escribí el motivo." : undefined),
    showCancelButton: true, confirmButtonText: "Sí, anular", confirmButtonColor: "#dc3545", cancelButtonText: "Cancelar",
  });
  return isConfirmed ? value.trim() : null;
};

// Lo de cada empresa que cambia: con qué rutas cobra, cómo se llama lo que cancela
// y qué clientes le compran.
const COBRO = {
  avicola: {
    obtenerCuenta: obtenerCuentaClienteAvicola, registrar: registrarCobroAvicola, imprimir: imprimirReciboAvicola,
    campoImputacion: "comprobante", etiquetaComprobante: "Remito",
    clientes: (c) => clienteDeEmpresa(c, "avicola") && !c.sinCuentaCorriente,
  },
  forratuc: {
    obtenerCuenta: obtenerCuentaClienteForratuc, registrar: registrarCobroForratuc, imprimir: imprimirReciboForratuc,
    campoImputacion: "presupuesto", etiquetaComprobante: "Comprobante",
    clientes: (c) => clienteDeEmpresa(c, "forratuc"),
  },
};

const CuentasClientes = ({ selector = null }) => {
  const navigate = useNavigate();
  const [empresas, setEmpresas] = useState([]);
  const [saldos, setSaldos] = useState([]);
  const [loading, setLoading] = useState(true);
  const [busqueda, setBusqueda] = useState("");
  // "" = todas las empresas; si no, la clave de una.
  const [empresa, setEmpresa] = useState("");
  const [clienteSel, setClienteSel] = useState(null);
  const [cuenta, setCuenta] = useState(null);
  const [loadingCuenta, setLoadingCuenta] = useState(false);
  const [solapa, setSolapa] = useState("movimientos");
  // Resumen de cuenta: período opcional de los movimientos.
  const [desde, setDesde] = useState("");
  const [hasta, setHasta] = useState("");
  // Para cobrar: medios de cada empresa y el padrón.
  const [medios, setMedios] = useState({ avicola: [], forratuc: [] });
  const [clientes, setClientes] = useState([]);
  // Modal de cobro: null = cerrado; si no, { empresa, cliente } ("" = a elegir).
  const [cobro, setCobro] = useState(null);

  // Advertencias de crédito (14/12): llegan aparte, después del listado, para que este cargue rápido.
  const [advertencias, setAdvertencias] = useState({});
  // Rubro (16/12): el filtro de la cuenta del cliente (el listado muestra solo el saldo).
  const [rubro, setRubro] = useState("");
  const cargarSaldos = () =>
    obtenerCuentasCorrientesGrupo()
      .then((r) => {
        setEmpresas(r.empresas); setSaldos(r.saldos);
        obtenerAdvertenciasCuentasGrupo().then(setAdvertencias).catch(() => {});
        return r.empresas;
      })
      .catch((e) => { Swal.fire("Error", e.message, "error"); return []; })
      .finally(() => setLoading(false));

  useEffect(() => {
    cargarSaldos().then((emps) => {
      const claves = emps.map((e) => e.clave);
      if (claves.includes("avicola")) {
        obtenerConstantesCtaCteAvicola().then((c) => setMedios((m) => ({ ...m, avicola: c.mediosCobro || [] }))).catch(() => {});
      }
      if (claves.includes("forratuc")) {
        obtenerConstantesPresupuesto()
          .then((c) => setMedios((m) => ({ ...m, forratuc: c?.mediosCobro || c?.mediosPago || [] }))).catch(() => {});
      }
    });
    obtenerClientes()
      .then((cls) => setClientes((Array.isArray(cls) ? cls : cls?.clientes || [])
        .sort((a, b) => String(a.razonSocial || "").localeCompare(String(b.razonSocial || "")))))
      .catch(() => {});
  }, []);

  const cargarCuenta = (id) => {
    setLoadingCuenta(true);
    return obtenerCuentaClienteGrupo(id)
      .then(setCuenta)
      .catch((e) => { Swal.fire("Error", e.message, "error"); setClienteSel(null); })
      .finally(() => setLoadingCuenta(false));
  };
  const abrirCliente = (id) => {
    setClienteSel(id);
    setCuenta(null);
    setSolapa("movimientos");
    cargarCuenta(id);
  };
  const cerrarCliente = () => { setClienteSel(null); setCuenta(null); setRubro(""); };
  const refrescar = () => {
    cargarSaldos();
    if (clienteSel) cargarCuenta(clienteSel);
  };

  // ── Compensación entre las cuentas del cliente (2026-12-20, solo superadmin) ──
  // El saldo a favor en una empresa cancela lo que debe en la otra (CMP-). Sin plata
  // ni caja; se anula desde cualquiera de sus dos movimientos.
  const esSuperadmin = localStorage.getItem("rolUsuario") === "superadmin";
  const puedeCompensar = esSuperadmin && !!cuenta && Object.keys(cuenta.porEmpresa || {}).length > 1
    && Object.entries(cuenta.porEmpresa).some(([e, v]) => v.saldoAFavor > 0.005
      && Object.entries(cuenta.porEmpresa).some(([o, w]) => o !== e && w.saldo > 0.005));
  const [compensando, setCompensando] = useState(false);
  // Nota de crédito / débito a mano (2026-12-30): con autorización del superadmin.
  const [cargandoNota, setCargandoNota] = useState(false);
  const esNota = (m) => ["nota_credito", "nota_debito"].includes(m.documento.origen);
  const imprimirNota = (empresaNota, nota) =>
    (empresaNota === "avicola" ? imprimirNotaAvicola : imprimirNotaCuenta)(nota, { cliente: cuenta.cliente });

  // ── Listado ──────────────────────────────────────────────────────────────
  // Con una empresa elegida, el saldo es el de esa empresa y salen solo los
  // clientes que tienen movimientos en ella.
  const filas = useMemo(() => {
    const q = busqueda.trim().toLowerCase();
    return saldos
      .filter((s) => !empresa || s.porEmpresa[empresa])
      .filter((s) => !q || `${s.razonSocial} ${s.codigo || ""} ${s.cuit || ""} ${s.telefono || ""}`.toLowerCase().includes(q))
      .map((s) => ({ ...s, saldoVista: empresa ? s.porEmpresa[empresa].saldo : s.saldo }))
      // Alfabético A-Z por razón social (12/12, pedido del usuario).
      .sort((a, b) => String(a.razonSocial || "").localeCompare(String(b.razonSocial || ""), "es", { sensitivity: "base" }));
  }, [saldos, empresa, busqueda]);
  const saldoDe = (s) => (empresa ? s.porEmpresa[empresa]?.saldo ?? 0 : s.saldo);
  const totalACobrar = saldos.reduce((a, s) => a + Math.max(0, saldoDe(s)), 0);
  const totalPorEmpresa = (clave) => saldos.reduce((a, s) => a + Math.max(0, s.porEmpresa[clave]?.saldo ?? 0), 0);

  const exportarSaldos = () => exportarTablaExcel({
    filas,
    nombreHoja: "Saldos",
    nombreArchivo: `Cuentas_corrientes_${empresa ? nombreEmpresa(empresa) : "grupo"}`,
    columnas: [
      { header: "Cliente", valor: (s) => s.razonSocial },
      { header: "Código", valor: (s) => s.codigo },
      { header: "CUIT", valor: (s) => s.cuit },
      ...(empresa ? [] : empresas.map((e) => ({ header: e.nombre, valor: (s) => (s.porEmpresa[e.clave]?.saldo ?? 0) || 0 }))),
      { header: empresa ? `Saldo ${nombreEmpresa(empresa)}` : "Saldo total", valor: (s) => (s.saldoVista) || 0 },
    ],
  });

  // ── Cuenta de un cliente ─────────────────────────────────────────────────
  // El saldo corrido se arma sobre lo filtrado: con una empresa, es la cuenta de
  // esa empresa sola.
  const movimientos = useMemo(() => {
    if (!cuenta) return [];
    let saldo = 0;
    // Con un rubro elegido, sus comprobantes y los cobros que les imputan, cada uno con
    // SU PARTE de ese rubro (18/12, `porRubro` del back): así el debe, el haber y el saldo
    // corrido son del rubro. Lo "a cuenta" va al rubro de lo que cancela (20/12, `repartirCobros`).
    // `debeTotal`/`haberTotal`: el importe entero del comprobante (para anular).
    return cuenta.movimientos
      .filter((m) => !empresa || m.empresa === empresa)
      .filter((m) => !rubro || (m.rubros || []).includes(rubro))
      .map((m) => {
        const parte = rubro && m.porRubro ? m.porRubro[rubro] || 0 : null;
        const debe = parte == null ? m.debe : m.debe ? parte : 0;
        const haber = parte == null ? m.haber : m.haber ? parte : 0;
        saldo = redondear(saldo + debe - haber);
        return { ...m, debe, haber, debeTotal: m.debe, haberTotal: m.haber, saldo };
      });
  }, [cuenta, empresa, rubro]);
  const pendientes = useMemo(
    () => (cuenta ? cuenta.pendientes
      .filter((p) => !empresa || p.empresa === empresa)
      .filter((p) => !rubro || (p.reparto?.[rubro] || 0) > 0)
      // Con un rubro, lo pendiente es SU parte (un presupuesto con alimento y pollo se parte).
      .map((p) => (rubro && p.reparto?.[rubro] < 1 ? { ...p, pendiente: redondear(p.pendiente * p.reparto[rubro]), parcial: true } : p))
      : []),
    [cuenta, empresa, rubro]
  );
  // Lo que debe de cada rubro (en la empresa elegida o en todas) y lo a favor sin aplicar.
  const deudaRubroCuenta = (key) => Object.entries(cuenta?.porRubroEmpresa || {})
    .filter(([e]) => !empresa || e === empresa).reduce((a, [, v]) => a + (v[key] || 0), 0);
  const aFavorSinAplicar = Object.entries(cuenta?.porEmpresa || {})
    .filter(([e]) => !empresa || e === empresa).reduce((a, [, v]) => a + (v.saldoAFavor || 0), 0);
  const anulados = useMemo(
    () => (cuenta ? cuenta.anulados.filter((m) => !empresa || m.empresa === empresa) : []),
    [cuenta, empresa]
  );
  const estadoComprobante = useMemo(
    () => new Map((cuenta?.comprobantes || []).map((c) => [`${c.empresa}:${c._id}`, c])),
    [cuenta]
  );
  const saldoCuenta = cuenta ? (empresa ? cuenta.porEmpresa[empresa]?.saldo ?? 0 : cuenta.saldo) : 0;
  const forratucCta = cuenta?.porEmpresa?.forratuc;

  // Empresas a mostrar en el filtro: las que ve el usuario (en la cuenta de un
  // cliente, solo las que tienen movimientos con él).
  const empresasFiltro = clienteSel && cuenta
    ? empresas.filter((e) => cuenta.movimientos.some((m) => m.empresa === e.clave) || cuenta.anulados.some((m) => m.empresa === e.clave))
    : empresas;
  // Con qué empresa se puede cobrar desde acá: la del filtro, o cualquiera de las que ve.
  const empresasCobro = empresa ? empresas.filter((e) => e.clave === empresa) : empresas;

  // ── Acciones (cada una, con la ruta de su empresa) ───────────────────────
  const anular = async (m) => {
    const esCobro = m.tipo === "cobro";
    const esDevolucion = m.documento.origen === "devolucion"; // 30/12: con su mercadería
    const nombre = esNota(m) ? (esCobro ? "la nota de crédito" : "la nota de débito") : esDevolucion ? "la nota de crédito" : esCobro ? "el recibo" : "el remito";
    const motivo = await pedirMotivo(
      `¿Anular ${nombre} ${escapeHtml(m.numero)} de ${escapeHtml(nombreEmpresa(m.empresa))}?`,
      esCobro ? `La deuda del cliente vuelve a subir ${pesos(m.haberTotal ?? m.haber)}.${esDevolucion ? " La mercadería devuelta sale otra vez del depósito." : ""}` : `Sale de la cuenta: la deuda baja ${pesos(m.debeTotal ?? m.debe)}.`
    );
    if (!motivo) return;
    const fn = m.empresa === "avicola"
      ? (esCobro ? anularCobroAvicola : anularComprobanteAvicola)
      : (esCobro ? anularCobroForratuc : anularComprobanteForratuc);
    try {
      await fn(m._id, motivo);
      refrescar();
    } catch (err) {
      Swal.fire("Error", err.message || "No se pudo anular.", "error");
    }
  };

  // Precios a mano de una orden de carga de la avícola (los que entraron sin precio, o para corregir).
  const ponerPrecios = async (m) => {
    const lineas = (m.documento.lineas || []).filter((l) => l.clave);
    const vistas = new Set();
    const unicas = lineas.filter((l) => (vistas.has(l.clave) ? false : vistas.add(l.clave)));
    const { isConfirmed, value } = await Swal.fire({
      title: `Precios de la ${escapeHtml(m.numero)}`,
      html: `<div class="text-start small mb-2">Precio por cajón (entero) o caja (trozado). Vacío = no se toca.</div>` +
        unicas.map((l, i) => `<div class="d-flex align-items-center gap-2 mb-2 text-start">
          <label class="flex-grow-1 small" for="pp-${i}">${escapeHtml(l.descripcion)}${l.precioUnitario == null ? ` <span class="badge bg-warning text-dark">sin precio</span>` : ""}</label>
          <input id="pp-${i}" type="number" min="0" step="0.01" class="form-control form-control-sm" style="width:140px" value="${l.precioUnitario ?? ""}"></div>`).join(""),
      showCancelButton: true, confirmButtonText: "Guardar precios", cancelButtonText: "Cancelar",
      preConfirm: () => {
        const precios = unicas.map((l, i) => ({ clave: l.clave, precioUnitario: document.getElementById(`pp-${i}`).value }))
          .filter((p) => p.precioUnitario !== "");
        if (!precios.length) { Swal.showValidationMessage("Poné al menos un precio."); return false; }
        return precios;
      },
    });
    if (!isConfirmed) return;
    try {
      await ponerPreciosComprobanteAvicola(m._id, value);
      refrescar();
    } catch (err) {
      Swal.fire("Error", err.message || "No se pudieron guardar los precios.", "error");
    }
  };

  const imprimirMovimiento = (m) => {
    if (esNota(m)) return imprimirNota(m.empresa, m.documento);
    if (m.empresa === "avicola") {
      if (m.tipo === "cobro") imprimirReciboAvicola(m.documento, { medios: conMediosTercero(medios.avicola), cliente: cuenta.cliente });
      else imprimirRemitoAvicola(m.documento, { cliente: cuenta.cliente });
    } else if (m.documento.origen === "devolucion") {
      imprimirNotaCredito(m.documento, { cliente: cuenta.cliente });
    } else if (m.tipo === "presupuesto") {
      imprimirPresupuestoForratuc(m.documento, { medios: medios.forratuc });
    } else {
      imprimirReciboForratuc(m.documento, { medios: conMediosTercero(medios.forratuc), cliente: cuenta.cliente });
    }
  };

  // Qué botones lleva cada renglón (los mismos que en la pantalla de su empresa).
  const puedeImprimir = (m) => esNota(m) || (m.empresa === "avicola"
    ? !(m.tipo === "cobro" && m.documento.origen === "saldo_inicial")
    : m.tipo !== "comprobante" && m.documento.origen !== "saldo_inicial");
  // Las órdenes de carga del frigorífico (08/12) y las de pollitos (14/12) llevan precios de la lista.
  const llevaPrecios = (m) => m.empresa === "avicola" && ["orden_carga", "orden_pollitos"].includes(m.documento.origen);
  // Un presupuesto de Forratuc se anula desde Presupuestos; una orden de carga, revirtiendo la carga.
  // Las notas a mano (30/12) las anula solo el superadmin.
  const puedeAnular = (m) => (!esNota(m) || esSuperadmin) && !llevaPrecios(m) && !(m.empresa === "forratuc" && m.tipo === "presupuesto");

  const nombreMedio = (m, p) => conMediosTercero(medios[m.empresa]).find((x) => x.key === p.medio)?.etiqueta || p.medio;

  // Nota de crédito (30/12): lo que devolvió, con su precio, y de qué presupuesto.
  const detalleDevolucion = (d) => `Devolución del ${d.devolucion?.numero || ""}: ` +
    (d.devolucion?.lineas || []).map((l) => `${l.cantidad} ${l.descripcion} ${pesos(l.precioUnitario)}`).join(" · ");

  const detalleNota = (d) => `Ajuste del ${d.nota?.numero || ""}: ${d.observaciones || ""}`;

  // Detalle del renglón, como en la pantalla de su empresa (texto para el papel y el Excel).
  const detalleTexto = (m) => {
    const d = m.documento;
    if (esNota(m)) return detalleNota(d);
    if (m.tipo === "cobro") {
      if (d.origen === "saldo_inicial") return d.observaciones || "";
      if (d.origen === "devolucion") return detalleDevolucion(d);
      const ms = (d.pagos || []).map((p) => nombreMedio(m, p)).join(" + ");
      const imp = (d.imputaciones || []).map((i) => i.numero).join(", ");
      return imp ? `${ms} — cancela ${imp}` : ms;
    }
    // 16/12, pedido del cliente: con la cantidad (bolsas, maples…) y el precio, como el pollo de la Avícola.
    if (m.tipo === "presupuesto") {
      return (d.lineas || []).map((l) => (l.cantidad != null
        ? `${Number(l.cantidad).toLocaleString("es-AR", { maximumFractionDigits: 2 })} ${l.unidad || ""} ${l.descripcion}${l.precioUnitario != null ? ` × ${pesos(l.precioUnitario)}` : ""}`
        : l.descripcion)).join(" · ");
    }
    if (m.empresa === "avicola") {
      return (d.lineas || []).map((l) => (l.clave
        ? `${l.cantidad} ${l.unidad || ""} ${l.descripcion}${l.precioUnitario == null ? " (sin precio)" : ` × ${pesos(l.precioUnitario)}`}`
        : l.descripcion || `${l.producto} × ${l.cantidad}`)).join(" · ") || d.observaciones || "";
    }
    return d.observaciones || "";
  };

  // Detalle RESUMIDO para el papel y el Excel (14/12, pedido del usuario: "más resumido,
  // no tanta descripción como pollo entero o los alimentos"): por rubro, con la
  // cantidad sumada por unidad. "Alimento 25 bolsas · Pollo 10 cajones · Flete".
  const RUBRO_CLASE = { entero: "Pollo", trozado: "Trozado", huevo: "Huevo", pollito: "Pollitos", alimento: "Alimento", granel: "Granel", flete: "Flete", otros: "Otros" };
  const rubroDeLinea = (m, l) => {
    if (m.empresa === "avicola") {
      const k = String(l.clave || "").split(":")[0];
      return RUBRO_CLASE[k] || (k ? "Otros" : null);
    }
    return RUBRO_CLASE[l.clase] || "Otros";
  };
  // 21/12, pedido del usuario ("si no, no pueden controlar las cuentas"): el CONTENIDO del
  // comprobante, renglón por renglón: cantidad (sin la unidad), descripción y el PRECIO a la
  // par ("1 FILETE CLASE A $ 15.000,00"); el cobro, con los medios y lo que cancela.
  const detalleResumido = (m) => {
    const d = m.documento;
    if (esNota(m)) return detalleNota(d);
    if (m.tipo === "cobro") {
      if (d.origen === "saldo_inicial") return d.observaciones || "";
      if (d.origen === "devolucion") return detalleDevolucion(d);
      const ms = (d.pagos || []).map((p) => nombreMedio(m, p)).join(" + ");
      const imp = (d.imputaciones || []).map((i) => i.numero).join(", ");
      return imp ? `${ms} — cancela ${imp}` : ms;
    }
    const grupos = new Map();
    for (const l of d.lineas || []) {
      if (!rubroDeLinea(m, l)) continue;
      const descripcion = l.descripcion || l.producto || "";
      const precio = l.precioUnitario ?? null;
      // Mismo producto y mismo precio: un solo renglón con la cantidad sumada.
      const k = `${descripcion}|${precio}`;
      const g = grupos.get(k) || { descripcion, precio, cantidad: 0, conCantidad: false };
      if (l.cantidad != null) { g.cantidad += Number(l.cantidad) || 0; g.conCantidad = true; }
      grupos.set(k, g);
    }
    if (!grupos.size) return d.observaciones || "";
    return [...grupos.values()]
      .map((g) => [
        g.conCantidad ? g.cantidad.toLocaleString("es-AR", { maximumFractionDigits: 2 }) : "",
        g.descripcion,
        g.precio != null ? pesos(g.precio) : m.empresa === "avicola" ? "(sin precio)" : "",
      ].filter(Boolean).join(" "))
      .join(" · ");
  };

  const detalleMovimiento = (m) => {
    const d = m.documento;
    const e = estadoComprobante.get(`${m.empresa}:${m._id}`);
    const marcaPago = m.tipo !== "cobro" && e && (e.pendiente <= 0
      ? <span className="badge bg-success-subtle text-success-emphasis border ms-2">pagado</span>
      : e.pagado > 0
      ? <span className="badge bg-warning text-dark ms-2">debe {pesos(e.pendiente)}</span>
      : null);
    if (d.origen === "devolucion") return detalleDevolucion(d);
    if (d.origen === "nota_credito") return detalleNota(d);
    if (m.tipo === "cobro" && d.origen !== "saldo_inicial") {
      const imp = d.imputaciones || [];
      return (
        <>
          {(d.pagos || []).map((p) => nombreMedio(m, p)).join(" + ")}
          {imp.length > 0 && <div className="text-muted">Cancela {imp.map((i) => `${i.numero} (${pesos(i.importe)})`).join(", ")}</div>}
        </>
      );
    }
    return (
      <>
        <span className={m.tipo === "presupuesto" || m.empresa === "avicola" ? "" : "text-muted"}>{detalleTexto(m)}</span>
        {m.empresa === "avicola" && d.sinPrecio && <span className="badge bg-warning text-dark ms-2">falta precio</span>}
        {m.empresa === "avicola" && d.listaPrecioNombre && <div className="text-muted">Lista: {d.listaPrecioNombre}</div>}
        {m.empresa === "avicola" && d.totalOriginal && d.totalOriginal !== d.total && (
          <div className="text-muted">Remito de {pesos(d.totalOriginal)}; al 30/11 debía {pesos(d.total)}</div>
        )}
        {marcaPago}
      </>
    );
  };

  // ── Resumen de cuenta (papel y Excel), de lo filtrado ────────────────────
  const conEmpresa = (texto, clave) => (!empresa && empresas.length > 1 ? `${nombreEmpresa(clave)} · ${texto}` : texto);
  const cuentaParaResumen = () => ({
    cliente: cuenta.cliente,
    saldo: saldoCuenta,
    movimientos,
    pendientes: pendientes.map((p) => ({ ...p, numero: conEmpresa(p.numero, p.empresa) })),
    saldoAFavor: empresa ? cuenta.porEmpresa[empresa]?.saldoAFavor || 0 : 0,
    // El crédito es de Forratuc: va en el papel solo con su filtro.
    plazoPago: empresa === "forratuc" ? forratucCta?.plazoPago ?? null : null,
    tope: empresa === "forratuc" ? forratucCta?.tope ?? null : null,
  });
  const marca = empresa ? MARCA[empresa] : empresas.map((e) => MARCA[e.clave]).join(" · ");
  const resumen = (modo) =>
    imprimirResumenCuenta(cuentaParaResumen(), { modo, desde, hasta, marca, detalle: detalleResumido });

  const excelResumen = (modo) => {
    const nombre = String(cuenta.cliente.razonSocial || "cliente").replace(/[^\w]+/g, "_").slice(0, 30);
    const sufijo = empresa ? `_${nombreEmpresa(empresa)}` : "";
    if (modo === "pendientes") {
      return exportarTablaExcel({
        filas: pendientes,
        nombreHoja: "Pendientes",
        nombreArchivo: `pendientes_${nombre}${sufijo}`,
        columnas: [
          { header: "Fecha", valor: (p) => formatearFechaLocal(p.fecha) },
          { header: "Empresa", valor: (p) => nombreEmpresa(p.empresa) },
          { header: "Comprobante", valor: (p) => p.numero },
          { header: "Vence", valor: (p) => (p.vencimiento ? formatearFechaLocal(p.vencimiento) : "") },
          { header: "Días de atraso", valor: (p) => (p.diasAtraso > 0 ? p.diasAtraso : 0) },
          { header: "Importe", valor: (p) => p.total },
          { header: "Pagado", valor: (p) => p.pagado },
          { header: "Pendiente", valor: (p) => p.pendiente },
        ],
      }) || Swal.fire("Sin pendientes", "El cliente no tiene comprobantes pendientes.", "info");
    }
    const { movimientos: delPeriodo } = movimientosDelPeriodo({ movimientos }, { desde, hasta });
    return exportarTablaExcel({
      filas: delPeriodo,
      nombreHoja: "Movimientos",
      nombreArchivo: `cuenta_${nombre}${sufijo}`,
      columnas: [
        { header: "Fecha", valor: (m) => formatearFechaLocal(m.fecha) },
        { header: "Empresa", valor: (m) => nombreEmpresa(m.empresa) },
        { header: "Comprobante", valor: siglaComprobante },
        { header: "Detalle", valor: detalleResumido },
        // 20/12, pedido del cliente: Debe = lo vendido, Haber = lo cobrado, Saldo = debe − haber.
        { header: "Debe", valor: (m) => debeVista(m) },
        { header: "Haber", valor: (m) => haberVista(m) },
        { header: "Saldo", valor: (m) => m.saldo || 0 },
      ],
    }) || Swal.fire("Sin movimientos", "No hay movimientos en ese período.", "info");
  };

  return (
    <Layout>
      <div className="container-fluid">
        {selector}
        <div className="d-flex flex-wrap align-items-center gap-2 mb-3">
          <button className="btn btn-outline-secondary btn-sm"
            onClick={() => (clienteSel ? cerrarCliente() : navigate(-1))}>
            <i className="bi bi-arrow-left"></i>
          </button>
          <h1 className="h3 mb-0">
            <i className="bi bi-journals me-2 text-secondary"></i>
            {clienteSel && cuenta ? cuenta.cliente.razonSocial : "Cuentas corrientes"}
          </h1>
          <div className="ms-auto d-flex flex-wrap gap-2">
            {!clienteSel && <BotonExcel onClick={exportarSaldos} disabled={filas.length === 0} titulo="Descargar los saldos" />}
            {/* Registrar pago: el cobro es de UNA empresa (entra a su caja). */}
            {empresasCobro.map((e) => (
              <button key={e.clave} className="btn btn-success btn-sm"
                onClick={() => setCobro({ empresa: e.clave, cliente: clienteSel || "" })}>
                <i className="bi bi-cash-coin me-1"></i>
                {empresasCobro.length > 1 || empresas.length > 1 ? `Pago ${e.nombre}` : "Registrar pago"}
              </button>
            ))}
            {clienteSel && cuenta && (
              <button className="btn btn-outline-primary btn-sm" onClick={() => setCargandoNota(true)}
                title="Corregir el importe de un presupuesto o una orden de carga ya emitidos">
                <i className="bi bi-plus-slash-minus me-1"></i>Nota de crédito / débito
              </button>
            )}
            {clienteSel && puedeCompensar && (
              <button className="btn btn-outline-primary btn-sm" onClick={() => setCompensando(true)}
                title="Aplicar el saldo a favor de una empresa a lo que debe en la otra (solo Super Admin)">
                <i className="bi bi-arrow-left-right me-1"></i>Compensar
              </button>
            )}
          </div>
        </div>

        {/* Filtro por empresa */}
        {empresas.length > 1 && (
          <div className="d-flex flex-wrap gap-1 mb-3">
            <button className={`btn btn-sm ${empresa === "" ? "btn-dark" : "btn-outline-secondary"}`} onClick={() => setEmpresa("")}>
              Todas
            </button>
            {empresasFiltro.map((e) => (
              <button key={e.clave}
                className={`btn btn-sm ${empresa === e.clave ? "btn-dark" : "btn-outline-secondary"}`}
                onClick={() => setEmpresa(e.clave)}>
                <span className="d-inline-block rounded-circle me-1" style={{ width: 9, height: 9, background: colorEmpresa(e.clave) }}></span>
                {e.nombre}
              </button>
            ))}
          </div>
        )}

        {/* Filtro por rubro (16/12): solo en la cuenta del cliente. */}
        {clienteSel && <div className="d-flex flex-wrap align-items-center gap-1 mb-3">
          <span className="small text-muted me-1">Rubro:</span>
          <button className={`btn btn-sm ${rubro === "" ? "btn-dark" : "btn-outline-secondary"}`} onClick={() => setRubro("")}>Todos</button>
          {RUBROS.map((r) => (
            <button key={r.key} className={`btn btn-sm ${rubro === r.key ? "btn-dark" : "btn-outline-secondary"}`} onClick={() => setRubro(r.key)}>
              <span className="d-inline-block rounded-circle me-1" style={{ width: 9, height: 9, background: r.color, border: "1px solid #999" }}></span>
              {r.nombre}
            </button>
          ))}
        </div>}

        {/* ══ LISTADO ══ */}
        {!clienteSel && (
          <div className="card border-0 shadow-sm">
            <div className="card-body">
              <div className="d-flex flex-wrap align-items-end gap-3 mb-3">
                <input className="form-control form-control-sm" style={{ maxWidth: 320 }}
                  placeholder="Buscar cliente, código, CUIT o teléfono" value={busqueda} onChange={(e) => setBusqueda(e.target.value)} />
                <div className="ms-auto d-flex flex-wrap gap-4 text-end">
                  {!empresa && empresas.length > 1 && empresas.map((e) => (
                    <div key={e.clave}>
                      <div className="small text-muted">{e.nombre}</div>
                      <div className="fw-semibold">{pesos(totalPorEmpresa(e.clave))}</div>
                    </div>
                  ))}
                  <div>
                    <div className="small text-muted">Total a cobrar{empresa ? ` ${nombreEmpresa(empresa)}` : ""}</div>
                    <div className="fs-5 fw-bold">{pesos(totalACobrar)}</div>
                  </div>
                </div>
              </div>

              {loading ? (
                <div className="text-center p-4"><div className="spinner-border text-primary" role="status"></div></div>
              ) : empresas.length === 0 ? (
                <div className="text-muted text-center py-4">No tenés acceso a ninguna cuenta corriente.</div>
              ) : filas.length === 0 ? (
                <div className="text-muted text-center py-4">
                  {saldos.length === 0 ? "Todavía no hay movimientos." : "Ningún cliente coincide."}
                </div>
              ) : (
                <div className="table-responsive">
                  <table className="table table-sm table-hover align-middle mb-0">
                    <thead className="table-light">
                      <tr>
                        <th>Cliente</th>
                        {!empresa && empresas.length > 1 && empresas.map((e) => (
                          <th key={e.clave} className="text-end">{e.nombre}</th>
                        ))}
                        <th className="text-end">{empresa ? "Saldo" : "Saldo total"}</th>
                      </tr>
                    </thead>
                    <tbody>
                      {filas.map((s) => {
                        const tope = s.porEmpresa.forratuc?.tope;
                        return (
                          <tr key={s.cliente} role="button" onClick={() => abrirCliente(s.cliente)}>
                            <td className="fw-semibold">
                              {s.razonSocial}
                              {advertenciasDe(advertencias[s.cliente], empresa).length > 0 && (
                                <i className="bi bi-exclamation-triangle-fill text-warning ms-2"
                                  title={advertenciasDe(advertencias[s.cliente], empresa).map((a) => a.texto).join("\n")}></i>
                              )}
                              {s.codigo && <span className="text-muted small ms-2">#{s.codigo}</span>}
                              {s.cuit && <span className="text-muted small ms-2">{s.cuit}</span>}
                            </td>
                            {!empresa && empresas.length > 1 && empresas.map((e) => (
                              <td key={e.clave} className={`text-end small ${colorSaldo(s.porEmpresa[e.clave]?.saldo)}`}>
                                {s.porEmpresa[e.clave] ? saldoTexto(s.porEmpresa[e.clave].saldo) : <span className="text-muted">—</span>}
                              </td>
                            ))}
                            <td className={`text-end fw-bold ${colorSaldo(s.saldoVista)}`}>
                              {saldoTexto(s.saldoVista)}
                              {empresa === "forratuc" && tope != null && <div className="small fw-normal text-muted">tope {pesos(tope)}</div>}
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          </div>
        )}

        {/* ══ CUENTA DE UN CLIENTE ══ */}
        {clienteSel && (loadingCuenta && !cuenta ? (
          <div className="text-center p-4"><div className="spinner-border text-primary" role="status"></div></div>
        ) : cuenta && (
          <div className="card border-0 shadow-sm">
            <div className="card-body">
              {/* Advertencias de crédito (14/12): por ahora solo avisan, no bloquean. */}
              {advertenciasDe(cuenta.advertencias, empresa).length > 0 && (
                <div className="alert alert-warning py-2 small">
                  <div className="fw-semibold mb-1"><i className="bi bi-exclamation-triangle-fill me-1"></i>Atención con el crédito de este cliente</div>
                  <ul className="mb-0 ps-3">
                    {advertenciasDe(cuenta.advertencias, empresa).map((a, i) => (
                      <li key={i}>{a.empresa ? <strong>{a.empresa === "avicola" ? "Avícola" : "Forratuc"}: </strong> : <strong>Las dos empresas: </strong>}{a.texto}</li>
                    ))}
                  </ul>
                </div>
              )}
              <div className="d-flex flex-wrap justify-content-between align-items-end gap-3 mb-3">
                <div className="small text-muted">
                  {[cuenta.cliente.codigo && `Código ${cuenta.cliente.codigo}`, cuenta.cliente.cuit && `CUIT ${cuenta.cliente.cuit}`,
                    cuenta.cliente.telefono, cuenta.cliente.direccion].filter(Boolean).join(" · ")}
                  {forratucCta && (!empresa || empresa === "forratuc") && (
                    <div className="mt-1">
                      Forratuc: {forratucCta.tope == null ? "sin tope de cuenta corriente"
                        : <>tope {pesos(forratucCta.tope)} · le quedan {pesos(Math.max(0, forratucCta.disponible))}</>}
                      {" · "}
                      {forratucCta.plazoPago != null ? `plazo de pago ${forratucCta.plazoPago} días` : "plazo de pago por defecto"}
                    </div>
                  )}
                </div>
                <div className="d-flex flex-wrap gap-4 text-end">
                  {!empresa && empresasFiltro.length > 1 && empresasFiltro.map((e) => (
                    <div key={e.clave}>
                      <div className="small text-muted">{e.nombre}</div>
                      <div className={`fw-semibold ${colorSaldo(cuenta.porEmpresa[e.clave]?.saldo)}`}>{saldoTexto(cuenta.porEmpresa[e.clave]?.saldo)}</div>
                    </div>
                  ))}
                  <div>
                    <div className="small text-muted">{empresa ? `Saldo ${nombreEmpresa(empresa)}` : "Saldo total"}</div>
                    <div className={`fs-4 fw-bold ${colorSaldo(saldoCuenta)}`}>{saldoTexto(saldoCuenta)}</div>
                  </div>
                </div>
              </div>

              {/* Lo que debe de cada rubro (16/12). */}
              <div className="d-flex flex-wrap gap-2 mb-3">
                {RUBROS.map((r) => {
                  const d = deudaRubroCuenta(r.key);
                  return (
                    <button key={r.key} type="button" onClick={() => setRubro(rubro === r.key ? "" : r.key)}
                      className={`btn text-start border ${rubro === r.key ? "border-dark border-2" : ""}`}
                      style={{ background: r.color, minWidth: 170 }}>
                      <div className="small">{r.nombre}</div>
                      <div className={`fw-bold ${d > 0.005 ? "text-success" : "text-muted"}`}>{d > 0.005 ? saldoTexto(d) : "no debe"}</div>
                    </button>
                  );
                })}
                {aFavorSinAplicar > 0.005 && (
                  <div className="border rounded px-3 py-1 bg-light" style={{ minWidth: 170 }}>
                    <div className="small">A favor sin aplicar</div>
                    <div className="fw-bold text-success">{pesos(aFavorSinAplicar)}</div>
                  </div>
                )}
              </div>
              {rubro && (
                <div className="alert alert-light border py-1 small">
                  Mostrando solo <strong>{nombreRubro(rubro)}</strong>: sus comprobantes y los cobros que los cancelan,
                  con la parte de este rubro. El saldo de la tabla es el del rubro. Lo pagado "a cuenta" cuenta en el
                  rubro de lo que termina cancelando; lo que sigue a favor sin aplicar no es de ningún rubro.
                </div>
              )}

              {/* Resumen de cuenta: de lo filtrado, con los movimientos (del período,
                  si se elige) o solo con los comprobantes pendientes; papel o Excel. */}
              <div className="d-flex flex-wrap align-items-end gap-2 mb-3 p-2 bg-light rounded">
                <div>
                  <label className="form-label small mb-1">Desde</label>
                  <input type="date" className="form-control form-control-sm" value={desde} onChange={(e) => setDesde(e.target.value)} />
                </div>
                <div>
                  <label className="form-label small mb-1">Hasta</label>
                  <input type="date" className="form-control form-control-sm" value={hasta} onChange={(e) => setHasta(e.target.value)} />
                </div>
                <div className="small text-muted align-self-center">Período del resumen con movimientos (vacío = todo)</div>
                <div className="ms-auto d-flex flex-wrap gap-2">
                  <div className="btn-group btn-group-sm">
                    <button className="btn btn-outline-dark" onClick={() => resumen("movimientos")}>
                      <i className="bi bi-printer me-1"></i>Resumen con movimientos
                    </button>
                    <button className="btn btn-outline-success" title="Excel" onClick={() => excelResumen("movimientos")}>
                      <i className="bi bi-file-earmark-excel"></i>
                    </button>
                  </div>
                  <div className="btn-group btn-group-sm">
                    <button className="btn btn-outline-dark" onClick={() => resumen("pendientes")}>
                      <i className="bi bi-printer me-1"></i>Comprobantes pendientes
                    </button>
                    <button className="btn btn-outline-success" title="Excel" onClick={() => excelResumen("pendientes")}>
                      <i className="bi bi-file-earmark-excel"></i>
                    </button>
                  </div>
                </div>
              </div>

              <ul className="nav nav-tabs mb-3">
                {[
                  ["movimientos", `Movimientos (${movimientos.length})`],
                  ["pendientes", `Comprobantes pendientes (${pendientes.length})`],
                  ...(anulados.length ? [["anulados", `Anulados (${anulados.length})`]] : []),
                ].map(([k, l]) => (
                  <li key={k} className="nav-item">
                    <button className={`nav-link ${solapa === k ? "active" : ""}`} onClick={() => setSolapa(k)}>{l}</button>
                  </li>
                ))}
              </ul>

              {solapa === "movimientos" && (movimientos.length === 0 ? (
                <div className="text-muted text-center py-4">Sin movimientos.</div>
              ) : (
                <div className="table-responsive">
                  <table className="table table-sm align-middle mb-0">
                    <thead className="table-light">
                      <tr>
                        <th>Fecha</th>
                        <th>Empresa</th>
                        <th>Comprobante</th>
                        <th>Detalle</th>
                        <th className="text-end">Debe</th>
                        <th className="text-end">Haber</th>
                        <th className="text-end">Saldo</th>
                        <th></th>
                      </tr>
                    </thead>
                    <tbody>
                      {movimientos.map((m) => (
                        <tr key={`${m.empresa}-${m._id}`}>
                          <td className="text-nowrap">{formatearFechaLocal(m.fecha)}</td>
                          <td><BadgeEmpresa clave={m.empresa} /></td>
                          <td className="text-nowrap fw-semibold">
                            <span className={`badge me-1 ${m.tipo === "cobro" ? "bg-success" : "bg-secondary"}`}>{m.concepto}</span>
                            {m.numero}
                          </td>
                          <td className="small" style={{ maxWidth: 400 }}>
                            {(m.rubros || []).map((k) => <BadgeRubro key={k} rubro={k} />)}
                            {detalleMovimiento(m)}
                          </td>
                          {/* 20/12, pedido del cliente: Debe = lo vendido, Haber = lo cobrado.
                              21/12: el Debe en verde y el Haber en rojo. */}
                          <td className="text-end text-success">{conSigno(debeVista(m))}</td>
                          <td className="text-end text-danger">{conSigno(haberVista(m))}</td>
                          <td className={`text-end fw-semibold ${colorSaldo(m.saldo)}`}>{saldoTexto(m.saldo)}</td>
                          <td className="text-end text-nowrap">
                            {puedeImprimir(m) && (
                              <button className="btn btn-sm btn-outline-secondary me-1" title="Imprimir" onClick={() => imprimirMovimiento(m)}>
                                <i className="bi bi-printer"></i>
                              </button>
                            )}
                            {llevaPrecios(m) && (
                              <button className={`btn btn-sm ${m.documento.sinPrecio ? "btn-warning" : "btn-outline-secondary"}`}
                                title="Poner / corregir precios" onClick={() => ponerPrecios(m)}>
                                <i className="bi bi-currency-dollar"></i>
                              </button>
                            )}
                            {puedeAnular(m) && (
                              <button className="btn btn-sm btn-outline-danger" title="Anular" onClick={() => anular(m)}>
                                <i className="bi bi-x-circle"></i>
                              </button>
                            )}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              ))}

              {solapa === "pendientes" && (pendientes.length === 0 ? (
                <div className="text-muted text-center py-4">No tiene comprobantes pendientes.</div>
              ) : (
                <div className="table-responsive">
                  <table className="table table-sm align-middle mb-0">
                    <thead className="table-light">
                      <tr>
                        <th>Fecha</th>
                        <th>Empresa</th>
                        <th>Comprobante</th>
                        <th>Vence</th>
                        <th className="text-end">Total</th>
                        <th className="text-end">Pagado</th>
                        <th className="text-end">Pendiente</th>
                        <th className="text-end">Días de atraso</th>
                      </tr>
                    </thead>
                    <tbody>
                      {pendientes.map((p) => (
                        <tr key={`${p.empresa}-${p._id}`}>
                          <td className="text-nowrap">{formatearFechaLocal(p.fecha)}</td>
                          <td><BadgeEmpresa clave={p.empresa} /></td>
                          <td className="fw-semibold">
                            {p.numero}
                            <div>{(p.rubros || []).map((k) => <BadgeRubro key={k} rubro={k} />)}{p.parcial && <span className="small text-muted">(parte de {nombreRubro(rubro)})</span>}</div>
                          </td>
                          <td className="small text-muted">{p.vencimiento ? formatearFechaLocal(p.vencimiento) : "—"}</td>
                          <td className="text-end">{pesos(p.total)}</td>
                          <td className="text-end">{p.pagado ? pesos(p.pagado) : ""}</td>
                          <td className="text-end fw-bold text-danger">{pesos(p.pendiente)}</td>
                          <td className={`text-end ${p.diasAtraso > 7 ? "text-danger fw-semibold" : p.diasAtraso > 0 ? "text-warning fw-semibold" : "text-muted"}`}>
                            {p.diasAtraso == null ? "—" : p.diasAtraso > 0 ? p.diasAtraso : "al día"}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                    <tfoot>
                      <tr className="fw-bold">
                        <td colSpan={6} className="text-end">Total pendiente</td>
                        <td className="text-end text-danger">{pesos(pendientes.reduce((a, p) => a + p.pendiente, 0))}</td>
                        <td></td>
                      </tr>
                    </tfoot>
                  </table>
                </div>
              ))}

              {solapa === "anulados" && (
                <div className="table-responsive">
                  <table className="table table-sm align-middle mb-0 text-muted">
                    <thead className="table-light">
                      <tr><th>Fecha</th><th>Empresa</th><th>Comprobante</th><th className="text-end">Importe</th><th>Motivo</th></tr>
                    </thead>
                    <tbody>
                      {anulados.map((m) => (
                        <tr key={`${m.empresa}-${m._id}`}>
                          <td className="text-nowrap">{formatearFechaLocal(m.fecha)}</td>
                          <td><BadgeEmpresa clave={m.empresa} /></td>
                          <td className="text-decoration-line-through">{m.concepto} {m.numero}</td>
                          <td className="text-end">{pesos(m.debe || m.haber)}</td>
                          <td className="small">{m.motivoAnulacion}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          </div>
        ))}

        {/* ══ MODAL: COMPENSAR (20/12, solo superadmin) ══ */}
        {compensando && clienteSel && (
          <CompensarModal clienteId={clienteSel} clienteNombre={cuenta?.cliente?.razonSocial}
            onClose={() => setCompensando(false)}
            onHecho={() => { setCompensando(false); refrescar(); }} />
        )}

        {/* ══ MODAL: NOTA DE CRÉDITO / DÉBITO (30/12) ══ */}
        {cargandoNota && clienteSel && cuenta && (
          <NotaCuentaModal cuenta={cuenta} empresaInicial={empresa}
            onClose={() => setCargandoNota(false)}
            onHecho={(nota) => {
              setCargandoNota(false);
              refrescar();
              if (nota) imprimirNota(nota.empresa, nota);
            }} />
        )}

        {/* ══ MODAL: REGISTRAR PAGO (de una empresa) ══ */}
        {cobro && (
          <RegistrarPagoModal
            key={cobro.empresa}
            clientes={clientes.filter(COBRO[cobro.empresa].clientes)}
            mediosPago={medios[cobro.empresa]}
            clienteInicial={cobro.cliente}
            obtenerCuenta={COBRO[cobro.empresa].obtenerCuenta}
            registrar={COBRO[cobro.empresa].registrar}
            imprimir={COBRO[cobro.empresa].imprimir}
            campoImputacion={COBRO[cobro.empresa].campoImputacion}
            etiquetaComprobante={COBRO[cobro.empresa].etiquetaComprobante}
            onClose={() => setCobro(null)}
            onRegistrado={() => { setCobro(null); refrescar(); }}
          />
        )}
      </div>
    </Layout>
  );
};

// Desde el 14/12 la cuenta con PROVEEDORES está en la página Proveedores de cada
// empresa (/avicola/proveedores, /forratuc/proveedores), no acá.
const CuentasCorrientesGrupoPage = () => <CuentasClientes />;

export default CuentasCorrientesGrupoPage;
