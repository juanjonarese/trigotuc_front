import React, { useState, useEffect, useMemo } from "react";
import { tienePermiso } from "../../utils/permisos";
import { useNavigate } from "react-router-dom";
import Swal from "sweetalert2";
import Layout from "../../components/Layout";
import BuscadorCliente from "../../components/BuscadorCliente";
import { especieDe } from "../../utils/especies";
import { obtenerFechaHoy, formatearFechaLocal } from "../../utils/dateUtils";
import { escapeHtml } from "../../utils/escapeHtml";
import { clienteDeEmpresa } from "../../utils/empresas";
import { imprimirPresupuestoForratuc } from "../../utils/forratuc/imprimirForratuc";
import {
  obtenerCuentaClienteForratuc,
  obtenerStockCamaraMostrador,
  obtenerStockHuevosMostrador,
  obtenerStockPollitosMostrador,
  obtenerClientes,
  obtenerConstantesPresupuesto,
  obtenerStockForratuc,
  obtenerListasPreciosForratuc,
  obtenerListasPreciosAvicola,
  obtenerProductosForratuc,
  obtenerPresupuestosForratuc,
  crearPresupuestoForratuc,
  obtenerPresupuestoForratuc,
  anularPresupuestoForratuc,
  editarPresupuestoForratuc,
  obtenerSolicitudesEdicionForratuc,
  resolverSolicitudEdicionForratuc,
  obtenerMiCajaForratuc,
  asignarListaClienteForratuc,
} from "../../services/api";
import { esConsumidorFinal, CREDITO_BLOQUEA } from "../../utils/clientes";
import SolicitudesEdicionPresupuesto from "../../components/forratuc/SolicitudesEdicionPresupuesto";
import AutorizacionesForratuc from "../../components/forratuc/AutorizacionesForratuc";
import { manejarAutorizacion } from "../../utils/forratuc/autorizacionForratuc";
import CobroQrModal from "../../components/forratuc/CobroQrModal";

/**
 * Mostrador de Forratuc (2026-10-21): el presupuesto, que es su "factura".
 *
 * Desde el 2026-11-02 cada renglón es un PRODUCTO del alta (se elige por código
 * o por nombre) y la venta entera sale de UN DEPÓSITO, que se elige antes de
 * cargar los renglones (pedido del usuario): si se lleva de los dos, son dos
 * presupuestos. Forrajería = pollo (la cámara "trigotuc" está en la forrajería),
 * huevo, pollitos y su depósito; Trigotuc = solo su depósito. Cambiar el depósito deja los renglones y
 * muestra lo que hay en el nuevo.
 *
 * Forratuc no factura: emite un presupuesto con fecha, cliente, renglones con
 * precio y total, que se imprime por duplicado y con el que el cliente retira.
 * El stock de la avícola (pollo de la cámara Trigotuc, huevo de venta y
 * pollitos del mostrador) sale AL EMITIR, con la misma mecánica que la Salida de
 * Mostrador; anular lo devuelve. El alimento balanceado (2026-10-29) sale del
 * stock de Forratuc, del Depósito Forrajería, por bolsa; el "otro" escrito a
 * mano, sin stock.
 *
 * Precios: pollo entero y trozado por KG, huevo por maple, pollitos por unidad,
 * alimento por bolsa (el "otro", por bolsa o kg). Los PROPONE la lista de
 * precios elegida en la venta (arranca en "Precio de lista") y se pueden corregir.
 *
 * Forma de pago (2026-10-29, pedido del cliente): tres botones fijos —
 * Efectivo (por defecto), Mercado Pago o Cuenta corriente — para que no haya
 * equivocaciones.
 */

const fmt = (n) => new Intl.NumberFormat("es-AR", { maximumFractionDigits: 2 }).format(Number(n || 0));
const pesos = (n) =>
  new Intl.NumberFormat("es-AR", { style: "currency", currency: "ARS" }).format(Number(n || 0));
const redondear = (n) => Math.round(n * 100) / 100;

// Cómo se cuenta cada producto en el renglón (la cantidad) según su rubro / unidad.
const UNIDAD_CANTIDAD = { pollo: "cajones", trozado: "cajas" };
const UNIDAD_PLURAL = { maple: "maples", bandeja: "bandejas", pollito: "pollitos", bolsa: "bolsas", unidad: "unidades", caja: "cajas", kg: "kg" };
// El precio, por qué unidad (desde el 19/11 el pollo va por cajón y el trozado por caja).
const ETIQUETA_UNIDAD_PRECIO = { cajon: "cajón", kg: "kg" };
const unidadPrecioDe = (p) => ETIQUETA_UNIDAD_PRECIO[p?.unidadVenta] || p?.unidadVenta || "";
const unidadCantidad = (p) => UNIDAD_CANTIDAD[p?.rubro] || UNIDAD_PLURAL[p?.unidadVenta] || p?.unidadVenta || "";

let siguienteId = 1;
// producto = clave del producto (el entero ya es por calibre y el trozado por
// especie, corte y clase: no hay nada más que elegir).
const renglonVacio = () => ({ id: siguienteId++, codigo: "", producto: "", cantidad: "", precio: "", precioTocado: false });

const ForratucPresupuestosPage = () => {
  const navigate = useNavigate();

  // 2026-11-06 (pedido del usuario): la pantalla es el listado de emitidos y
  // el presupuesto nuevo se arma en un modal.
  const [nuevoAbierto, setNuevoAbierto] = useState(false);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);

  const [resumen, setResumen] = useState(null);
  const [stockHuevos, setStockHuevos] = useState(null);
  const [stockPollitos, setStockPollitos] = useState(null);
  const [clientes, setClientes] = useState([]);
  const [constantes, setConstantes] = useState(null);
  const [stockAlimento, setStockAlimento] = useState(null);
  const [listas, setListas] = useState([]);
  // Las de la Avícola (2026-12-08): lo avícola (pollo, huevo, pollitos) toma el
  // precio de la lista avícola del cliente o de la principal.
  const [listasAvicola, setListasAvicola] = useState([]);
  const [productos, setProductos] = useState([]);

  // ── Formulario ──
  const [fecha, setFecha] = useState(obtenerFechaHoy());
  // De qué depósito sale TODA la venta: se elige antes de cargar renglones.
  const [deposito, setDeposito] = useState("");
  const [modoCliente, setModoCliente] = useState("padron"); // padron | final
  const [clienteId, setClienteId] = useState("");
  const [clienteNombre, setClienteNombre] = useState("");
  // A nombre de qué razón social sale (14/12): "principal" o el _id de una de
  // `cliente.razonesSociales`; "" = todavía no se eligió (se pregunta si tiene otras).
  const [razonSocial, setRazonSocial] = useState("");
  const [renglones, setRenglones] = useState([renglonVacio()]);
  const [observaciones, setObservaciones] = useState("");
  // Forma de pago (2026-10-29): uno de los tres botones. Cuenta corriente,
  // solo clientes del padrón.
  // "combinado" (2026-11-02): parte en efectivo y parte por Mercado Pago, con
  // los dos botones prendidos y el importe de cada uno.
  const [formaPago, setFormaPago] = useState("efectivo");
  const [importeEfectivo, setImporteEfectivo] = useState("");
  const [importeMP, setImporteMP] = useState("");
  const [operacionMP, setOperacionMP] = useState("");
  // Cobro con QR de Mercado Pago (2026-11-17, EN DESARROLLO: solo superadmin).
  // `pagoQr` = el cobro ya pagado que va con este presupuesto.
  const [qrAbierto, setQrAbierto] = useState(false);
  const [pagoQr, setPagoQr] = useState(null);
  // { saldo, tope } del cliente en cuenta corriente (tope null = sin tope; 2026-11-12).
  const [saldoCliente, setSaldoCliente] = useState(null);
  // Lista de precios: la por defecto, hasta que se elija otra.
  const [listaId, setListaId] = useState("");
  const [listaTocada, setListaTocada] = useState(false);
  // Flete (2026-12-08, pedido del cliente): por bolsa según el tramo de km, en un
  // renglón aparte. bolsas/precio se proponen y se corrigen (…Tocado).
  const fleteVacio = { activo: false, tramo: "", bolsas: "", bolsasTocadas: false, precio: "", precioTocado: false };
  const [flete, setFlete] = useState(fleteVacio);

  // ── Emitidos ──
  const [desde, setDesde] = useState(obtenerFechaHoy());
  const [hasta, setHasta] = useState(obtenerFechaHoy());
  const [presupuestos, setPresupuestos] = useState([]);
  // Filtro por cliente de la tabla (2026-11-26): por nombre, sin tildes ni mayúsculas.
  const [filtroCliente, setFiltroCliente] = useState("");
  const [loadingLista, setLoadingLista] = useState(false);

  // ── Edición (2026-11-12): el superadmin edita directo; los demás piden
  // autorización y el superadmin la acepta o rechaza. `editando` es el
  // presupuesto que se está editando en el mismo modal del nuevo.
  const esSuperadmin = localStorage.getItem("rolUsuario") === "superadmin";
  const [editando, setEditando] = useState(null);
  const [solicitudes, setSolicitudes] = useState([]);
  const cargarSolicitudes = async () => {
    try {
      // El superadmin, lo que espera su respuesta; los demás, los suyos (también
      // los ya resueltos, para que vean la respuesta).
      const lista = await obtenerSolicitudesEdicionForratuc(esSuperadmin ? "pendiente" : undefined);
      setSolicitudes(esSuperadmin ? lista : lista.slice(0, 10));
    } catch {
      setSolicitudes([]);
    }
  };
  useEffect(() => {
    cargarSolicitudes();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  const pendientePorPresupuesto = new Set(
    solicitudes.filter((s) => s.estado === "pendiente").map((s) => String(s.presupuesto))
  );

  const cargar = async () => {
    try {
      // Huevo y pollitos con catch: si fallan, se tiene que poder vender lo demás.
      const [stock, huevos, pollitos, cls, ctes, stockForratuc, lts, prods] = await Promise.all([
        obtenerStockCamaraMostrador(),
        obtenerStockHuevosMostrador().catch(() => null),
        obtenerStockPollitosMostrador().catch(() => null),
        obtenerClientes().catch(() => []),
        obtenerConstantesPresupuesto(),
        obtenerStockForratuc().catch(() => null),
        obtenerListasPreciosForratuc().catch(() => []),
        obtenerProductosForratuc({ soloActivos: true }),
      ]);
      obtenerListasPreciosAvicola().then((l) => setListasAvicola(Array.isArray(l) ? l : [])).catch(() => setListasAvicola([]));
      setProductos(Array.isArray(prods) ? prods : []);
      setStockAlimento(stockForratuc?.alimento || null);
      setListas(Array.isArray(lts) ? lts : []);
      setResumen(stock);
      setStockHuevos(huevos);
      setStockPollitos(pollitos);
      setClientes(
        (Array.isArray(cls) ? cls : cls?.clientes || []).filter((c) => clienteDeEmpresa(c, "forratuc")).sort((a, b) =>
          String(a.razonSocial || "").localeCompare(String(b.razonSocial || ""))
        )
      );
      setConstantes(ctes);
    } catch (err) {
      Swal.fire("Error", err.message || "No se pudo cargar el stock.", "error");
    } finally {
      setLoading(false);
    }
  };
  useEffect(() => { cargar(); }, []);

  // Caja por usuario (2026-11-20): sin la caja abierta el back no deja emitir;
  // se avisa arriba para no enterarse al final del presupuesto.
  const [recargarAut, setRecargarAut] = useState(0);
  const [cajaAbierta, setCajaAbierta] = useState(null); // null = no se sabe todavía
  useEffect(() => {
    obtenerMiCajaForratuc().then((m) => setCajaAbierta(Boolean(m?.abierta))).catch(() => setCajaAbierta(null));
  }, []);

  const cargarLista = async () => {
    setLoadingLista(true);
    try {
      setPresupuestos(await obtenerPresupuestosForratuc({ desde, hasta }));
    } catch (err) {
      Swal.fire("Error", err.message || "No se pudieron cargar los presupuestos.", "error");
    } finally {
      setLoadingLista(false);
    }
  };
  useEffect(() => {
    cargarLista();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [desde, hasta]);

  // Al abrir el modal se relee el stock: entre una venta y otra pudo cambiar.
  const abrirNuevo = () => {
    // Si lo último fue una edición, el nuevo arranca vacío.
    if (editando) {
      setEditando(null);
      limpiar();
    }
    setNuevoAbierto(true);
    cargar();
  };

  const cerrarModal = () => {
    setNuevoAbierto(false);
    // Lo cargado de un nuevo queda para cuando se vuelva a abrir; una edición, no.
    if (editando) {
      setEditando(null);
      limpiar();
    }
  };

  // Carga un presupuesto emitido en el formulario (2026-11-12).
  const abrirEditar = (p) => {
    if (p.lineas.some((l) => !l.productoClave && l.clase !== "flete"))
      return Swal.fire("No se puede editar", `El presupuesto ${p.numero} es del formato anterior a los productos con código.`, "info");
    if (pendientePorPresupuesto.has(String(p._id)))
      return Swal.fire("Ya hay un pedido", `El presupuesto ${p.numero} ya tiene un pedido de edición esperando la respuesta del superadmin.`, "info");
    setEditando(p);
    setDeposito(p.deposito || "");
    setFecha(String(p.fecha).slice(0, 10));
    if (p.cliente) {
      setModoCliente("padron");
      setClienteId(String(p.cliente?._id || p.cliente));
      setClienteNombre("");
      setRazonSocial(p.razonSocialEmision ? String(p.razonSocialEmision) : "principal");
    } else {
      setModoCliente("final");
      setClienteId("");
      setClienteNombre(p.clienteNombre || "");
    }
    const lineaFlete = p.lineas.find((l) => l.clase === "flete");
    setFlete(lineaFlete
      ? { activo: true, tramo: lineaFlete.producto, bolsas: String(lineaFlete.cantidad), bolsasTocadas: true, precio: String(lineaFlete.precioUnitario), precioTocado: true }
      : fleteVacio);
    setRenglones(p.lineas.filter((l) => l.clase !== "flete").map((l) => ({
      id: siguienteId++,
      codigo: l.codigo || "",
      producto: l.productoClave,
      cantidad: String(l.cantidad),
      precio: String(l.precioUnitario),
      precioTocado: true,
    })));
    const pagos = p.pagos || [];
    const mp = pagos.find((pg) => pg.medio === "mercado_pago");
    if (p.condicionPago === "cuenta_corriente") setFormaPago("cuenta_corriente");
    else if (pagos.length > 1) {
      setFormaPago("combinado");
      setImporteEfectivo(String(pagos.find((pg) => pg.medio === "efectivo")?.importe ?? ""));
      setImporteMP(String(mp?.importe ?? ""));
    } else setFormaPago(p.formaPago || (mp ? "mercado_pago" : "efectivo"));
    setOperacionMP(mp?.operacion || "");
    setListaId(p.listaPrecio || "");
    setListaTocada(true);
    setObservaciones(p.observaciones || "");
    setNuevoAbierto(true);
    cargar();
  };

  // Lo que este mismo presupuesto ya sacó de un producto: al editarlo vuelve al
  // stock antes de descontar lo nuevo, así que cuenta como disponible.
  const propioDe = (clave) =>
    editando && deposito === editando.deposito
      ? editando.lineas.filter((l) => l.productoClave === clave).reduce((a, l) => a + l.cantidad, 0)
      : 0;

  const kgPorCajon = constantes?.kgPorCajon ?? 20;
  const huevosPorMaple = constantes?.huevosPorMaple ?? stockHuevos?.huevosPorMaple ?? 30;
  // El maple depende del tipo (04/12: el doble yema lleva 15).
  const porMapleDe = (tipo) => constantes?.huevosPorMapleTipo?.[tipo] ?? stockHuevos?.huevosPorMapleTipo?.[tipo] ?? huevosPorMaple;

  // Los productos activos del alta, por clave y por código, y agrupados por rubro.
  const productoPorClave = useMemo(() => Object.fromEntries(productos.map((p) => [p.clave, p])), [productos]);
  const productoPorCodigo = useMemo(
    () => Object.fromEntries(productos.map((p) => [String(p.codigo).trim().toLowerCase(), p])),
    [productos]
  );
  const gruposProductos = useMemo(() => {
    const titulo = {
      pollo: "Pollo entero (precio por cajón)", trozado: "Trozado (precio por caja)",
      huevo: "Huevos", pollito: "Pollitos", alimento: "Alimento balanceado", otros: "Otros",
    };
    const porRubro = new Map();
    // Los de un rubro creado por el usuario (25/11), con su nombre.
    // Y los que se muestran con la avícola (25/11: la bolsa de trocitos en Trozado).
    const grupo = (p) => (p.rubro === "otros" && p.rubroPropioNombre ? `propio:${p.rubroPropioNombre}`
      : p.rubro === "otros" && p.rubroVista ? p.rubroVista : p.rubro);
    for (const p of productos) porRubro.set(grupo(p), [...(porRubro.get(grupo(p)) || []), p]);
    return [...porRubro].map(([rubro, items]) => ({ titulo: titulo[rubro] || rubro.replace(/^propio:/, ""), items }));
  }, [productos]);

  // Qué hay en cada depósito de la venta (por origen del producto: ver el back).
  const depositos = constantes?.depositosAlimento || [];
  const etiquetaDeposito = depositos.find((d) => d.key === deposito)?.etiqueta || "";
  // Y los de depósito, solo donde van (25/11: los de solo Producción no se venden en la Forrajería).
  const hayEnDeposito = (prod) => Boolean(prod && (constantes?.origenesPorDeposito?.[deposito] || []).includes(prod.origen)
    && (prod.origen !== "deposito" || !prod.depositos?.length || prod.depositos.includes(deposito))
    // Uso interno (11/12): no se vende.
    && !(prod.origen === "deposito" && prod.usoInterno));

  // Cada producto de cámara es UN stock (2026-11-02): el entero por especie y
  // calibre, el trozado por especie, corte y clase. Las cajas de trozado son de
  // 15 kg; si conviven tamaños, el kg de la caja es el de la primera con stock.
  const trozadoDe = (prod) =>
    (resumen?.trozadosTrigotucDetalle || []).filter(
      (t) => especieDe(t) === prod?.especie && t.tipo === prod?.tipo && (t.clase || "A") === prod?.claseTrozado && t.cajas > 0
    );
  // Al editar, si este presupuesto se llevó todas las cajas, vale la de su renglón.
  const kgCajaDe = (prod) =>
    Number(trozadoDe(prod)[0]?.kgCaja) ||
    Number(editando?.lineas.find((l) => l.productoClave === prod?.clave)?.kgCaja) || 0;

  // Lo que hay de lo que pide el renglón en el depósito de la venta. null = el
  // producto no está en ese depósito. Editando, más lo que ya tiene este presupuesto.
  const disponibleDe = (r) => {
    const hay = disponibleEnStock(r);
    return hay == null ? null : hay + propioDe(r.producto);
  };
  const disponibleEnStock = (r) => {
    const prod = productoPorClave[r.producto];
    if (!prod || !hayEnDeposito(prod)) return null;
    if (prod.rubro === "pollo")
      return (resumen?.stockTrigotuc || []).find((e) => especieDe(e) === prod.especie && e.calibre === prod.calibre)?.cajones || 0;
    if (prod.rubro === "trozado") return trozadoDe(prod).reduce((a, t) => a + t.cajas, 0);
    if (prod.origen === "huevo") {
      // El común junta varios tipos del stock (consumo, API pasado a venta,
      // descarte de inoculación): se suman en huevos y recién ahí se pasa a maples.
      const tipos = prod.tiposStock || [prod.tipo];
      const huevos = (stockHuevos?.porTipo || []).filter((h) => tipos.includes(h.tipo)).reduce((a, h) => a + h.huevos, 0);
      return Math.floor(huevos / porMapleDe(prod.tipo));
    }
    if (prod.origen === "pollito") return stockPollitos?.total || 0;
    return stockAlimento?.productos?.find((x) => x.alimento === prod.stockKey)?.porDeposito?.[deposito] || 0;
  };
  // Los renglones que salen del mismo stock se suman entre sí.
  const claveStock = (r) => r.producto;

  // Kg de un renglón de pollo, SOLO DE DATO desde el 19/11 (pedido del cliente:
  // se vende por cajón): entero 20 por cajón, trozado cajas × kg de la caja.
  const kgDe = (r) => {
    const p = productoPorClave[r.producto];
    const cant = Number(r.cantidad) || 0;
    if (p?.rubro === "pollo") return cant * kgPorCajon;
    if (p?.rubro === "trozado") return redondear(cant * kgCajaDe(p));
    return 0;
  };
  // Cantidad × precio para todo (el pollo, por cajón o caja desde el 19/11).
  const importeDe = (r) => {
    const p = productoPorClave[r.producto];
    if (!p) return 0;
    return redondear((Number(r.cantidad) || 0) * (Number(r.precio) || 0));
  };
  // Flete (2026-12-08): bolsas = las que lleva (los productos que se venden por
  // bolsa) y el valor por bolsa, de la lista de Forratuc elegida; los dos se
  // corrigen a mano. Primero se propone el último tramo que se le cobró.
  const tramosFlete = constantes?.tramosFlete || [];
  const bolsasQueLleva = renglones.reduce(
    (a, r) => a + (productoPorClave[r.producto]?.unidadVenta === "bolsa" ? Number(r.cantidad) || 0 : 0), 0);
  const precioFleteLista = (tramo) => {
    const v = listas.find((l) => l._id === listaId)?.preciosResueltos?.[tramo];
    return v == null ? "" : String(v);
  };
  const fleteBolsas = flete.bolsasTocadas ? flete.bolsas : String(bolsasQueLleva || "");
  const fletePrecio = flete.precioTocado ? flete.precio : precioFleteLista(flete.tramo);
  const fleteImporte = flete.activo ? redondear((Number(fleteBolsas) || 0) * (Number(fletePrecio) || 0)) : 0;
  const total = redondear(renglones.reduce((a, r) => a + importeDe(r), 0) + fleteImporte);

  const mediosPago = constantes?.mediosPago || [];
  const formasPago = constantes?.formasPago || [];
  const opcionesImpresion = {
    medios: mediosPago,
    validezDias: constantes?.validezDias,
    depositosAlimento: constantes?.depositosAlimento,
  };

  // En cuenta corriente se muestra cuánto debe ya el cliente.
  useEffect(() => {
    setSaldoCliente(null);
    if (formaPago !== "cuenta_corriente" || modoCliente !== "padron" || !clienteId) return;
    let vigente = true;
    obtenerCuentaClienteForratuc(clienteId)
      .then((c) => vigente && setSaldoCliente({
        saldo: c.saldo, tope: c.tope ?? null,
        // Mora (2026-12-04): lo vencido hace más de 7 días bloquea la cuenta corriente.
        enMora: (c.pendientes || []).filter((p) => p.diasAtraso != null && p.diasAtraso > 7),
      }))
      .catch(() => {});
    return () => { vigente = false; };
  }, [formaPago, modoCliente, clienteId]);

  // Lo que ya debe, sin lo que este mismo presupuesto suma si se está editando.
  const deudaCliente = saldoCliente == null
    ? null
    : saldoCliente.saldo -
      (editando?.condicionPago === "cuenta_corriente" && String(editando.cliente?._id || editando.cliente) === String(clienteId) ? editando.total : 0);
  const superaTope = formaPago === "cuenta_corriente" && saldoCliente?.tope != null && redondear(deudaCliente + total) > saldoCliente.tope;

  const elegirFormaPago = (f) => {
    const contado = ["efectivo", "mercado_pago"];
    if (contado.includes(f) && contado.includes(formaPago) && f !== formaPago) {
      setFormaPago("combinado");
      setImporteEfectivo("");
      setImporteMP("");
      return;
    }
    if (formaPago === "combinado" && contado.includes(f)) {
      setFormaPago(contado.find((x) => x !== f));
      return;
    }
    setFormaPago(f);
    // Al consumidor final no se le fía.
    if (f === "cuenta_corriente") setModoCliente("padron");
  };

  // Lista del cliente (2026-11-26, decisión del usuario): en su PRIMERA venta se
  // pide elegirla y queda guardada en el cliente; en las siguientes se propone
  // sola (y se puede cambiar en esa venta). Un cliente consumidor final del padrón
  // compra solo al contado.
  const clienteElegido = clientes.find((c) => String(c._id) === String(clienteId)) || null;
  const clienteSinCuenta = modoCliente === "padron" && esConsumidorFinal(clienteElegido);
  const otrasRazones = modoCliente === "padron" ? clienteElegido?.razonesSociales || [] : [];
  const elegirCliente = async (id) => {
    setClienteId(id);
    setRazonSocial("");
    const c = clientes.find((x) => String(x._id) === String(id));
    if (!c) return;
    if (esConsumidorFinal(c) && formaPago === "cuenta_corriente") {
      setFormaPago("efectivo");
      Swal.fire({ toast: true, position: "top-end", timer: 3500, showConfirmButton: false, icon: "info",
        title: `${c.razonSocial} es consumidor final: compra al contado.` });
    }
    if (editando || !listas.length) return;
    const suya = c.listaPrecioForratuc && listas.find((l) => l._id === String(c.listaPrecioForratuc));
    if (suya) {
      setListaId(suya._id);
      setListaTocada(true);
      return;
    }
    const { value, isConfirmed } = await Swal.fire({
      title: "Lista de precios del cliente",
      html: `Es la primera venta de <strong>${escapeHtml(c.razonSocial)}</strong>: elegí su lista de precios. Queda guardada para las próximas ventas.`,
      input: "select",
      inputOptions: Object.fromEntries(listas.map((l) => [l._id, `${l.nombre}${l.tipo === "descuento" ? ` (${fmt(l.porcentaje)}% menos)` : ""}`])),
      inputValue: listaId || listaPorDefecto?._id || "",
      showCancelButton: true,
      confirmButtonText: "Guardar",
      cancelButtonText: "Ahora no",
    });
    if (!isConfirmed || !value) return;
    try {
      await asignarListaClienteForratuc(c._id, value);
      setClientes((prev) => prev.map((x) => (String(x._id) === String(c._id) ? { ...x, listaPrecioForratuc: value } : x)));
      setListaId(value);
      setListaTocada(true);
    } catch (err) {
      Swal.fire("Error", err.message || "No se pudo guardar la lista del cliente.", "error");
    }
  };

  // Arranca en el "Precio de lista" (la por defecto) o en la del cliente.
  const listaPorDefecto = listas.find((l) => l.porDefecto) || null;
  useEffect(() => {
    if (!listaTocada) setListaId(listaPorDefecto?._id || "");
  }, [listaPorDefecto, listaTocada]);
  const lista = listas.find((l) => l._id === listaId) || null;
  // La de la Avícola: la del cliente del padrón o la principal.
  const listaAvicola =
    (clienteElegido?.listaPrecioAvicola && listasAvicola.find((l) => l._id === String(clienteElegido.listaPrecioAvicola))) ||
    listasAvicola.find((l) => l.porDefecto) || null;
  const precioDeLista = (clave) => {
    const deLaAvicola = productoPorClave[clave]?.empresa === "avicola";
    const p = clave ? (deLaAvicola ? listaAvicola : lista)?.preciosResueltos?.[clave] : undefined;
    return p == null ? "" : String(p);
  };
  // Al cambiar de lista se re-proponen los precios que no se tocaron a mano.
  useEffect(() => {
    setRenglones((prev) =>
      prev.map((r) => (r.producto && !r.precioTocado ? { ...r, precio: precioDeLista(r.producto) } : r))
    );
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [listaId, listas, listaAvicola?._id]);

  const setRenglon = (id, cambios) =>
    setRenglones((prev) => prev.map((r) => (r.id === id ? { ...r, ...cambios } : r)));
  // Elegir el producto (por nombre o por código): arranca en su lugar por
  // defecto.
  const elegirProducto = (id, clave, codigoTipeado) => {
    const prod = productoPorClave[clave];
    setRenglon(id, {
      producto: clave,
      codigo: codigoTipeado ?? prod?.codigo ?? "",
      precio: precioDeLista(clave), precioTocado: false,
    });
  };
  const tipearCodigo = (id, texto) => {
    const prod = productoPorCodigo[texto.trim().toLowerCase()];
    if (prod) elegirProducto(id, prod.clave, texto);
    else setRenglon(id, { codigo: texto, producto: "" });
  };
  const quitarRenglon = (id) =>
    setRenglones((prev) => (prev.length === 1 ? [renglonVacio()] : prev.filter((r) => r.id !== id)));

  // Carga con el teclado (2026-11-18, pedido del cliente: "que el pase a la
  // línea siguiente sea automático, sin usar el mouse"). Enter pasa al campo
  // siguiente del renglón: código → cantidad → precio; con
  // un código que no existe, al desplegable del producto. Enter en el precio del
  // último renglón agrega uno nuevo y se para en su código. Cada campo se marca
  // con data-fila (id del renglón) y data-campo.
  const [focoPendiente, setFocoPendiente] = useState(null); // { id, campo }
  useEffect(() => {
    if (!focoPendiente) return;
    const el = document.querySelector(`[data-fila="${focoPendiente.id}"][data-campo="${focoPendiente.campo}"]`);
    if (el && !el.disabled) {
      el.focus();
      if (el.tagName === "INPUT") el.select();
    }
    setFocoPendiente(null);
  }, [focoPendiente, renglones]);

  // Todo el presupuesto con el teclado (2026-11-18, pedido del cliente: "que
  // todo avance con Enter como en las líneas de productos"). Al abrir, el
  // cursor arranca en el Depósito (con las flechas se elige) y Enter recorre:
  // Depósito → Fecha → Cliente → Lista → renglones (ver alEnterEnRenglon; Enter
  // con el código vacío da por terminados los productos) → Forma de pago (las
  // flechas cambian el botón) → importes / n° de operación si corresponden →
  // Observaciones (Shift+Enter, otra línea) → Emitir, donde Enter emite.
  // Cada paso se marca con data-nav.
  const enfocar = (nav) => {
    const el =
      document.querySelector(`[data-nav="${nav}"][data-elegida="true"]`) ||
      document.querySelector(`[data-nav="${nav}"]`);
    const campo = el && (el.matches("input, select, textarea, button") ? el : el.querySelector("input, select, textarea, button"));
    if (!campo || campo.disabled) return false;
    campo.focus();
    if (campo.tagName === "INPUT" && campo.type !== "date") campo.select();
    return true;
  };
  const irARenglones = () => {
    const r = renglones.find((x) => !x.producto) || renglones[0];
    if (r) setFocoPendiente({ id: r.id, campo: "codigo" });
  };
  const SIGUIENTE = {
    deposito: () => deposito && (enfocar("fecha") || enfocar("cliente")),
    fecha: () => enfocar("cliente"),
    cliente: () => enfocar("lista"),
    lista: irARenglones,
    forma: () =>
      formaPago === "combinado" ? enfocar("importeEfectivo")
        : formaPago === "mercado_pago" ? enfocar("operacionMP")
        : enfocar("observaciones"),
    importeEfectivo: () => enfocar("importeMP"),
    importeMP: () => enfocar("operacionMP"),
    operacionMP: () => enfocar("observaciones"),
    observaciones: () => enfocar("emitir"),
  };
  // En la forma de pago, las flechas eligen UNA (como tocar el botón solo);
  // la barra espaciadora toca el botón (así se combinan efectivo y Mercado Pago).
  const flechaEnFormaPago = (e) => {
    const botones = [...document.querySelectorAll('[data-nav="forma"]:not(:disabled)')];
    const i = botones.indexOf(e.target);
    if (i < 0) return;
    e.preventDefault();
    const adelante = e.key === "ArrowRight" || e.key === "ArrowDown";
    const sig = botones[(i + (adelante ? 1 : botones.length - 1)) % botones.length];
    setFormaPago(sig.dataset.forma);
    if (sig.dataset.forma === "cuenta_corriente") setModoCliente("padron");
    sig.focus();
  };
  const alTeclaEnForm = (e) => {
    // Los renglones y el buscador de clientes manejan su propio Enter.
    if (e.defaultPrevented) return;
    const nav = e.target.closest?.("[data-nav]")?.dataset.nav;
    if (!nav) return;
    if (nav === "forma" && ["ArrowRight", "ArrowLeft", "ArrowDown", "ArrowUp"].includes(e.key)) return flechaEnFormaPago(e);
    if (e.key !== "Enter" || e.shiftKey || nav === "emitir") return;
    e.preventDefault();
    SIGUIENTE[nav]?.();
  };
  // Al abrir (nuevo o editar), al Depósito.
  useEffect(() => {
    if (nuevoAbierto && !loading) setTimeout(() => enfocar("deposito"), 0);
  }, [nuevoAbierto, loading]);

  const alEnterEnRenglon = (e) => {
    if (e.key !== "Enter" || e.shiftKey) return;
    const campo = e.target.dataset?.campo;
    if (!campo) return;
    // Que el Enter no emita el presupuesto (el form lo haría).
    e.preventDefault();
    const id = Number(e.target.dataset.fila);
    const i = renglones.findIndex((r) => r.id === id);
    if (i < 0) return;
    const r = renglones[i];
    const p = productoPorClave[r.producto];
    const ir = (campoSig, idSig = id) => setFocoPendiente({ id: idSig, campo: campoSig });
    // Con el código vacío, los productos están: a la forma de pago.
    if (campo === "codigo" && !p && !r.codigo.trim()) {
      if (renglones.some((x) => x.producto)) enfocar("forma");
      return;
    }
    if (campo === "codigo") return ir(p ? "cantidad" : "producto");
    if (campo === "producto") return p ? ir("cantidad") : undefined;
    if (campo === "cantidad") return ir("precio");
    if (campo === "precio") {
      if (!p) return;
      const sig = renglones[i + 1];
      if (sig) return ir("codigo", sig.id);
      const nuevo = renglonVacio();
      setRenglones((prev) => [...prev, nuevo]);
      return ir("codigo", nuevo.id);
    }
  };

  // Lo pedido de un mismo stock entre todos los renglones, contra lo que hay.
  const pedidoPorStock = renglones.reduce((acc, r) => {
    if (r.producto) acc[claveStock(r)] = (acc[claveStock(r)] || 0) + (Number(r.cantidad) || 0);
    return acc;
  }, {});
  const pasaDeLoQueHay = (r) => r.producto && (pedidoPorStock[claveStock(r)] || 0) > (disponibleDe(r) ?? 0);
  // Nada pasa de lo que hay (19/11; del 10/11 al 19/11 el alimento podía quedar en negativo).
  const excedido = pasaDeLoQueHay;

  const limpiar = () => {
    setFecha(obtenerFechaHoy());
    setClienteId("");
    setClienteNombre("");
    setRazonSocial("");
    setRenglones([renglonVacio()]);
    setObservaciones("");
    setFormaPago("efectivo");
    setImporteEfectivo("");
    setImporteMP("");
    setOperacionMP("");
    setPagoQr(null);
    setListaTocada(false);
    setFlete(fleteVacio);
  };

  const emitir = async (e) => {
    e.preventDefault();
    // Editando, la fecha es la del presupuesto (no se cambia).
    if (!editando && fecha < obtenerFechaHoy())
      return Swal.fire("Fecha anterior a hoy", "El presupuesto no puede llevar una fecha anterior a hoy.", "warning");
    if (modoCliente === "padron" && !clienteId)
      return Swal.fire("Falta el cliente", "Elegí un cliente del padrón, o pasá a consumidor final.", "warning");
    if (modoCliente === "final" && !clienteNombre.trim())
      return Swal.fire("Falta el cliente", "Escribí el nombre de quien compra.", "warning");
    if (otrasRazones.length > 0 && !razonSocial)
      return Swal.fire("¿A nombre de quién?", `${clienteElegido.razonSocial} tiene otras razones sociales: elegí a cuál se emite el presupuesto.`, "warning");

    if (!deposito) return Swal.fire("Falta el depósito", "Elegí de qué depósito sale la venta.", "warning");
    const usados = renglones.filter((r) => r.producto || r.codigo.trim());
    if (usados.length === 0) return Swal.fire("Sin renglones", "Agregá al menos un producto.", "warning");

    for (const [i, r] of usados.entries()) {
      const p = productoPorClave[r.producto];
      const n = `Renglón ${i + 1}`;
      if (!p) return Swal.fire("Producto", `${n}: no hay un producto con el código "${r.codigo}".`, "warning");
      if (!hayEnDeposito(p))
        return Swal.fire("No está en este depósito", `${n}: ${p.nombre} no está en el ${etiquetaDeposito}. Si se lleva de los dos depósitos, hacé dos presupuestos.`, "warning");
      if (p.rubro === "trozado" && !kgCajaDe(p))
        return Swal.fire("Sin stock", `${n}: no hay ${p.nombre} en la cámara.`, "warning");
      if (!(Number(r.cantidad) > 0)) return Swal.fire("Falta la cantidad", `${n}: ${p.nombre}.`, "warning");
      if (r.precio === "" || Number(r.precio) < 0) return Swal.fire("Falta el precio", `${n}: ${p.nombre}.`, "warning");
      if (excedido(r))
        return Swal.fire("Stock insuficiente", `${p.nombre}: hay ${fmt(disponibleDe(r))} ${unidadCantidad(p)}.`, "error");
    }

    if (flete.activo) {
      if (!flete.tramo) return Swal.fire("Flete", "Elegí el tramo del flete.", "warning");
      if (!(Number(fleteBolsas) > 0) || !Number.isInteger(Number(fleteBolsas)))
        return Swal.fire("Flete", "Poné cuántas bolsas lleva (número entero).", "warning");
      if (fletePrecio === "" || !(Number(fletePrecio) >= 0))
        return Swal.fire("Flete", "Poné el valor del flete por bolsa (no está en la lista elegida).", "warning");
    }

    if (pagoQr) {
      const conMp = formaPago === "mercado_pago" ? total : formaPago === "combinado" ? Number(importeMP) || 0 : 0;
      if (!conMp)
        return Swal.fire("Cobro con QR", `Hay un cobro con QR ya pagado de ${pesos(pagoQr.montoPagado ?? pagoQr.importe)}: la forma de pago tiene que ser Mercado Pago.`, "warning");
      if (Math.abs(conMp - (pagoQr.montoPagado ?? pagoQr.importe)) > 0.005)
        return Swal.fire("Cobro con QR", `Se cobró ${pesos(pagoQr.montoPagado ?? pagoQr.importe)} con QR y el presupuesto cobra ${pesos(conMp)} con Mercado Pago.`, "warning");
    }
    if (formaPago === "cuenta_corriente" && modoCliente !== "padron")
      return Swal.fire("Cuenta corriente", "La cuenta corriente es solo para clientes del padrón.", "warning");
    if (formaPago === "cuenta_corriente" && clienteSinCuenta)
      return Swal.fire("Cuenta corriente", `${clienteElegido.razonSocial} es consumidor final: compra al contado.`, "warning");
    // El tope y la mora los controla el back (2026-12-04): bloqueado, se emite
    // solo con autorización del superadmin (manejarAutorizacion, más abajo).
    if (formaPago === "combinado") {
      if (!(Number(importeEfectivo) > 0) || !(Number(importeMP) > 0))
        return Swal.fire("Pago combinado", "Poné cuánto paga en efectivo y cuánto por Mercado Pago.", "warning");
      if (redondear(Number(importeEfectivo) + Number(importeMP)) !== total)
        return Swal.fire("Pago combinado", `Efectivo + Mercado Pago tienen que sumar ${pesos(total)}.`, "warning");
    }

    const lineas = usados.map((r) => {
      const p = productoPorClave[r.producto];
      const linea = { producto: p.clave, cantidad: Number(r.cantidad), precioUnitario: Number(r.precio) };
      if (p.rubro === "trozado") linea.kgCaja = kgCajaDe(p);
      return linea;
    });
    // El flete va en un renglón aparte, debajo de la mercadería.
    if (flete.activo)
      lineas.push({ clase: "flete", producto: flete.tramo, cantidad: Number(fleteBolsas), precioUnitario: Number(fletePrecio) });
    const hayAvicola = usados.some((r) => productoPorClave[r.producto]?.empresa === "avicola");

    const datos = {
      fecha,
      ...(modoCliente === "padron"
        ? { cliente: clienteId, razonSocial: razonSocial && razonSocial !== "principal" ? razonSocial : null }
        : { clienteNombre: clienteNombre.trim() }),
      deposito,
      lineas,
      ...(formaPago === "combinado"
        ? {
            condicionPago: "contado",
            pagos: [
              { medio: "efectivo", importe: Number(importeEfectivo) },
              { medio: "mercado_pago", importe: Number(importeMP), operacion: operacionMP.trim() || undefined },
            ],
          }
        : {
            formaPago,
            operacion: formaPago === "mercado_pago" ? operacionMP.trim() || undefined : undefined,
          }),
      listaPrecio: listaId || undefined,
      listaPrecioAvicola: hayAvicola ? listaAvicola?._id : undefined,
      pagoQr: pagoQr?._id || undefined,
      observaciones: observaciones.trim() || undefined,
    };
    if (editando) return guardarEdicion(datos);

    return enviarPresupuesto(datos);
  };

  // Emitir de verdad. Si el cliente está bloqueado (mora o tope), el superadmin
  // confirma y se reintenta con `autorizar`; los demás piden la autorización.
  const enviarPresupuesto = async (datos) => {
    setSaving(true);
    try {
      const presupuesto = await crearPresupuestoForratuc(datos);
      limpiar();
      setNuevoAbierto(false);
      cargar();
      cargarLista();
      // Se imprime apenas se emite: es el papel con el que el cliente retira.
      imprimirPresupuestoForratuc(presupuesto, opcionesImpresion);
      Swal.fire({
        icon: "success",
        title: `Presupuesto ${presupuesto.numero}`,
        html: `Total ${pesos(presupuesto.total)}.<br/><span class="text-muted">Se abrió la impresión (original y duplicado).</span>`,
        timer: 3500,
        showConfirmButton: false,
      });
    } catch (err) {
      setSaving(false);
      if (err.codigo === "lista_avicola_cambio") return actualizarListaAvicolaCliente(datos.cliente, err);
      if (await manejarAutorizacion(err, (extra) => enviarPresupuesto({ ...datos, ...extra }), {
        // Lo cargado queda guardado en el pedido y se emite al aceptarlo (2026-12-28).
        presupuesto: datos,
        alPedir: () => { limpiar(); setNuevoAbierto(false); setRecargarAut((n) => n + 1); },
      })) return;
      Swal.fire("Error", err.message || "No se pudo emitir el presupuesto.", "error");
    } finally {
      setSaving(false);
    }
  };

  // La lista de la Avícola del cliente cambió desde que se abrió la pantalla
  // (2026-12-18): el back no emitió y mandó la vigente. Se le pone al cliente
  // (null = la principal) y el efecto de arriba re-propone los precios de lo
  // avícola no tocados a mano. Si la vigente es nueva, se releen las listas.
  const actualizarListaAvicolaCliente = async (idCliente, err) => {
    const vigente = err.listaPrecioAvicola;
    if (vigente && !listasAvicola.some((l) => l._id === vigente._id)) {
      try {
        const l = await obtenerListasPreciosAvicola();
        if (Array.isArray(l)) setListasAvicola(l);
      } catch { /* si falla, queda la principal y el back vuelve a avisar */ }
    }
    setClientes((prev) => prev.map((x) => (String(x._id) === String(idCliente)
      ? { ...x, listaPrecioAvicola: vigente?.delCliente ? vigente._id : null }
      : x)));
    Swal.fire("Precios actualizados", err.message, "warning");
  };

  // El superadmin guarda y reimprime; los demás mandan el pedido con un motivo.
  const guardarEdicion = async (datos) => {
    let motivo;
    if (!esSuperadmin) {
      const r = await Swal.fire({
        title: `Pedir autorización — ${escapeHtml(editando.numero)}`,
        html: "Los cambios <strong>no se aplican</strong> hasta que el superadmin los acepte. Le llega una notificación.",
        input: "text",
        inputPlaceholder: "Por qué hay que editarlo",
        inputValidator: (v) => (!v?.trim() ? "Escribí el motivo." : undefined),
        showCancelButton: true,
        confirmButtonText: "Pedir autorización",
        cancelButtonText: "Volver",
      });
      if (!r.isConfirmed) return;
      motivo = r.value.trim();
    }
    setSaving(true);
    try {
      const res = await editarPresupuestoForratuc(editando._id, { ...datos, motivo });
      setNuevoAbierto(false);
      setEditando(null);
      limpiar();
      cargar();
      cargarLista();
      cargarSolicitudes();
      if (res.aplicado) {
        imprimirPresupuestoForratuc(res.presupuesto, opcionesImpresion);
        Swal.fire({
          icon: "success",
          title: `Presupuesto ${res.presupuesto.numero} editado`,
          html: `Total ${pesos(res.presupuesto.total)}.<br/><span class="text-muted">Se abrió la impresión con los cambios.</span>`,
          timer: 3500,
          showConfirmButton: false,
        });
      } else {
        Swal.fire("Pedido enviado", "Cuando el superadmin lo acepte se aplican los cambios. Lo ves arriba, en tus pedidos.", "success");
      }
    } catch (err) {
      Swal.fire("Error", err.message || "No se pudo editar el presupuesto.", "error");
    } finally {
      setSaving(false);
    }
  };

  const aprobarSolicitud = async (s) => {
    const { isConfirmed } = await Swal.fire({
      title: `¿Aceptar la edición de ${escapeHtml(s.numero)}?`,
      html: `Se devuelve el stock de antes y se descuenta el nuevo.<br/>Total ${pesos(s.antes?.total)} → <strong>${pesos(s.propuesta?.total)}</strong>.`,
      icon: "question",
      showCancelButton: true,
      confirmButtonText: "Aceptar y aplicar",
      confirmButtonColor: "#198754",
      cancelButtonText: "Volver",
    });
    if (!isConfirmed) return;
    try {
      const { presupuesto } = await resolverSolicitudEdicionForratuc(s._id, "aprobar");
      cargar();
      cargarLista();
      cargarSolicitudes();
      const { isConfirmed: imprimir } = await Swal.fire({
        icon: "success",
        title: `Presupuesto ${presupuesto.numero} editado`,
        text: "¿Lo imprimís con los cambios?",
        showCancelButton: true,
        confirmButtonText: "Imprimir",
        cancelButtonText: "No",
      });
      if (imprimir) imprimirPresupuestoForratuc(presupuesto, opcionesImpresion);
    } catch (err) {
      // Lo más común: el stock de hoy no alcanza. El pedido sigue esperando.
      Swal.fire("No se pudo aplicar", `${err.message || "Error"} El pedido sigue esperando: podés rechazarlo.`, "error");
    }
  };

  const rechazarSolicitud = async (s) => {
    const { value, isConfirmed } = await Swal.fire({
      title: `¿Rechazar la edición de ${escapeHtml(s.numero)}?`,
      input: "text",
      inputPlaceholder: "Motivo (opcional, lo ve quien lo pidió)",
      showCancelButton: true,
      confirmButtonText: "Rechazar",
      confirmButtonColor: "#dc3545",
      cancelButtonText: "Volver",
    });
    if (!isConfirmed) return;
    try {
      await resolverSolicitudEdicionForratuc(s._id, "rechazar", { motivo: value?.trim() || undefined });
      cargarSolicitudes();
    } catch (err) {
      Swal.fire("Error", err.message || "No se pudo rechazar.", "error");
    }
  };

  const cancelarSolicitud = async (s) => {
    const { isConfirmed } = await Swal.fire({
      title: `¿Cancelar el pedido de ${escapeHtml(s.numero)}?`,
      showCancelButton: true,
      confirmButtonText: "Sí, cancelar",
      cancelButtonText: "Volver",
    });
    if (!isConfirmed) return;
    try {
      await resolverSolicitudEdicionForratuc(s._id, "cancelar");
      cargarSolicitudes();
    } catch (err) {
      Swal.fire("Error", err.message || "No se pudo cancelar.", "error");
    }
  };

  const anular = async (p) => {
    // Cobrado con QR (02/12): el superadmin puede devolver también el pago en Mercado Pago.
    const qrPagado = p.pagoQr?.estado === "pagado";
    const qrMonto = qrPagado ? pesos(p.pagoQr.montoPagado ?? p.pagoQr.importe) : "";
    let devolverQr = false;
    const { value: motivo, isConfirmed } = await Swal.fire({
      title: `¿Anular el presupuesto ${escapeHtml(p.numero)}?`,
      html:
        (p.movimiento
          ? "Se <strong>devuelve el stock</strong> de lo que salió (pollo, huevo, pollitos, alimento)."
          : "No tocó stock: solo queda anulado.") +
        (p.condicionPago === "cuenta_corriente" ? "<br/>Sale de la <strong>cuenta corriente</strong> del cliente." : "") +
        (qrPagado && esSuperadmin
          ? `<div class="form-check text-start mt-3 mx-auto" style="max-width:340px">
               <input class="form-check-input" type="checkbox" id="devolverQr" checked>
               <label class="form-check-label" for="devolverQr">Devolver también el pago en <strong>Mercado Pago</strong> (${qrMonto})</label>
             </div>`
          : "") +
        (qrPagado && !esSuperadmin
          ? `<div class="small text-muted mt-2">Se cobró ${qrMonto} con QR: la plata <strong>no</strong> se devuelve sola, hay que hacerlo en Mercado Pago.</div>`
          : "") +
        (p.pagoQr?.estado === "devuelto" ? `<div class="small text-muted mt-2">El pago con QR ya se devolvió en Mercado Pago.</div>` : ""),
      input: "text",
      inputPlaceholder: "Por qué se anula",
      inputValidator: (v) => (!v?.trim() ? "Escribí el motivo." : undefined),
      preConfirm: (v) => {
        devolverQr = !!document.getElementById("devolverQr")?.checked;
        return v;
      },
      showCancelButton: true,
      confirmButtonText: "Sí, anular",
      confirmButtonColor: "#dc3545",
      cancelButtonText: "Cancelar",
    });
    if (!isConfirmed) return;
    try {
      await anularPresupuestoForratuc(p._id, motivo.trim(), devolverQr);
      await Swal.fire({
        icon: "success",
        title: devolverQr ? "Anulado y pago devuelto" : "Anulado",
        text: devolverQr ? `Mercado Pago le devuelve ${qrMonto} al cliente.` : undefined,
        timer: devolverQr ? 2500 : 1400,
        showConfirmButton: false,
      });
      cargarLista();
      cargarSolicitudes(); // un pedido de edición que esperaba queda cancelado
      cargar();
    } catch (err) {
      Swal.fire("Error", err.message || "No se pudo anular.", "error");
    }
  };

  const sinTildes = (t) => String(t || "").toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "").trim();
  const nombresClientes = [...new Set(presupuestos.map((p) => p.clienteNombre).filter(Boolean))].sort((a, b) => a.localeCompare(b));
  const presupuestosFiltrados = filtroCliente.trim()
    ? presupuestos.filter((p) => sinTildes(p.clienteNombre).includes(sinTildes(filtroCliente)))
    : presupuestos;
  const emitidos = presupuestosFiltrados.filter((p) => p.estado === "emitido");
  const totalEmitidos = emitidos.reduce((a, p) => a + p.total, 0);

  return (
    <Layout>
      <div className="container-fluid">
        <div className="d-flex flex-wrap align-items-center gap-2 mb-4">
          <button className="btn btn-outline-secondary btn-sm" onClick={() => navigate("/forratuc")}>
            <i className="bi bi-arrow-left"></i>
          </button>
          <h1 className="h3 mb-0">
            <i className="bi bi-receipt me-2 text-secondary"></i>
            Presupuestos
          </h1>
          <button className="btn btn-primary ms-auto" onClick={abrirNuevo}>
            <i className="bi bi-plus-lg me-1"></i>Nuevo presupuesto
          </button>
        </div>

        {cajaAbierta === false && (
          <div className="alert alert-warning d-flex flex-wrap align-items-center gap-2 py-2">
            <i className="bi bi-lock"></i>
            <span>Tu caja está cerrada: para emitir presupuestos de contado tenés que abrirla (en cuenta corriente no hace falta).</span>
            <button className="btn btn-sm btn-warning ms-auto" onClick={() => navigate("/forratuc/caja")}>
              <i className="bi bi-unlock me-1"></i>Abrir caja
            </button>
          </div>
        )}

        {qrAbierto && (
          <CobroQrModal
            importe={formaPago === "combinado" ? Number(importeMP) || 0 : total}
            descripcion="Compra en Forratuc"
            onPagado={(c) => { setPagoQr(c); setOperacionMP(c.paymentId || ""); setQrAbierto(false); }}
            onCerrar={() => setQrAbierto(false)}
          />
        )}

        {/* ══════════ PEDIDOS DE EDICIÓN (2026-11-12) ══════════ */}
        <AutorizacionesForratuc tipo="venta_bloqueada" recargar={recargarAut}
          onEmitido={() => { cargar(); cargarLista(); }}
          onImprimir={async (id) => {
            try {
              imprimirPresupuestoForratuc(await obtenerPresupuestoForratuc(id), opcionesImpresion);
            } catch (err) {
              Swal.fire("Error", err.message || "No se pudo imprimir.", "error");
            }
          }} />
        <SolicitudesEdicionPresupuesto solicitudes={solicitudes} esSuperadmin={esSuperadmin}
          mediosPago={constantes?.mediosHistoricos || mediosPago} depositos={depositos}
          onAprobar={aprobarSolicitud} onRechazar={rechazarSolicitud} onCancelar={cancelarSolicitud} />

        {/* ══════════ NUEVO / EDITAR (modal) ══════════ */}
        {/* Sin modal-dialog-scrollable: le cortaría el desplegable al BuscadorCliente;
            el que scrollea es el .modal entero. */}
        {nuevoAbierto && (
          <>
          <div className="modal d-block" tabIndex="-1" role="dialog">
            <div className="modal-dialog modal-xl" role="document">
              <div className="modal-content">
                <div className="modal-header">
                  <h5 className="modal-title">
                    {editando
                      ? <><i className="bi bi-pencil-square me-2"></i>Editar presupuesto {editando.numero}</>
                      : <><i className="bi bi-plus-circle me-2"></i>Nuevo presupuesto</>}
                  </h5>
                  <button type="button" className="btn-close" onClick={cerrarModal} disabled={saving}
                    title={editando ? "Cerrar sin cambios" : "Cerrar (lo cargado queda para cuando lo vuelvas a abrir)"}></button>
                </div>
                <div className="modal-body bg-light">
          {editando && (
            <div className={`alert ${esSuperadmin ? "alert-info" : "alert-warning"} py-2 small`}>
              <i className="bi bi-info-circle me-1"></i>
              {esSuperadmin
                ? "Al guardar se devuelve el stock de antes y se descuenta el nuevo. El número y la fecha no cambian."
                : "Los cambios no se aplican hasta que el superadmin los acepte: al guardar le llega el pedido con lo que cambia."}
            </div>
          )}
          {loading ? (
          <div className="text-center p-4"><div className="spinner-border text-primary" role="status"></div></div>
        ) : (
          <form onSubmit={emitir} onKeyDown={alTeclaEnForm}>
            <div className="card border-0 shadow-sm mb-3">
              <div className="card-body">
                <div className="row g-3">
                  <div className="col-12 col-sm-6 col-lg-3">
                    <label className="form-label fw-semibold small mb-1">Depósito</label>
                    <select className={`form-select ${deposito ? "" : "border-primary"}`} value={deposito} data-nav="deposito"
                      onChange={(e) => setDeposito(e.target.value)}>
                      <option value="">Elegí de dónde sale…</option>
                      {depositos.map((d) => <option key={d.key} value={d.key}>{d.etiqueta}</option>)}
                    </select>
                  </div>
                  <div className="col-12 col-sm-6 col-lg-2">
                    <label className="form-label fw-semibold small mb-1">Fecha</label>
                    {/* No se emite con fecha anterior a hoy (2026-11-02); el back lo controla igual. */}
                    <input type="date" className="form-control" value={fecha} min={editando ? undefined : obtenerFechaHoy()} data-nav="fecha"
                      disabled={!!editando} title={editando ? "La fecha del presupuesto no se edita" : undefined}
                      onChange={(e) => setFecha(e.target.value)} required />
                  </div>
                  <div className="col-12 col-sm-8 col-lg-4">
                    <div className="d-flex justify-content-between align-items-end mb-1">
                      <label className="form-label fw-semibold small mb-0">Cliente</label>
                      <div className="btn-group btn-group-sm">
                        <button type="button" className={`btn ${modoCliente === "padron" ? "btn-dark" : "btn-outline-secondary"}`} onClick={() => setModoCliente("padron")}>
                          Del padrón
                        </button>
                        <button type="button" className={`btn ${modoCliente === "final" ? "btn-dark" : "btn-outline-secondary"}`} onClick={() => setModoCliente("final")}
                          disabled={formaPago === "cuenta_corriente"} title={formaPago === "cuenta_corriente" ? "Al consumidor final no se le fía" : undefined}>
                          Consumidor final
                        </button>
                      </div>
                    </div>
                    <div data-nav="cliente">
                      {modoCliente === "padron" ? (
                        <BuscadorCliente clientes={clientes} value={clienteId} onChange={elegirCliente} placeholder="Buscá por nombre, CUIT o teléfono..."
                          alEnter={() => setTimeout(() => enfocar("lista"), 0)} />
                      ) : (
                        <input className="form-control" placeholder="Nombre de quien compra" value={clienteNombre} onChange={(e) => setClienteNombre(e.target.value)} />
                      )}
                    </div>
                    {otrasRazones.length > 0 && (
                      <div className="mt-2">
                        <label className="form-label small fw-semibold mb-1 text-primary">
                          <i className="bi bi-building me-1"></i>¿A nombre de quién sale el presupuesto?
                        </label>
                        <select className={`form-select form-select-sm ${razonSocial ? "" : "border-warning"}`} value={razonSocial}
                          onChange={(e) => setRazonSocial(e.target.value)}>
                          <option value="">— Elegí la razón social —</option>
                          <option value="principal">{clienteElegido.razonSocial}{clienteElegido.cuit ? ` · CUIT ${clienteElegido.cuit}` : ""}</option>
                          {otrasRazones.map((r) => (
                            <option key={r._id} value={r._id}>{r.razonSocial}{r.cuit ? ` · CUIT ${r.cuit}` : ""}</option>
                          ))}
                        </select>
                        <div className="form-text mt-0">La cuenta corriente es la de {clienteElegido.razonSocial}: solo cambia el nombre en el papel.</div>
                      </div>
                    )}
                  </div>
                  <div className="col-12 col-sm-4 col-lg-3">
                    <label className="form-label fw-semibold small mb-1">Lista de precios</label>
                    <select className="form-select" value={listaId} data-nav="lista"
                      onChange={(e) => { setListaId(e.target.value); setListaTocada(true); }}>
                      <option value="">Sin lista (precios a mano)</option>
                      {listas.map((l) => (
                        <option key={l._id} value={l._id}>
                          {l.nombre}{l.tipo === "descuento" ? ` (${fmt(l.porcentaje)}% menos)` : ""}{l.porDefecto ? " — por defecto" : ""}
                        </option>
                      ))}
                    </select>
                    {listas.length === 0 && (
                      <div className="form-text">Todavía no hay listas: se arman en <em>Listas de precios</em>.</div>
                    )}
                    {listaAvicola && (
                      <div className="form-text" title="Lo avícola toma el precio de las listas de la Avícola: la del cliente o la principal.">
                        Pollo, huevo y pollitos: <strong>{listaAvicola.nombre}</strong> (Avícola)
                      </div>
                    )}
                  </div>
                </div>
              </div>
            </div>

            <div className="card border-0 shadow-sm mb-3">
              <div className="card-body">
                <div className="table-responsive">
                  <table className="table table-sm align-middle mb-2">
                    <thead className="table-light">
                      <tr>
                        <th style={{ width: 100 }}>Código</th>
                        <th style={{ minWidth: 260 }}>Producto</th>
                        <th style={{ width: 140 }}>Stock</th>
                        <th style={{ width: 150 }}>Cantidad</th>
                        <th style={{ width: 110 }}>Kg</th>
                        <th style={{ width: 170 }}>Precio unitario</th>
                        <th className="text-end" style={{ width: 130 }}>Importe</th>
                        <th style={{ width: 40 }}></th>
                      </tr>
                    </thead>
                    <tbody onKeyDown={alEnterEnRenglon}>
                      {renglones.map((r) => {
                        const p = productoPorClave[r.producto];
                        const hay = disponibleDe(r);
                        // El producto elegido sigue en la lista aunque no esté en este depósito.
                        const enOtroDeposito = p && !hayEnDeposito(p);
                        const codigoMal = r.codigo.trim() && !p;
                        return (
                          <tr key={r.id}>
                            <td>
                              <input className={`form-control form-control-sm ${codigoMal ? "is-invalid" : ""}`}
                                placeholder="Código" value={r.codigo} disabled={!deposito} data-fila={r.id} data-campo="codigo" title={codigoMal ? "No hay un producto con ese código" : undefined}
                                onChange={(e) => tipearCodigo(r.id, e.target.value)} />
                            </td>
                            <td>
                              <select className="form-select form-select-sm" value={r.producto} disabled={!deposito}
                                data-fila={r.id} data-campo="producto"
                                onChange={(e) => elegirProducto(r.id, e.target.value)}>
                                <option value="">{deposito ? "Elegí un producto…" : "Primero elegí el depósito"}</option>
                                {enOtroDeposito && <option value={p.clave}>{p.codigo} · {p.nombre}</option>}
                                {gruposProductos.map((g) => {
                                  const items = g.items.filter(hayEnDeposito);
                                  return items.length === 0 ? null : (
                                    <optgroup key={g.titulo} label={g.titulo}>
                                      {items.map((it) => (
                                        <option key={it.clave} value={it.clave}>{it.codigo} · {it.nombre}</option>
                                      ))}
                                    </optgroup>
                                  );
                                })}
                              </select>
                              {p && enOtroDeposito && (
                                <div className="small text-danger mt-1">No está en el {etiquetaDeposito}: va en otro presupuesto.</div>
                              )}
                            </td>
                            <td>
                              {/* Lo que hay en el depósito de la venta: solo para ver, no se edita. */}
                              {p && !enOtroDeposito && (
                                <input readOnly tabIndex={-1}
                                  className={`form-control form-control-sm bg-light ${hay > 0 ? "" : "text-danger"}`}
                                  title={`En el ${etiquetaDeposito}`}
                                  value={`${fmt(hay)} ${unidadCantidad(p)}`} />
                              )}
                            </td>
                            <td>
                              <div className="input-group input-group-sm">
                                <input type="number" min="0" step="1"
                                  className={`form-control ${excedido(r) ? "is-invalid" : ""}`}
                                  value={r.cantidad} disabled={!p || enOtroDeposito} data-fila={r.id} data-campo="cantidad"
                                  onChange={(e) => setRenglon(r.id, { cantidad: e.target.value })} />
                                {p && <span className="input-group-text">{unidadCantidad(p)}</span>}
                              </div>
                              {excedido(r) && (
                                <div className="small text-danger mt-1">No alcanza: hay {fmt(disponibleDe(r))}.</div>
                              )}
                            </td>
                            <td>
                              {/* Los kg son de dato: el pollo se cobra por cajón / caja (19/11). */}
                              {p?.rubro === "pollo" || p?.rubro === "trozado" ? (
                                <span className="small text-muted">{fmt(kgDe(r))} kg</span>
                              ) : (
                                <span className="text-muted small">—</span>
                              )}
                            </td>
                            <td>
                              <div className="input-group input-group-sm">
                                <span className="input-group-text">$</span>
                                <input type="number" min="0" step="0.01" className="form-control" value={r.precio} disabled={!p} data-fila={r.id} data-campo="precio"
                                  title={lista && p ? `Lista: ${lista.nombre}` : undefined}
                                  onChange={(e) => setRenglon(r.id, { precio: e.target.value, precioTocado: true })} />
                                {p && <span className="input-group-text">/ {unidadPrecioDe(p)}</span>}
                              </div>
                            </td>
                            <td className="text-end fw-semibold">{p ? pesos(importeDe(r)) : ""}</td>
                            <td>
                              <button type="button" className="btn btn-sm btn-outline-danger border-0" title="Quitar" onClick={() => quitarRenglon(r.id)}>
                                <i className="bi bi-x-lg"></i>
                              </button>
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                    <tfoot>
                      {/* Flete (2026-12-08): por bolsa según los km, debajo de la mercadería. */}
                      <tr className={flete.activo ? "table-light" : ""}>
                        <td colSpan={2}>
                          <div className="form-check mb-0">
                            <input className="form-check-input" type="checkbox" id="flete-cliente" checked={flete.activo}
                              onChange={(e) => setFlete(e.target.checked
                                ? { ...fleteVacio, activo: true, tramo: (tramosFlete.some((t) => t.clave === clienteElegido?.ultimoFleteForratuc) && clienteElegido.ultimoFleteForratuc) || tramosFlete[0]?.clave || "" }
                                : fleteVacio)} />
                            <label className="form-check-label small fw-semibold" htmlFor="flete-cliente">
                              <i className="bi bi-truck me-1"></i>Flete a cargo del cliente
                            </label>
                          </div>
                          {flete.activo && (
                            <select className="form-select form-select-sm mt-1" value={flete.tramo}
                              onChange={(e) => setFlete((f) => ({ ...f, tramo: e.target.value, precioTocado: false }))}>
                              {[...tramosFlete]
                                .sort((a, b) => (b.clave === clienteElegido?.ultimoFleteForratuc) - (a.clave === clienteElegido?.ultimoFleteForratuc))
                                .map((t) => (
                                  <option key={t.clave} value={t.clave}>
                                    {t.etiqueta}{t.clave === clienteElegido?.ultimoFleteForratuc ? " — el último que se le cobró" : ""}
                                  </option>
                                ))}
                            </select>
                          )}
                        </td>
                        {flete.activo ? (
                          <>
                            <td className="small text-muted">Lleva {fmt(bolsasQueLleva)} bolsas</td>
                            <td>
                              <div className="input-group input-group-sm">
                                <input type="number" min="1" step="1" className="form-control text-end sin-flechas" value={fleteBolsas}
                                  onChange={(e) => setFlete((f) => ({ ...f, bolsas: e.target.value, bolsasTocadas: true }))} />
                                <span className="input-group-text">bolsas</span>
                              </div>
                            </td>
                            <td></td>
                            <td>
                              <div className="input-group input-group-sm">
                                <span className="input-group-text">$</span>
                                <input type="number" min="0" step="0.01" className="form-control text-end sin-flechas" value={fletePrecio}
                                  placeholder="por bolsa"
                                  onChange={(e) => setFlete((f) => ({ ...f, precio: e.target.value, precioTocado: true }))} />
                              </div>
                              {fletePrecio === "" && <div className="form-text text-danger">No está en la lista: ponelo a mano.</div>}
                            </td>
                            <td className="text-end fw-semibold">{pesos(fleteImporte)}</td>
                            <td></td>
                          </>
                        ) : (
                          <td colSpan={6}></td>
                        )}
                      </tr>
                      <tr>
                        <td colSpan={6}>
                          <button type="button" className="btn btn-sm btn-outline-primary" onClick={() => setRenglones((p) => [...p, renglonVacio()])}>
                            <i className="bi bi-plus-lg me-1"></i>Agregar renglón
                          </button>
                          <span className="small text-muted ms-2">
                            <i className="bi bi-keyboard me-1"></i>Enter pasa al campo siguiente; en el precio, al renglón nuevo; con el código vacío, a la forma de pago.
                          </span>
                        </td>
                        <td className="text-end">
                          <div className="small text-muted">TOTAL</div>
                          <div className="fs-5 fw-bold">{pesos(total)}</div>
                        </td>
                        <td></td>
                      </tr>
                    </tfoot>
                  </table>
                </div>

                {/* ── Forma de pago: tres botones fijos (pedido del cliente, 2026-10-29) ── */}
                <div className="border-top pt-3 mb-3">
                  <div className="fw-semibold small mb-2">Forma de pago</div>
                  <div className="d-flex flex-wrap gap-2 mb-2">
                    {formasPago.map((f) => {
                      const elegida = formaPago === f.key || (formaPago === "combinado" && f.key !== "cuenta_corriente");
                      const icono = { efectivo: "bi-cash-coin", mercado_pago: "bi-phone", cuenta_corriente: "bi-journal-text" }[f.key];
                      return (
                        <button key={f.key} type="button" data-nav="forma" data-forma={f.key} data-elegida={elegida ? "true" : undefined}
                          className={`btn btn-sm px-3 ${elegida ? "btn-primary" : "btn-outline-secondary"}`}
                          disabled={f.key === "cuenta_corriente" && clienteSinCuenta}
                          title={f.key === "cuenta_corriente" && clienteSinCuenta ? "Es consumidor final: compra al contado" : undefined}
                          onClick={() => elegirFormaPago(f.key)}>
                          <i className={`bi ${icono || "bi-wallet2"} me-2`}></i>
                          {f.etiqueta}
                          {elegida && <i className="bi bi-check-circle-fill ms-2"></i>}
                        </button>
                      );
                    })}
                  </div>
                  {formaPago === "combinado" ? (
                    <div className="d-flex flex-wrap align-items-center gap-2 small">
                      {/* Cada importe se escribe a mano y no toca el otro: abajo se ve si suman el total. */}
                      <div className="input-group input-group-sm" style={{ maxWidth: 210 }}>
                        <span className="input-group-text">Efectivo $</span>
                        <input type="number" min="0" step="0.01" className="form-control text-end sin-flechas" value={importeEfectivo} data-nav="importeEfectivo"
                          onChange={(e) => setImporteEfectivo(e.target.value)} />
                      </div>
                      <div className="input-group input-group-sm" style={{ maxWidth: 230 }}>
                        <span className="input-group-text">Mercado Pago $</span>
                        <input type="number" min="0" step="0.01" className="form-control text-end sin-flechas" value={importeMP} data-nav="importeMP"
                          onChange={(e) => setImporteMP(e.target.value)} />
                      </div>
                      <input className="form-control form-control-sm" style={{ maxWidth: 200 }} data-nav="operacionMP"
                        placeholder="N° de operación MP (opcional)" value={operacionMP} onChange={(e) => setOperacionMP(e.target.value)} />
                      {esSuperadmin && !editando && (
                        pagoQr ? (
                          <span className="badge bg-success-subtle text-success-emphasis border border-success-subtle">
                            <i className="bi bi-qr-code me-1"></i>Cobrado con QR · op. {pagoQr.paymentId}
                          </span>
                        ) : (
                          <button type="button" className="btn btn-sm btn-outline-primary" disabled={!((Number(importeMP) || 0) > 0)}
                            onClick={() => setQrAbierto(true)} title="En desarrollo: Mercado Pago de prueba">
                            <i className="bi bi-qr-code me-1"></i>Cobrar con QR
                          </button>
                        )
                      )}
                      {(() => {
                        const dif = redondear(total - (Number(importeEfectivo) || 0) - (Number(importeMP) || 0));
                        return dif === 0 ? (
                          <span className="text-success"><i className="bi bi-check-circle me-1"></i>Suma {pesos(total)}</span>
                        ) : (
                          <span className="text-danger">{dif > 0 ? `Faltan ${pesos(dif)}` : `Sobran ${pesos(-dif)}`}</span>
                        );
                      })()}
                    </div>
                  ) : formaPago === "efectivo" ? (
                    <div className="small text-muted">Contado en efectivo: {pesos(total)}.</div>
                  ) : formaPago === "mercado_pago" ? (
                    <div className="d-flex flex-wrap align-items-center gap-2 small">
                      <span className="text-muted">Contado por Mercado Pago: {pesos(total)}.</span>
                      <input className="form-control form-control-sm" style={{ maxWidth: 220 }} data-nav="operacionMP"
                        placeholder="N° de operación (opcional)" value={operacionMP} onChange={(e) => setOperacionMP(e.target.value)} />
                      {esSuperadmin && !editando && (
                        pagoQr ? (
                          <span className="badge bg-success-subtle text-success-emphasis border border-success-subtle">
                            <i className="bi bi-qr-code me-1"></i>Cobrado con QR · op. {pagoQr.paymentId}
                          </span>
                        ) : (
                          <button type="button" className="btn btn-sm btn-outline-primary" disabled={!(total > 0)}
                            onClick={() => setQrAbierto(true)} title="En desarrollo: Mercado Pago de prueba">
                            <i className="bi bi-qr-code me-1"></i>Cobrar con QR
                          </button>
                        )
                      )}
                    </div>
                  ) : (
                    <div className={`alert ${superaTope || saldoCliente?.enMora?.length ? "alert-danger" : "alert-warning"} py-2 small mb-0`}>
                      <i className="bi bi-journal-text me-1"></i>
                      Va a la <strong>cuenta corriente</strong> del cliente: {pesos(total)} al debe.
                      {deudaCliente != null && (
                        <> Hoy debe <strong>{pesos(deudaCliente)}</strong>; queda en <strong>{pesos(deudaCliente + total)}</strong>.</>
                      )}
                      {saldoCliente && (saldoCliente.tope == null ? (
                        <div className="mt-1 text-muted">Sin tope de cuenta corriente.</div>
                      ) : (
                        <div className="mt-1">
                          <i className="bi bi-shield-lock me-1"></i>
                          Tope <strong>{pesos(saldoCliente.tope)}</strong> · le quedan <strong>{pesos(Math.max(0, saldoCliente.tope - deudaCliente))}</strong>.
                          {superaTope && <strong className="ms-1">Este presupuesto pasa el tope{CREDITO_BLOQUEA ? ": necesita autorización del superadmin." : " (advertencia)."}</strong>}
                        </div>
                      ))}
                      {saldoCliente?.enMora?.length > 0 && (
                        <div className="mt-1 text-danger fw-semibold">
                          <i className="bi bi-exclamation-octagon me-1"></i>
                          {CREDITO_BLOQUEA ? "Cliente bloqueado" : "Atención"}: tiene {saldoCliente.enMora.length === 1 ? "un comprobante vencido" : `${saldoCliente.enMora.length} comprobantes vencidos`} hace
                          más de 7 días ({saldoCliente.enMora.map((p) => `${p.numero}: ${p.diasAtraso} días`).join(", ")}).
                          {CREDITO_BLOQUEA && " Para venderle en cuenta corriente hace falta la autorización del superadmin."}
                        </div>
                      )}
                      {!clienteId && " Elegí el cliente del padrón."}
                    </div>
                  )}
                </div>

                <label className="form-label fw-semibold small mb-1">Observaciones</label>
                <textarea className="form-control mb-3" rows={2} value={observaciones} data-nav="observaciones"
                  placeholder="Enter pasa a Emitir; Shift+Enter, otra línea" onChange={(e) => setObservaciones(e.target.value)} />

                <div className="d-flex flex-wrap justify-content-between align-items-center gap-2">
                  <span className="text-muted small">
                    <i className="bi bi-info-circle me-1"></i>
                    {editando
                      ? "El stock se rehace: vuelve lo de antes y sale lo nuevo."
                      : "Al emitir se descuenta el stock: pollo, huevo y pollitos de la avícola, y el alimento de la forrajería."}
                  </span>
                  <button type="submit" className={`btn ${editando && !esSuperadmin ? "btn-warning" : "btn-success"}`} disabled={saving} data-nav="emitir">
                    {saving
                      ? <span className="spinner-border spinner-border-sm me-1"></span>
                      : <i className={`bi ${editando && !esSuperadmin ? "bi-send" : "bi-printer"} me-1`}></i>}
                    {!editando ? "Emitir e imprimir" : esSuperadmin ? "Guardar cambios e imprimir" : "Pedir autorización"}
                  </button>
                </div>
              </div>
            </div>
          </form>
        )}
                </div>
              </div>
            </div>
          </div>
          <div className="modal-backdrop show"></div>
          </>
        )}

        {/* ══════════ EMITIDOS ══════════ */}
        {(
          <div className="card border-0 shadow-sm">
            <div className="card-body">
              <div className="d-flex flex-wrap align-items-end gap-2 mb-3">
                <div>
                  <label className="form-label small mb-1">Desde</label>
                  <input type="date" className="form-control form-control-sm" value={desde} onChange={(e) => setDesde(e.target.value)} />
                </div>
                <div>
                  <label className="form-label small mb-1">Hasta</label>
                  <input type="date" className="form-control form-control-sm" value={hasta} onChange={(e) => setHasta(e.target.value)} />
                </div>
                {/* Un día exacto (22/12): pone Desde y Hasta juntos. El listado trae
                    hasta 500, y con un rango largo los días viejos no llegaban a salir. */}
                <div>
                  <label className="form-label small mb-1" htmlFor="dia-exacto">Día exacto</label>
                  <input type="date" id="dia-exacto" className="form-control form-control-sm" title="Ver un solo día"
                    value={desde === hasta ? desde : ""}
                    onChange={(e) => {
                      if (!e.target.value) return;
                      setDesde(e.target.value);
                      setHasta(e.target.value);
                    }} />
                </div>
                <div style={{ minWidth: 220 }}>
                  <label className="form-label small mb-1">Cliente</label>
                  <div className="input-group input-group-sm">
                    <input type="text" className="form-control" list="clientes-emitidos" placeholder="Todos"
                      value={filtroCliente} onChange={(e) => setFiltroCliente(e.target.value)} />
                    {filtroCliente && (
                      <button type="button" className="btn btn-outline-secondary" title="Sacar el filtro" onClick={() => setFiltroCliente("")}>
                        <i className="bi bi-x-lg"></i>
                      </button>
                    )}
                  </div>
                  <datalist id="clientes-emitidos">
                    {nombresClientes.map((n) => <option key={n} value={n} />)}
                  </datalist>
                </div>
                <div className="ms-auto text-end">
                  <div className="small text-muted">{emitidos.length} emitidos (sin anulados)</div>
                  <div className="fw-bold">{pesos(totalEmitidos)}</div>
                </div>
              </div>

              {loadingLista ? (
                <div className="text-center p-4"><div className="spinner-border text-primary" role="status"></div></div>
              ) : presupuestos.length === 0 ? (
                <div className="text-muted text-center py-4">No hay presupuestos en esas fechas.</div>
              ) : presupuestosFiltrados.length === 0 ? (
                <div className="text-muted text-center py-4">No hay presupuestos de ese cliente en esas fechas.</div>
              ) : (
                <div className="table-responsive">
                  <table className="table table-sm table-hover align-middle mb-0">
                    <thead className="table-light">
                      <tr>
                        <th>N°</th>
                        <th>Fecha</th>
                        <th>Cliente</th>
                        <th>Detalle</th>
                        <th className="text-end">Total</th>
                        <th>Pago</th>
                        <th>Registró</th>
                        <th></th>
                      </tr>
                    </thead>
                    <tbody>
                      {presupuestosFiltrados.map((p) => {
                        const anulado = p.estado === "anulado";
                        return (
                          <tr key={p._id} className={anulado ? "text-muted" : ""}>
                            <td className="fw-semibold text-nowrap">
                              {p.numero}
                              {anulado && <span className="badge bg-danger ms-1">Anulado</span>}
                              {p.ediciones > 0 && (
                                <span className="badge bg-info-subtle text-info-emphasis border ms-1"
                                  title={`Editado${p.editadoPor?.nombreUsuario ? ` por ${p.editadoPor.nombreUsuario}` : ""}${p.fechaEdicion ? ` el ${new Date(p.fechaEdicion).toLocaleString("es-AR")}` : ""}`}>
                                  editado
                                </span>
                              )}
                              {pendientePorPresupuesto.has(String(p._id)) && (
                                <span className="badge bg-warning text-dark ms-1">edición pedida</span>
                              )}
                            </td>
                            <td className="text-nowrap">{formatearFechaLocal(p.fecha)}</td>
                            <td>
                              {p.clienteNombre}
                              {p.clienteTitular && <div className="small text-muted">cliente {p.clienteTitular}</div>}
                            </td>
                            <td className="small" style={{ maxWidth: 380 }}>
                              {p.deposito && (
                                <span className="badge bg-light text-dark border me-1">
                                  {depositos.find((d) => d.key === p.deposito)?.etiqueta || p.deposito}
                                </span>
                              )}
                              {p.lineas.map((l) => `${fmt(l.cantidad)} ${l.unidad} ${l.descripcion}`).join(" · ")}
                              {anulado && p.motivoAnulacion && (
                                <div className="text-danger">Motivo: {p.motivoAnulacion}</div>
                              )}
                            </td>
                            <td className={`text-end fw-semibold text-nowrap ${anulado ? "text-decoration-line-through" : ""}`}>{pesos(p.total)}</td>
                            <td className="small">
                              {p.condicionPago === "cuenta_corriente" ? (
                                <span className="badge bg-warning text-dark">Cta. cte.</span>
                              ) : p.condicionPago === "contado" ? (
                                (p.pagos || []).map((pg) => mediosPago.find((m) => m.key === pg.medio)?.etiqueta || pg.medio).join(" + ") || "Contado"
                              ) : "—"}
                            </td>
                            <td className="small">{p.registradoPor?.nombreUsuario || "—"}</td>
                            <td className="text-nowrap text-end">
                              <button className="btn btn-sm btn-outline-secondary me-1" title="Reimprimir" onClick={() => imprimirPresupuestoForratuc(p, opcionesImpresion)}>
                                <i className="bi bi-printer"></i>
                              </button>
                              {!anulado && (
                                <button className="btn btn-sm btn-outline-primary me-1"
                                  title={esSuperadmin ? "Editar" : "Editar (pide autorización al superadmin)"} onClick={() => abrirEditar(p)}>
                                  <i className="bi bi-pencil"></i>
                                </button>
                              )}
                              {!anulado && tienePermiso("forratuc.presupuestos.anular") && (
                                <button className="btn btn-sm btn-outline-danger" title="Anular" onClick={() => anular(p)}>
                                  <i className="bi bi-x-circle"></i>
                                </button>
                              )}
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
      </div>
    </Layout>
  );
};

export default ForratucPresupuestosPage;
