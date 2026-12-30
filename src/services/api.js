const API_URL = import.meta.env.VITE_API_URL;

const getAuthToken = () => localStorage.getItem("token");

const getAuthHeaders = () => {
  const token = getAuthToken();
  return {
    "Content-Type": "application/json",
    ...(token && { Authorization: `Bearer ${token}` }),
  };
};

const handleResponse = async (response, shouldRedirectOn401 = true) => {
  const data = await response.json();

  if (!response.ok) {
    if (response.status === 401 && shouldRedirectOn401) {
      localStorage.clear();
      window.location.replace("/login");
    }
    // El código y sus datos viajan en el error (2026-12-04: "requiere_autorizacion"
    // de Forratuc, para ofrecer confirmar o pedir la autorización).
    const error = new Error(data.msg || "Error en la petición");
    if (data.codigo) {
      error.codigo = data.codigo;
      error.autorizacion = data.autorizacion;
      // "lista_avicola_cambio" (2026-12-18): la lista vigente del cliente.
      error.listaPrecioAvicola = data.listaPrecioAvicola;
    }
    throw error;
  }

  return data;
};

// ============= USUARIOS =============

export const loginUsuario = async (emailUsuario, contraseniaUsuario) => {
  const response = await fetch(`${API_URL}/usuarios/login`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ emailUsuario, contraseniaUsuario }),
  });
  return handleResponse(response, false);
};

export const obtenerUsuarios = async () => {
  const response = await fetch(`${API_URL}/usuarios`, { headers: getAuthHeaders() });
  return handleResponse(response);
};

export const crearUsuario = async (usuarioData) => {
  const response = await fetch(`${API_URL}/usuarios/registro`, {
    method: "POST", headers: getAuthHeaders(), body: JSON.stringify(usuarioData),
  });
  return handleResponse(response);
};

export const actualizarUsuario = async (id, usuarioData) => {
  const response = await fetch(`${API_URL}/usuarios/${id}`, {
    method: "PUT", headers: getAuthHeaders(), body: JSON.stringify(usuarioData),
  });
  return handleResponse(response);
};

export const eliminarUsuario = async (id) => {
  const response = await fetch(`${API_URL}/usuarios/${id}`, {
    method: "DELETE", headers: getAuthHeaders(),
  });
  return handleResponse(response);
};

// ============= EMPRESAS DEL GRUPO =============

// Catálogo completo, para tildar empresas en Usuarios y Clientes (solo superadmin).
// Permisos por usuario (2026-11-30): las secciones y los tildes de cada rol, para
// la tabla de Usuarios (solo superadmin).
export const obtenerCatalogoPermisos = async () => {
  const response = await fetch(`${API_URL}/usuarios/permisos/catalogo`, { headers: getAuthHeaders() });
  return handleResponse(response);
};

export const obtenerEmpresas = async () => {
  const response = await fetch(`${API_URL}/empresas`, { headers: getAuthHeaders() });
  return handleResponse(response);
};

// ============= CLIENTES =============

export const obtenerClientes = async () => {
  const response = await fetch(`${API_URL}/clientes`, { headers: getAuthHeaders() });
  return handleResponse(response);
};

export const obtenerClientePorId = async (id) => {
  const response = await fetch(`${API_URL}/clientes/${id}`, { headers: getAuthHeaders() });
  return handleResponse(response);
};

export const crearCliente = async (clienteData) => {
  const response = await fetch(`${API_URL}/clientes`, {
    method: "POST", headers: getAuthHeaders(), body: JSON.stringify(clienteData),
  });
  return handleResponse(response);
};

export const actualizarCliente = async (id, clienteData) => {
  const response = await fetch(`${API_URL}/clientes/${id}`, {
    method: "PUT", headers: getAuthHeaders(), body: JSON.stringify(clienteData),
  });
  return handleResponse(response);
};

export const eliminarCliente = async (id) => {
  const response = await fetch(`${API_URL}/clientes/${id}`, {
    method: "DELETE", headers: getAuthHeaders(),
  });
  return handleResponse(response);
};

export const buscarClientes = async (termino) => {
  const response = await fetch(`${API_URL}/clientes/buscar?termino=${termino}`, {
    headers: getAuthHeaders(),
  });
  return handleResponse(response);
};

// ============= LOTES (FAENA) =============

export const obtenerLotes = async () => {
  const response = await fetch(`${API_URL}/lotes`, { headers: getAuthHeaders() });
  return handleResponse(response);
};

export const obtenerResumenStock = async () => {
  const response = await fetch(`${API_URL}/lotes/resumen`, { headers: getAuthHeaders() });
  return handleResponse(response);
};

export const obtenerLotePorId = async (id) => {
  const response = await fetch(`${API_URL}/lotes/${id}`, { headers: getAuthHeaders() });
  return handleResponse(response);
};

export const crearLote = async (data) => {
  const response = await fetch(`${API_URL}/lotes`, {
    method: "POST", headers: getAuthHeaders(), body: JSON.stringify(data),
  });
  return handleResponse(response);
};

export const actualizarLote = async (id, data) => {
  const response = await fetch(`${API_URL}/lotes/${id}/actualizar`, {
    method: "PUT", headers: getAuthHeaders(), body: JSON.stringify(data),
  });
  return handleResponse(response);
};

// opciones (opcional): { tiposTrozados: ["alita", ...] } o { enteros: true }.
// Sin opciones se envía todo lo pendiente del lote.
export const enviarLoteACamara = async (id, opciones) => {
  const response = await fetch(`${API_URL}/lotes/${id}/enviar-camara`, {
    method: "PATCH", headers: getAuthHeaders(),
    body: JSON.stringify(opciones || {}),
  });
  return handleResponse(response);
};

export const obtenerHistorialLote = async (id) => {
  const response = await fetch(`${API_URL}/lotes/${id}/historial`, { headers: getAuthHeaders() });
  return handleResponse(response);
};

export const eliminarLote = async (id) => {
  const response = await fetch(`${API_URL}/lotes/${id}`, {
    method: "DELETE", headers: getAuthHeaders(),
  });
  return handleResponse(response);
};

// ============= ENVÍOS CÁMARA =============

export const crearEnvioCamara = async (data) => {
  const response = await fetch(`${API_URL}/envios-camara`, {
    method: "POST", headers: getAuthHeaders(), body: JSON.stringify(data),
  });
  return handleResponse(response);
};

// El pollo de la cámara Trigotuc para el mostrador: el mismo resumen que
// `obtenerResumenStock()`, pero por la ruta del mostrador, que la usan las dos
// empresas (/lotes es solo de la avícola).
export const obtenerStockCamaraMostrador = async () => {
  const response = await fetch(`${API_URL}/ventas-mostrador/stock-camara`, {
    headers: getAuthHeaders(),
  });
  return handleResponse(response);
};

// El stock de huevo que el mostrador puede vender: el que ya llegó a Trigotuc
// por remito y no es incubable. Viene por tipo, en huevos y en maples.
export const obtenerStockHuevosMostrador = async () => {
  const response = await fetch(`${API_URL}/ventas-mostrador/stock-huevos`, {
    headers: getAuthHeaders(),
  });
  return handleResponse(response);
};

// Los pollitos que tiene el mostrador: lo que le envió Reproductoras − lo vendido.
export const obtenerStockPollitosMostrador = async () => {
  const response = await fetch(`${API_URL}/ventas-mostrador/stock-pollitos`, {
    headers: getAuthHeaders(),
  });
  return handleResponse(response);
};

// Salida de mostrador: descuenta stock de Trigotuc.
// data: { calibres, trozados, huevos } — `huevos` es [{ tipo, maples }].
export const registrarSalidaMostrador = async (data) => {
  const response = await fetch(`${API_URL}/ventas-mostrador`, {
    method: "POST", headers: getAuthHeaders(), body: JSON.stringify(data),
  });
  return handleResponse(response);
};

// Lista las salidas de mostrador de un día (fecha "YYYY-MM-DD").
export const obtenerSalidasMostrador = async (fecha) => {
  const qs = fecha ? `?fecha=${encodeURIComponent(fecha)}` : "";
  const response = await fetch(`${API_URL}/ventas-mostrador${qs}`, { headers: getAuthHeaders() });
  return handleResponse(response);
};

// Edita una salida de mostrador (reajusta los dos stocks). data: { calibres, trozados, huevos }
export const editarSalidaMostrador = async (id, data) => {
  const response = await fetch(`${API_URL}/ventas-mostrador/${id}`, {
    method: "PATCH", headers: getAuthHeaders(), body: JSON.stringify(data),
  });
  return handleResponse(response);
};

// ============= PRESUPUESTOS FORRATUC (2026-10-21) =============
// El mostrador de Forratuc emite presupuestos (no factura): fecha, cliente,
// renglones con precio. Descuenta el stock al emitir; anular lo devuelve.

export const obtenerConstantesPresupuesto = async () => {
  const response = await fetch(`${API_URL}/presupuestos-forratuc/constantes`, { headers: getAuthHeaders() });
  return handleResponse(response);
};

// filtros: { desde, hasta, estado } — fechas "YYYY-MM-DD"
export const obtenerPresupuestosForratuc = async (filtros = {}) => {
  const qs = new URLSearchParams(Object.entries(filtros).filter(([, v]) => v)).toString();
  const response = await fetch(`${API_URL}/presupuestos-forratuc${qs ? `?${qs}` : ""}`, { headers: getAuthHeaders() });
  return handleResponse(response);
};

export const crearPresupuestoForratuc = async (data) => {
  const response = await fetch(`${API_URL}/presupuestos-forratuc`, {
    method: "POST", headers: getAuthHeaders(), body: JSON.stringify(data),
  });
  return handleResponse(response);
};

// devolverQr (02/12, solo superadmin): devuelve también el pago del QR en Mercado Pago.
export const anularPresupuestoForratuc = async (id, motivo, devolverQr = false) => {
  const response = await fetch(`${API_URL}/presupuestos-forratuc/${id}/anular`, {
    method: "PATCH", headers: getAuthHeaders(), body: JSON.stringify({ motivo, devolverQr }),
  });
  return handleResponse(response);
};

// Cobro con QR de Mercado Pago (2026-11-17, en desarrollo: solo superadmin).
// { importe, descripcion } → el cobro (estado pendiente / pagado / vencido / cancelado).
export const crearCobroQrForratuc = async (data) => {
  const response = await fetch(`${API_URL}/pagos-qr-forratuc`, {
    method: "POST", headers: getAuthHeaders(), body: JSON.stringify(data),
  });
  return handleResponse(response);
};
export const obtenerCobroQrForratuc = async (id) => {
  const response = await fetch(`${API_URL}/pagos-qr-forratuc/${id}`, { headers: getAuthHeaders() });
  return handleResponse(response);
};
export const cancelarCobroQrForratuc = async (id) => {
  const response = await fetch(`${API_URL}/pagos-qr-forratuc/${id}/cancelar`, { method: "POST", headers: getAuthHeaders() });
  return handleResponse(response);
};

// Dashboard de ventas del inicio de Forratuc (2026-11-16): { desde, hasta } "AAAA-MM-DD".
export const obtenerDashboardForratuc = async ({ desde, hasta }) => {
  const response = await fetch(`${API_URL}/presupuestos-forratuc/dashboard?desde=${desde}&hasta=${hasta}`, { headers: getAuthHeaders() });
  return handleResponse(response);
};

// Editar (2026-11-12): el superadmin lo aplica directo ({ aplicado: true, presupuesto });
// los demás mandan un pedido con `motivo` ({ aplicado: false, solicitud }).
export const editarPresupuestoForratuc = async (id, data) => {
  const response = await fetch(`${API_URL}/presupuestos-forratuc/${id}`, {
    method: "PUT", headers: getAuthHeaders(), body: JSON.stringify(data),
  });
  return handleResponse(response);
};

// estado: "pendiente" | "aprobada" | "rechazada" | "cancelada" (o todos)
export const obtenerSolicitudesEdicionForratuc = async (estado) => {
  const qs = estado ? `?estado=${estado}` : "";
  const response = await fetch(`${API_URL}/presupuestos-forratuc/solicitudes-edicion${qs}`, { headers: getAuthHeaders() });
  return handleResponse(response);
};

// accion: "aprobar" | "rechazar" | "cancelar"
export const resolverSolicitudEdicionForratuc = async (id, accion, data = {}) => {
  const response = await fetch(`${API_URL}/presupuestos-forratuc/solicitudes-edicion/${id}/${accion}`, {
    method: "PATCH", headers: getAuthHeaders(), body: JSON.stringify(data),
  });
  return handleResponse(response);
};

// ── Asistente de IA (2026-10-22), solo superadmin ──
// conversacion: [{ rol: "usuario" | "asistente", texto }] — el server no la guarda.
export const preguntarAsistente = async (pregunta, conversacion = []) => {
  const response = await fetch(`${API_URL}/asistente/preguntar`, {
    method: "POST", headers: getAuthHeaders(), body: JSON.stringify({ pregunta, conversacion }),
  });
  return handleResponse(response);
};

// ── Cuenta corriente de Forratuc (2026-10-21): presupuestos al debe, cobros al haber.

export const obtenerCuentasCorrientesForratuc = async () => {
  const response = await fetch(`${API_URL}/cuentas-corrientes-forratuc`, { headers: getAuthHeaders() });
  return handleResponse(response);
};

export const obtenerCuentaClienteForratuc = async (clienteId) => {
  const response = await fetch(`${API_URL}/cuentas-corrientes-forratuc/${clienteId}`, { headers: getAuthHeaders() });
  return handleResponse(response);
};

// data: { cliente, fecha, pagos: [{ medio, importe, ... }], observaciones }
export const registrarCobroForratuc = async (data) => {
  const response = await fetch(`${API_URL}/cuentas-corrientes-forratuc/cobros`, {
    method: "POST", headers: getAuthHeaders(), body: JSON.stringify(data),
  });
  return handleResponse(response);
};

// Página Cobranza (ex Pagos): los recibos entre dos fechas ("AAAA-MM-DD"),
// anulados incluidos; opcional por usuario y por rubro (2026-12-04).
export const obtenerCobrosForratuc = async (desde, hasta, { usuario, rubro } = {}) => {
  const q = new URLSearchParams({ ...(desde && { desde }), ...(hasta && { hasta }), ...(usuario && { usuario }), ...(rubro && { rubro }) });
  const response = await fetch(`${API_URL}/cuentas-corrientes-forratuc/cobros?${q}`, { headers: getAuthHeaders() });
  return handleResponse(response);
};

export const obtenerRubrosCobranzaForratuc = async () => {
  const response = await fetch(`${API_URL}/cuentas-corrientes-forratuc/cobros/rubros`, { headers: getAuthHeaders() });
  return handleResponse(response);
};

// Informe de clientes en mora (2026-12-04).
export const obtenerMoraForratuc = async () => {
  const response = await fetch(`${API_URL}/cuentas-corrientes-forratuc/mora`, { headers: getAuthHeaders() });
  return handleResponse(response);
};

export const obtenerPresupuestoForratuc = async (id) => {
  const response = await fetch(`${API_URL}/presupuestos-forratuc/${id}`, { headers: getAuthHeaders() });
  return handleResponse(response);
};

// ── Autorizaciones del superadmin en Forratuc (2026-12-04): venta en cta. cte.
// a un cliente bloqueado y cobro con fecha anterior a hoy. Desde el 08/12 también
// la orden de carga del frigorífico (Avícola): ruta compartida /autorizaciones.
export const obtenerAutorizacionesForratuc = async (estado) => {
  const q = estado ? `?estado=${encodeURIComponent(estado)}` : "";
  const response = await fetch(`${API_URL}/autorizaciones${q}`, { headers: getAuthHeaders() });
  return handleResponse(response);
};

// data: { tipo, cliente, motivo, detalle, importe | fecha, presupuesto? | orden? } —
// con el presupuesto (o la orden de carga) cargado, aceptarla lo emite (2026-12-28).
export const solicitarAutorizacionForratuc = async (data) => {
  const response = await fetch(`${API_URL}/autorizaciones`, {
    method: "POST", headers: getAuthHeaders(), body: JSON.stringify(data),
  });
  return handleResponse(response);
};

// accion: "aprobar" | "rechazar" | "cancelar"
export const resolverAutorizacionForratuc = async (id, accion, data = {}) => {
  const response = await fetch(`${API_URL}/autorizaciones/${id}/${accion}`, {
    method: "PATCH", headers: getAuthHeaders(), body: JSON.stringify(data),
  });
  return handleResponse(response);
};

// ── Análisis de clientes de Forratuc (2026-12-04).
export const obtenerAnalisisClientesForratuc = async (desde) => {
  const q = desde ? `?desde=${desde}` : "";
  const response = await fetch(`${API_URL}/clientes-forratuc/analisis${q}`, { headers: getAuthHeaders() });
  return handleResponse(response);
};

// Las ventas escritas a mano con ese nombre pasan al cliente del padrón.
export const vincularVentasClienteForratuc = async (clave, cliente) => {
  const response = await fetch(`${API_URL}/clientes-forratuc/vincular`, {
    method: "POST", headers: getAuthHeaders(), body: JSON.stringify({ clave, cliente }),
  });
  return handleResponse(response);
};

// Un remito del saldo inicial al 30/11 (2026-12-09).
export const anularComprobanteForratuc = async (id, motivo) => {
  const response = await fetch(`${API_URL}/cuentas-corrientes-forratuc/comprobantes/${id}/anular`, {
    method: "PATCH", headers: getAuthHeaders(), body: JSON.stringify({ motivo }),
  });
  return handleResponse(response);
};

export const anularCobroForratuc = async (id, motivo) => {
  const response = await fetch(`${API_URL}/cuentas-corrientes-forratuc/cobros/${id}/anular`, {
    method: "PATCH", headers: getAuthHeaders(), body: JSON.stringify({ motivo }),
  });
  return handleResponse(response);
};

// ── Stock de Forratuc (2026-10-26): pollo, huevo y pollitos de la avícola +
// el alimento balanceado propio, en bolsas.
export const obtenerStockForratuc = async () => {
  const response = await fetch(`${API_URL}/stock-forratuc`, { headers: getAuthHeaders() });
  return handleResponse(response);
};

// Movimientos de un lugar del stock de Forratuc, como cuenta corriente:
// camara | huevos | pollitos | trigotuc | forrajeria (los depósitos de alimento).
export const obtenerMovimientosStockForratuc = async (lugar) => {
  const response = await fetch(`${API_URL}/stock-forratuc/movimientos/${lugar}`, { headers: getAuthHeaders() });
  return handleResponse(response);
};

// Ingreso de alimento a un depósito (2026-10-29).
// data: { fecha, alimento, deposito, bolsas, observaciones }
export const registrarIngresoAlimentoForratuc = async (data) => {
  const response = await fetch(`${API_URL}/stock-forratuc/alimento/ingresos`, {
    method: "POST", headers: getAuthHeaders(), body: JSON.stringify(data),
  });
  return handleResponse(response);
};

// Ingreso por devolución de un cliente: lo que se puede devolver de ese presupuesto (28/12).
export const obtenerPresupuestoDevolucionForratuc = async (numero) => {
  const response = await fetch(`${API_URL}/stock-forratuc/alimento/devolucion?numero=${encodeURIComponent(numero)}`, { headers: getAuthHeaders() });
  return handleResponse(response);
};

// Roturas y devoluciones por causa, entre dos fechas (30/12).
export const obtenerDevolucionesForratuc = async ({ desde, hasta }) => {
  const response = await fetch(`${API_URL}/stock-forratuc/devoluciones?${new URLSearchParams({ desde, hasta })}`, { headers: getAuthHeaders() });
  return handleResponse(response);
};

export const anularIngresoAlimentoForratuc = async (id) => {
  const response = await fetch(`${API_URL}/stock-forratuc/alimento/ingresos/${id}/anular`, {
    method: "PATCH", headers: getAuthHeaders(),
  });
  return handleResponse(response);
};

// Ajuste por depósito (2026-11-19): saca mercadería a mano (bolsas rotas, etc.).
// data: { fecha, deposito, motivo, observaciones, lineas: [{ alimento, bolsas }] }
export const registrarAjusteDepositoForratuc = async (data) => {
  const response = await fetch(`${API_URL}/stock-forratuc/alimento/ajustes`, {
    method: "POST", headers: getAuthHeaders(), body: JSON.stringify(data),
  });
  return handleResponse(response);
};

// ── Producción de la forrajería (2026-11-19): el Depósito Producción ──
// ── Pedidos de Forratuc a Producción (2026-11-20): pide → envía → recibe (ahí se mueve el stock).
const pedirPedidos = async (ruta = "", { method = "GET", body } = {}) => {
  const response = await fetch(`${API_URL}/produccion-forratuc/pedidos${ruta}`, {
    method, headers: getAuthHeaders(), ...(body ? { body: JSON.stringify(body) } : {}),
  });
  return handleResponse(response);
};
// filtros: { abiertos: true } o { desde, hasta }
export const listarPedidosProduccion = (filtros = {}) =>
  pedirPedidos(`?${new URLSearchParams(Object.entries(filtros).filter(([, v]) => v))}`);
// { observaciones, lineas: [{ producto, cantidad }] }
export const crearPedidoProduccion = (data) => pedirPedidos("", { method: "POST", body: data });
// Lo mismo que el alta; solo pendiente (11/12).
export const editarPedidoProduccion = (id, data) => pedirPedidos(`/${id}`, { method: "PUT", body: data });
// { observaciones, lineas: [{ producto, enviado }] }
export const enviarPedidoProduccion = (id, data) => pedirPedidos(`/${id}/enviar`, { method: "PATCH", body: data });
// { motivoDiferencia, lineas: [{ producto, recibido }] }
export const recibirPedidoProduccion = (id, data) => pedirPedidos(`/${id}/recibir`, { method: "PATCH", body: data });
export const anularPedidoProduccion = (id, data = {}) => pedirPedidos(`/${id}/anular`, { method: "PATCH", body: data });
// Seguimiento del pedido de un cliente (2026-12-08): { modo: reparto|retiro, fecha, observaciones }.
export const entregarPedidoProduccion = (id, data = {}) => pedirPedidos(`/${id}/entregar`, { method: "PATCH", body: data });
export const deshacerEntregaPedidoProduccion = (id) => pedirPedidos(`/${id}/deshacer-entrega`, { method: "PATCH", body: {} });

// ── Órdenes de carga de alimento (2026-11-30, en desarrollo) ──
const pedirOrdenesCarga = async (ruta = "", { method = "GET", body } = {}) => {
  const response = await fetch(`${API_URL}/ordenes-carga-forratuc${ruta}`, {
    method, headers: getAuthHeaders(), ...(body ? { body: JSON.stringify(body) } : {}),
  });
  return handleResponse(response);
};
export const obtenerConstantesOrdenCargaAlimento = () => pedirOrdenesCarga("/constantes");
// filtros: { abiertas: "1" } o { desde, hasta }
export const listarOrdenesCargaAlimento = (filtros = {}) =>
  pedirOrdenesCarga(`?${new URLSearchParams(Object.entries(filtros).filter(([, v]) => v))}`);
export const crearOrdenCargaAlimento = (data) => pedirOrdenesCarga("", { method: "POST", body: data });
// { lineas: [{ alimento, kgCargados }], equipoSeco, equipoLimpio, sinOlores, observacionesCarga }
export const cargarOrdenCargaAlimento = (id, data) => pedirOrdenesCarga(`/${id}/cargar`, { method: "PATCH", body: data });
export const anularOrdenCargaAlimento = (id, motivo) => pedirOrdenesCarga(`/${id}/anular`, { method: "PATCH", body: { motivo } });
// Venta a granel (09/12): el presupuesto con los kg cargados.
// { formaPago, precios: { <alimento>: precioPorKg }, observaciones, autorizar } → { presupuesto, orden }
export const presupuestarOrdenCargaAlimento = (id, data) => pedirOrdenesCarga(`/${id}/presupuesto`, { method: "POST", body: data });

// ── Reparto en camión de Forratuc (2026-12-06, en desarrollo) ──
const pedirRepartos = async (ruta = "", { method = "GET", body } = {}) => {
  const response = await fetch(`${API_URL}/repartos-forratuc${ruta}`, {
    method, headers: getAuthHeaders(), ...(body ? { body: JSON.stringify(body) } : {}),
  });
  return handleResponse(response);
};
export const obtenerConstantesRepartoForratuc = () => pedirRepartos("/constantes");
// deposito: de dónde sale la venta ("" = todos)
export const obtenerPresupuestosParaRepartoForratuc = (deposito = "") =>
  pedirRepartos(`/disponibles${deposito ? `?deposito=${encodeURIComponent(deposito)}` : ""}`);
// filtros: { abiertos: "1" } o { desde, hasta }
export const listarRepartosForratuc = (filtros = {}) =>
  pedirRepartos(`?${new URLSearchParams(Object.entries(filtros).filter(([, v]) => v))}`);
// { fecha, presupuestos: [id en el orden del recorrido], camion | patente, chofer, telefonoChofer, observaciones }
export const crearRepartoForratuc = (data) => pedirRepartos("", { method: "POST", body: data });
export const editarRepartoForratuc = (id, data) => pedirRepartos(`/${id}`, { method: "PUT", body: data });
export const cargarRepartoForratuc = (id, data = {}) => pedirRepartos(`/${id}/cargar`, { method: "PATCH", body: data });
export const anularRepartoForratuc = (id, motivo) => pedirRepartos(`/${id}/anular`, { method: "PATCH", body: { motivo } });

export const obtenerDepositoProduccion = async () => {
  const response = await fetch(`${API_URL}/produccion-forratuc/deposito`, { headers: getAuthHeaders() });
  return handleResponse(response);
};
// data: { fecha, observaciones, lineas: [{ alimento, bolsas }] } — siempre al Depósito Producción.
export const registrarIngresoProduccion = async (data) => {
  const response = await fetch(`${API_URL}/produccion-forratuc/ingresos`, {
    method: "POST", headers: getAuthHeaders(), body: JSON.stringify(data),
  });
  return handleResponse(response);
};
// Planilla de dosificación (2026-11-21): la emite la Planta, la carga Producción.
// → { planillas, insumos: { [materiaPrima]: kg }, destinos: [{ key, etiqueta, galpones }] }
export const obtenerPlanillasProduccion = async () => {
  const response = await fetch(`${API_URL}/produccion-forratuc/planillas`, { headers: getAuthHeaders() });
  return handleResponse(response);
};
// data: { fecha, bachadas, bolsas | kgPesados, lotes: { [materiaPrima]: "lote" }, observaciones }
export const cargarTandaPlanilla = async (id, data) => {
  const response = await fetch(`${API_URL}/produccion-forratuc/planillas/${id}/tandas`, {
    method: "POST", headers: getAuthHeaders(), body: JSON.stringify(data),
  });
  return handleResponse(response);
};
// Granel: cargar el camión de una tanda lista. data: { kgPesados, fecha, observaciones }
export const cargarCamionPlanilla = async (id, tandaId, data) => {
  const response = await fetch(`${API_URL}/produccion-forratuc/planillas/${id}/tandas/${tandaId}/camion`, {
    method: "POST", headers: getAuthHeaders(), body: JSON.stringify(data),
  });
  return handleResponse(response);
};
export const anularIngresoProduccion = async (id) => {
  const response = await fetch(`${API_URL}/produccion-forratuc/ingresos/${id}/anular`, {
    method: "PATCH", headers: getAuthHeaders(),
  });
  return handleResponse(response);
};

// La constancia de un ajuste (AJ-0001), para reimprimirla (19/11).
export const obtenerAjusteDepositoForratuc = async (numero) => {
  const response = await fetch(`${API_URL}/stock-forratuc/alimento/ajustes/${encodeURIComponent(numero)}`, { headers: getAuthHeaders() });
  return handleResponse(response);
};

// Ajuste del huevo al conteo (2026-12-09): { conteo: { <clave>: maples contados }, observaciones }
export const ajustarHuevosForratuc = async (data) => {
  const response = await fetch(`${API_URL}/stock-forratuc/huevos/ajustes`, { method: "POST", headers: getAuthHeaders(), body: JSON.stringify(data) });
  return handleResponse(response);
};
export const listarAjustesHuevoForratuc = async () => {
  const response = await fetch(`${API_URL}/stock-forratuc/huevos/ajustes`, { headers: getAuthHeaders() });
  return handleResponse(response);
};
export const anularAjusteHuevoForratuc = async (id, motivo) => {
  const response = await fetch(`${API_URL}/stock-forratuc/huevos/ajustes/${id}/anular`, { method: "PATCH", headers: getAuthHeaders(), body: JSON.stringify({ motivo }) });
  return handleResponse(response);
};

export const anularAjusteDepositoForratuc = async (id) => {
  const response = await fetch(`${API_URL}/stock-forratuc/alimento/ajustes/${id}/anular`, {
    method: "PATCH", headers: getAuthHeaders(),
  });
  return handleResponse(response);
};

// ── Productos de Forratuc (2026-11-02): alta con código. Los que ya existían se
// cargan solos la primera vez que se piden.
export const obtenerProductosForratuc = async ({ soloActivos = false } = {}) => {
  const response = await fetch(`${API_URL}/productos-forratuc${soloActivos ? "?activos=1" : ""}`, { headers: getAuthHeaders() });
  return handleResponse(response);
};

// El código propuesto para una bolsa nueva según la categoría (2026-11-30).
export const obtenerCodigoPropuestoBolsa = async (categoria) => {
  const response = await fetch(`${API_URL}/productos-forratuc/codigo-propuesto?categoria=${encodeURIComponent(categoria)}`, { headers: getAuthHeaders() });
  return handleResponse(response);
};

// Las series de código que usan los "otros" (2026-12-03): [{ serie, cantidad, ultimo, siguiente }].
export const obtenerSeriesCodigoForratuc = async () => {
  const response = await fetch(`${API_URL}/productos-forratuc/series`, { headers: getAuthHeaders() });
  return handleResponse(response);
};

export const obtenerConstantesProductosForratuc = async () => {
  const response = await fetch(`${API_URL}/productos-forratuc/constantes`, { headers: getAuthHeaders() });
  return handleResponse(response);
};

// Rubros propios de Forratuc (2026-11-25): crear y renombrar.
export const obtenerRubrosForratuc = async () => {
  const response = await fetch(`${API_URL}/productos-forratuc/rubros`, { headers: getAuthHeaders() });
  return handleResponse(response);
};
export const crearRubroForratuc = async (nombre) => {
  const response = await fetch(`${API_URL}/productos-forratuc/rubros`, {
    method: "POST", headers: getAuthHeaders(), body: JSON.stringify({ nombre }),
  });
  return handleResponse(response);
};
export const renombrarRubroForratuc = async (id, nombre) => {
  const response = await fetch(`${API_URL}/productos-forratuc/rubros/${id}`, {
    method: "PUT", headers: getAuthHeaders(), body: JSON.stringify({ nombre }),
  });
  return handleResponse(response);
};

// id null = alta. data: { codigo, nombre, activo [, rubro, unidadVenta] }
// De un producto de la avícola, Forratuc solo manda { codigo, activo }.
export const guardarProductoForratuc = async (id, data) => {
  const response = await fetch(`${API_URL}/productos-forratuc${id ? `/${id}` : ""}`, {
    method: id ? "PUT" : "POST", headers: getAuthHeaders(), body: JSON.stringify(data),
  });
  return handleResponse(response);
};

// ── Planta de alimento de Forratuc (2026-11-04): materia prima → fórmula →
// orden de elaboración (por tandas) → orden de envío a depósitos/galpones.
const _planta = async (ruta, { method = "GET", body } = {}) => {
  const response = await fetch(`${API_URL}/planta-forratuc${ruta}`, {
    method, headers: getAuthHeaders(), ...(body !== undefined ? { body: JSON.stringify(body) } : {}),
  });
  return handleResponse(response);
};
export const obtenerConstantesPlanta = () => _planta("/constantes");
export const obtenerStockPlanta = () => _planta("/stock");
export const obtenerMateriasPrimas = () => _planta("/materias-primas");
// id null = alta. { codigo, nombre, activo }
export const guardarMateriaPrima = (id, data) =>
  _planta(`/materias-primas${id ? `/${id}` : ""}`, { method: id ? "PUT" : "POST", body: data });
export const obtenerMovimientosMateriaPrima = (id) => _planta(`/materias-primas/${id}/movimientos`);
// La compra entra por remito (2026-11-18): { proveedor, numeroRemito, fecha, lineas: [{ materiaPrima, kg }], observaciones }
export const obtenerRemitosMateriaPrima = () => _planta("/materias-primas/remitos");
export const ingresarRemitoMateriaPrima = (data) => _planta("/materias-primas/remitos", { method: "POST", body: data });
export const editarRemitoMateriaPrima = (id, data) => _planta(`/materias-primas/remitos/${id}`, { method: "PUT", body: data });
export const anularRemitoMateriaPrima =(id) => _planta(`/materias-primas/remitos/${id}/anular`, { method: "PATCH" });
// Ajuste de stock de insumos (2026-12-04): se manda lo contado de cada insumo.
export const obtenerAjustesMateriaPrima = () => _planta("/materias-primas/ajustes");
export const ajustarStockMateriaPrima = (data) => _planta("/materias-primas/ajustes", { method: "POST", body: data });
export const anularAjusteMateriaPrima = (numero) => _planta(`/materias-primas/ajustes/${encodeURIComponent(numero)}/anular`, { method: "PATCH" });
export const obtenerFormulas = () => _planta("/formulas");
// Una por alimento (la receta): { ingredientes: [{ materiaPrima, porcentaje }], observaciones }
export const guardarFormula = (alimento, data) => _planta(`/formulas/${alimento}`, { method: "PUT", body: data });
// Catálogo único de alimentos (2026-11-06): { nombre, activo }
export const guardarAlimentoBalanceado = (id, data) =>
  _planta(`/alimentos${id ? `/${id}` : ""}`, { method: id ? "PUT" : "POST", body: data });
export const obtenerOrdenesElaboracion = () => _planta("/elaboracion");
export const crearOrdenElaboracion = (data) => _planta("/elaboracion", { method: "POST", body: data });
export const registrarTandaElaboracion = (id, data) => _planta(`/elaboracion/${id}/tandas`, { method: "POST", body: data });
export const anularTandaElaboracion = (id, tandaId) => _planta(`/elaboracion/${id}/tandas/${tandaId}`, { method: "DELETE" });
export const cerrarOrdenElaboracion = (id) => _planta(`/elaboracion/${id}/cerrar`, { method: "PATCH" });
export const anularOrdenElaboracion = (id) => _planta(`/elaboracion/${id}/anular`, { method: "PATCH" });
export const obtenerOrdenesEnvio = () => _planta("/envios");
export const crearOrdenEnvio = (data) => _planta("/envios", { method: "POST", body: data });
export const anularOrdenEnvio = (id) => _planta(`/envios/${id}/anular`, { method: "PATCH" });

// ── Productos de la avícola (2026-11-04): pollo entero, trozado, huevo y
// pollitos. Los administra la avícola; Forratuc los vende con su código.
export const obtenerProductosAvicola = async () => {
  const response = await fetch(`${API_URL}/productos-avicola`, { headers: getAuthHeaders() });
  return handleResponse(response);
};

export const obtenerConstantesProductosAvicola = async () => {
  const response = await fetch(`${API_URL}/productos-avicola/constantes`, { headers: getAuthHeaders() });
  return handleResponse(response);
};

// id null = alta: { rubro, codigo, nombre, especie, calibre | tipo, claseTrozado | tiposStock }.
// Edición: { codigo, nombre, activo [, tiposStock] }.
export const guardarProductoAvicola = async (id, data) => {
  const response = await fetch(`${API_URL}/productos-avicola${id ? `/${id}` : ""}`, {
    method: id ? "PUT" : "POST", headers: getAuthHeaders(), body: JSON.stringify(data),
  });
  return handleResponse(response);
};

// ── Listas de precios de Forratuc (2026-10-29): de precios o % de descuento sobre otra.
export const obtenerCatalogoPreciosForratuc = async () => {
  const response = await fetch(`${API_URL}/listas-precios-forratuc/catalogo`, { headers: getAuthHeaders() });
  return handleResponse(response);
};

// Cada lista trae `preciosResueltos` ({ item: precio }), ya con el descuento aplicado.
export const obtenerListasPreciosForratuc = async () => {
  const response = await fetch(`${API_URL}/listas-precios-forratuc`, { headers: getAuthHeaders() });
  return handleResponse(response);
};

// data: { nombre, tipo: "precios"|"descuento", precios: [{ item, precio }], porcentaje, clientes } (el % va siempre sobre "Precio de lista")
export const guardarListaPreciosForratuc = async (id, data) => {
  const response = await fetch(`${API_URL}/listas-precios-forratuc${id ? `/${id}` : ""}`, {
    method: id ? "PUT" : "POST", headers: getAuthHeaders(), body: JSON.stringify(data),
  });
  return handleResponse(response);
};

// La lista del cliente (2026-11-26): se elige en su primera venta y queda guardada.
export const asignarListaClienteForratuc = async (clienteId, lista) => {
  const response = await fetch(`${API_URL}/listas-precios-forratuc/clientes/${clienteId}`, {
    method: "PUT", headers: getAuthHeaders(), body: JSON.stringify({ lista: lista || null }),
  });
  return handleResponse(response);
};

export const eliminarListaPreciosForratuc = async (id) => {
  const response = await fetch(`${API_URL}/listas-precios-forratuc/${id}`, {
    method: "DELETE", headers: getAuthHeaders(),
  });
  return handleResponse(response);
};

// ── Listas de precios de la Avícola (2026-12-08): pollo, trozado, huevo y pollitos.
export const obtenerCatalogoPreciosAvicola = async () => {
  const response = await fetch(`${API_URL}/listas-precios-avicola/catalogo`, { headers: getAuthHeaders() });
  return handleResponse(response);
};

export const obtenerListasPreciosAvicola = async () => {
  const response = await fetch(`${API_URL}/listas-precios-avicola`, { headers: getAuthHeaders() });
  return handleResponse(response);
};

export const guardarListaPreciosAvicola = async (id, data) => {
  const response = await fetch(`${API_URL}/listas-precios-avicola${id ? `/${id}` : ""}`, {
    method: id ? "PUT" : "POST", headers: getAuthHeaders(), body: JSON.stringify(data),
  });
  return handleResponse(response);
};

export const eliminarListaPreciosAvicola = async (id) => {
  const response = await fetch(`${API_URL}/listas-precios-avicola/${id}`, {
    method: "DELETE", headers: getAuthHeaders(),
  });
  return handleResponse(response);
};

// ── Caja de Forratuc por usuario, con apertura y cierre (2026-11-20). Cada uno
// maneja la suya; el superadmin ve todas. Sin caja abierta no se vende ni se cobra.
const pedirCaja = async (ruta = "", { method = "GET", body } = {}) => {
  const response = await fetch(`${API_URL}/caja-forratuc${ruta}`, {
    method, headers: getAuthHeaders(), ...(body ? { body: JSON.stringify(body) } : {}),
  });
  return handleResponse(response);
};
// { abierta: caja | null, inicioPropuesto: { numero, cerradaEn, conteo } | null, billetes, tiposConteo }
export const obtenerMiCajaForratuc = () => pedirCaja("/mia");
// { conteos: { inicio: [{ billete, cantidad }] }, observaciones }
export const abrirCajaForratuc = (data) => pedirCaja("/abrir", { method: "POST", body: data });
export const obtenerCajaForratuc = (id) => pedirCaja(`/${id}`);
// { desde, hasta, usuario } (fechas "YYYY-MM-DD")
export const listarCajasForratuc = (filtros = {}) =>
  pedirCaja(`?${new URLSearchParams(Object.entries(filtros).filter(([, v]) => v))}`);
// { conteos: { bolsa, cierre }, gastos, observaciones }
export const guardarConteoCajaForratuc = (id, data) => pedirCaja(`/${id}`, { method: "PUT", body: data });
export const cerrarCajaForratuc = (id, data) => pedirCaja(`/${id}/cerrar`, { method: "POST", body: data });
export const reabrirCajaForratuc = (id) => pedirCaja(`/${id}/reabrir`, { method: "POST" });

// ── Rendición de pollitos (2026-12-17): otra caja por usuario, la de lo que se
// cobra al entregar pollitos. Mismas respuestas que la caja de Forratuc; los cobros
// son RCA- de la cuenta corriente de la Avícola.
const pedirCajaPollitos = async (ruta = "", { method = "GET", body } = {}) => {
  const response = await fetch(`${API_URL}/caja-pollitos${ruta}`, {
    method, headers: getAuthHeaders(), ...(body ? { body: JSON.stringify(body) } : {}),
  });
  return handleResponse(response);
};
export const obtenerMiCajaPollitos = () => pedirCajaPollitos("/mia");
export const abrirCajaPollitos = (data) => pedirCajaPollitos("/abrir", { method: "POST", body: data });
export const obtenerCajaPollitos = (id) => pedirCajaPollitos(`/${id}`);
export const listarCajasPollitos = (filtros = {}) =>
  pedirCajaPollitos(`?${new URLSearchParams(Object.entries(filtros).filter(([, v]) => v))}`);
export const guardarConteoCajaPollitos = (id, data) => pedirCajaPollitos(`/${id}`, { method: "PUT", body: data });
export const cerrarCajaPollitos = (id, data) => pedirCajaPollitos(`/${id}/cerrar`, { method: "POST", body: data });
export const reabrirCajaPollitos = (id) => pedirCajaPollitos(`/${id}/reabrir`, { method: "POST" });
// { ordenes: [{ comprobante, numero, cliente, pollitos, precioUnitario, total, pagado, pendiente, sinPrecio }], medios }
export const obtenerPorCobrarPollitos = (dias) => pedirCajaPollitos(`/por-cobrar${dias ? `?dias=${dias}` : ""}`);
// { comprobante, pagos: [{ medio, importe, operacion }], observaciones } → { cobro, caja }
export const cobrarOrdenPollitos = (data) => pedirCajaPollitos("/cobrar", { method: "POST", body: data });
export const anularCobroRendicionPollitos = (id, motivo) =>
  pedirCajaPollitos(`/cobros/${id}/anular`, { method: "POST", body: { motivo } });

// Borra una salida de mostrador (devuelve el stock a la cámara).
export const eliminarSalidaMostrador = async (id) => {
  const response = await fetch(`${API_URL}/ventas-mostrador/${id}`, {
    method: "DELETE", headers: getAuthHeaders(),
  });
  return handleResponse(response);
};

export const obtenerEnviosCamara = async () => {
  const response = await fetch(`${API_URL}/envios-camara`, { headers: getAuthHeaders() });
  return handleResponse(response);
};

// Corrige un envío ya cargado. El backend mueve solo la DIFERENCIA de stock
// contra lo que tenía guardado; no se puede cambiar origen/destino.
export const editarEnvioCamara = async (id, data) => {
  const response = await fetch(`${API_URL}/envios-camara/${id}`, {
    method: "PUT", headers: getAuthHeaders(), body: JSON.stringify(data),
  });
  return handleResponse(response);
};

export const eliminarEnvioCamara = async (id) => {
  const response = await fetch(`${API_URL}/envios-camara/${id}`, {
    method: "DELETE", headers: getAuthHeaders(),
  });
  return handleResponse(response);
};

// Frigorifico prepara un envío pendiente (Cañete→Trigotuc) y lo entrega al chofer.
export const prepararEnvioCamara = async (id) => {
  const response = await fetch(`${API_URL}/envios-camara/${id}/preparar`, {
    method: "PATCH", headers: getAuthHeaders(),
  });
  return handleResponse(response);
};

// Granja recibe un envío pendiente (Cañete→Trigotuc): ingresa el stock a Trigotuc.
export const recibirEnvioCamara = async (id) => {
  const response = await fetch(`${API_URL}/envios-camara/${id}/recibir`, {
    method: "PATCH", headers: getAuthHeaders(),
  });
  return handleResponse(response);
};

// ============= DESPACHOS FRIGORIFICO =============

export const obtenerDespachosFrigorifico = async (filtros = {}) => {
  const params = new URLSearchParams();
  if (filtros.chofer)    params.append("chofer",    filtros.chofer);
  if (filtros.modalidad) params.append("modalidad", filtros.modalidad);
  if (filtros.estado)    params.append("estado",    filtros.estado);
  const qs = params.toString();
  const response = await fetch(`${API_URL}/despachos-frigorifico${qs ? `?${qs}` : ""}`, { headers: getAuthHeaders() });
  return handleResponse(response);
};

export const obtenerStockDisponibleFrigorifico = async (camara, excluirId) => {
  const params = new URLSearchParams({ camara });
  if (excluirId) params.append("excluir", excluirId);
  const response = await fetch(`${API_URL}/despachos-frigorifico/stock-disponible?${params.toString()}`, {
    headers: getAuthHeaders(),
  });
  return handleResponse(response);
};

export const crearDespachoFrigorifico = async (data) => {
  const response = await fetch(`${API_URL}/despachos-frigorifico`, {
    method: "POST", headers: getAuthHeaders(), body: JSON.stringify(data),
  });
  return handleResponse(response);
};

export const actualizarDespachoFrigorifico = async (id, data) => {
  const response = await fetch(`${API_URL}/despachos-frigorifico/${id}`, {
    method: "PUT", headers: getAuthHeaders(), body: JSON.stringify(data),
  });
  return handleResponse(response);
};

export const completarDespachoFrigorifico = async (id, data = {}) => {
  const response = await fetch(`${API_URL}/despachos-frigorifico/${id}/completar`, {
    method: "PATCH", headers: getAuthHeaders(), body: JSON.stringify(data),
  });
  return handleResponse(response);
};

export const liberarDespachoFrigorifico = async (id) => {
  const response = await fetch(`${API_URL}/despachos-frigorifico/${id}/liberar`, {
    method: "POST", headers: getAuthHeaders(),
  });
  return handleResponse(response);
};

export const revertirDespachoFrigorifico = async (id) => {
  const response = await fetch(`${API_URL}/despachos-frigorifico/${id}/revertir`, {
    method: "PATCH", headers: getAuthHeaders(),
  });
  return handleResponse(response);
};

export const eliminarDespachoFrigorifico = async (id) => {
  const response = await fetch(`${API_URL}/despachos-frigorifico/${id}`, {
    method: "DELETE", headers: getAuthHeaders(),
  });
  return handleResponse(response);
};

// confirmarCargaDespacho / confirmarEntregaDespacho se dieron de baja junto con
// "Cargas Camión": las llamaba solo esa pantalla. Los endpoints siguen vivos en
// el backend por si el flujo de choferes vuelve.

// ============= AUDIT LOG =============

export const obtenerAuditLog = async (filtros = {}) => {
  const params = new URLSearchParams();
  if (filtros.area)          params.append("area",          filtros.area);
  if (filtros.entidad)       params.append("entidad",       filtros.entidad);
  if (filtros.accion)        params.append("accion",        filtros.accion);
  if (filtros.nombreUsuario) params.append("nombreUsuario", filtros.nombreUsuario);
  if (filtros.rolUsuario)    params.append("rolUsuario",    filtros.rolUsuario);
  if (filtros.fechaDesde)    params.append("fechaDesde",    filtros.fechaDesde);
  if (filtros.fechaHasta)    params.append("fechaHasta",    filtros.fechaHasta);
  const response = await fetch(`${API_URL}/audit-log?${params.toString()}`, { headers: getAuthHeaders() });
  return handleResponse(response);
};

// ============= DECOMISADOS =============

export const obtenerDecomisados = async (filtros = {}) => {
  const params = new URLSearchParams();
  if (filtros.loteId) params.append("loteId", filtros.loteId);
  const response = await fetch(`${API_URL}/decomisados?${params.toString()}`, { headers: getAuthHeaders() });
  return handleResponse(response);
};

export const crearDecomisado = async (data) => {
  const response = await fetch(`${API_URL}/decomisados`, {
    method: "POST", headers: getAuthHeaders(), body: JSON.stringify(data),
  });
  return handleResponse(response);
};

export const eliminarDecomisado = async (id) => {
  const response = await fetch(`${API_URL}/decomisados/${id}`, {
    method: "DELETE", headers: getAuthHeaders(),
  });
  return handleResponse(response);
};

// ============= CAMIONES =============

export const obtenerCamiones = async () => {
  const response = await fetch(`${API_URL}/camiones`, { headers: getAuthHeaders() });
  return handleResponse(response);
};

export const obtenerChoferes = async () => {
  const response = await fetch(`${API_URL}/camiones/choferes`, { headers: getAuthHeaders() });
  return handleResponse(response);
};

export const crearChofer = async (data) => {
  const response = await fetch(`${API_URL}/camiones/choferes`, {
    method: "POST", headers: getAuthHeaders(), body: JSON.stringify(data),
  });
  return handleResponse(response);
};

export const eliminarChofer = async (id) => {
  const response = await fetch(`${API_URL}/camiones/choferes/${id}`, {
    method: "DELETE", headers: getAuthHeaders(),
  });
  return handleResponse(response);
};

export const crearCamion = async (data) => {
  const response = await fetch(`${API_URL}/camiones`, {
    method: "POST", headers: getAuthHeaders(), body: JSON.stringify(data),
  });
  return handleResponse(response);
};

export const actualizarCamion = async (id, data) => {
  const response = await fetch(`${API_URL}/camiones/${id}`, {
    method: "PUT", headers: getAuthHeaders(), body: JSON.stringify(data),
  });
  return handleResponse(response);
};

export const eliminarCamion = async (id) => {
  const response = await fetch(`${API_URL}/camiones/${id}`, {
    method: "DELETE", headers: getAuthHeaders(),
  });
  return handleResponse(response);
};

// ============= GRANJA (CRIANZA) =============

export const obtenerLotesGranja = async (params = {}) => {
  const qs = new URLSearchParams(params).toString();
  const response = await fetch(`${API_URL}/lotes-granja${qs ? `?${qs}` : ""}`, { headers: getAuthHeaders() });
  return handleResponse(response);
};

export const obtenerLoteGranjaPorId = async (id) => {
  const response = await fetch(`${API_URL}/lotes-granja/${id}`, { headers: getAuthHeaders() });
  return handleResponse(response);
};

// Historial de movimientos reconstruido de un lote/galpón (solo superadmin)
export const obtenerMovimientosGalpon = async (loteId) => {
  const response = await fetch(`${API_URL}/lotes-granja/${loteId}/movimientos`, { headers: getAuthHeaders() });
  return handleResponse(response);
};

export const crearLoteGranja = async (data) => {
  const response = await fetch(`${API_URL}/lotes-granja`, {
    method: "POST", headers: getAuthHeaders(), body: JSON.stringify(data),
  });
  return handleResponse(response);
};

export const registrarPesajeGranja = async (id, data) => {
  const response = await fetch(`${API_URL}/lotes-granja/${id}/pesaje`, {
    method: "POST", headers: getAuthHeaders(), body: JSON.stringify(data),
  });
  return handleResponse(response);
};

export const registrarMortandadGranja = async (id, data) => {
  const response = await fetch(`${API_URL}/lotes-granja/${id}/mortandad`, {
    method: "POST", headers: getAuthHeaders(), body: JSON.stringify(data),
  });
  return handleResponse(response);
};

export const editarPesajeGranja = async (id, pesajeId, data) => {
  const response = await fetch(`${API_URL}/lotes-granja/${id}/pesaje/${pesajeId}`, {
    method: "PUT", headers: getAuthHeaders(), body: JSON.stringify(data),
  });
  return handleResponse(response);
};

export const eliminarPesajeGranja = async (id, pesajeId) => {
  const response = await fetch(`${API_URL}/lotes-granja/${id}/pesaje/${pesajeId}`, {
    method: "DELETE", headers: getAuthHeaders(),
  });
  return handleResponse(response);
};

export const editarMortandadGranja = async (id, mortandadId, data) => {
  const response = await fetch(`${API_URL}/lotes-granja/${id}/mortandad/${mortandadId}`, {
    method: "PUT", headers: getAuthHeaders(), body: JSON.stringify(data),
  });
  return handleResponse(response);
};

export const eliminarMortandadGranja = async (id, mortandadId) => {
  const response = await fetch(`${API_URL}/lotes-granja/${id}/mortandad/${mortandadId}`, {
    method: "DELETE", headers: getAuthHeaders(),
  });
  return handleResponse(response);
};

export const mudarPollosGranja = async (data) => {
  const response = await fetch(`${API_URL}/lotes-granja/mudar`, {
    method: "POST", headers: getAuthHeaders(), body: JSON.stringify(data),
  });
  return handleResponse(response);
};

export const registrarEgresoGranja = async (id, data) => {
  const response = await fetch(`${API_URL}/lotes-granja/${id}/egreso`, {
    method: "POST", headers: getAuthHeaders(), body: JSON.stringify(data),
  });
  return handleResponse(response);
};

export const actualizarLoteGranja = async (id, data) => {
  const response = await fetch(`${API_URL}/lotes-granja/${id}`, {
    method: "PUT", headers: getAuthHeaders(), body: JSON.stringify(data),
  });
  return handleResponse(response);
};

export const eliminarLoteGranja = async (id) => {
  const response = await fetch(`${API_URL}/lotes-granja/${id}`, {
    method: "DELETE", headers: getAuthHeaders(),
  });
  return handleResponse(response);
};

// ============= PEDIDOS INGRESO POLLITOS =============

export const listarPedidosIngresoPollitos = async (params = {}) => {
  const qs = new URLSearchParams(params).toString();
  const response = await fetch(`${API_URL}/pedidos-ingreso-pollitos${qs ? `?${qs}` : ""}`, { headers: getAuthHeaders() });
  return handleResponse(response);
};

export const crearPedidoIngresoPollitos = async (data) => {
  const response = await fetch(`${API_URL}/pedidos-ingreso-pollitos`, {
    method: "POST", headers: getAuthHeaders(), body: JSON.stringify(data),
  });
  return handleResponse(response);
};

export const confirmarPedidoIngresoPollitos = async (id, data) => {
  const response = await fetch(`${API_URL}/pedidos-ingreso-pollitos/${id}/confirmar`, {
    method: "PATCH", headers: getAuthHeaders(), body: JSON.stringify(data),
  });
  return handleResponse(response);
};

export const cancelarPedidoIngresoPollitos = async (id) => {
  const response = await fetch(`${API_URL}/pedidos-ingreso-pollitos/${id}/cancelar`, {
    method: "PATCH", headers: getAuthHeaders(),
  });
  return handleResponse(response);
};

// ============= VENTAS GRANJA (GORDOS) =============

export const obtenerVentasGranja = async () => {
  const response = await fetch(`${API_URL}/ventas-granja`, { headers: getAuthHeaders() });
  return handleResponse(response);
};

export const emitirVentaGranja = async (ordenId, data) => {
  const response = await fetch(`${API_URL}/ventas-granja/desde-orden/${ordenId}`, {
    method: "POST", headers: getAuthHeaders(), body: JSON.stringify(data),
  });
  return handleResponse(response);
};

export const eliminarVentaGranja = async (id) => {
  const response = await fetch(`${API_URL}/ventas-granja/${id}`, {
    method: "DELETE", headers: getAuthHeaders(),
  });
  return handleResponse(response);
};

// ============= ÓRDENES DE CARGA =============

export const obtenerOrdenesCarga = async (filtros = {}) => {
  const params = new URLSearchParams();
  if (filtros.estado) params.append("estado", filtros.estado);
  if (filtros.granja) params.append("granja", filtros.granja);
  if (filtros.tipo)   params.append("tipo",   filtros.tipo);
  const response = await fetch(`${API_URL}/ordenes-carga?${params}`, { headers: getAuthHeaders() });
  return handleResponse(response);
};

export const obtenerOrdenCargaPorId = async (id) => {
  const response = await fetch(`${API_URL}/ordenes-carga/${id}`, { headers: getAuthHeaders() });
  return handleResponse(response);
};

export const crearOrdenCarga = async (data) => {
  const response = await fetch(`${API_URL}/ordenes-carga`, {
    method: "POST", headers: getAuthHeaders(), body: JSON.stringify(data),
  });
  return handleResponse(response);
};

export const actualizarOrdenCarga = async (id, data) => {
  const response = await fetch(`${API_URL}/ordenes-carga/${id}`, {
    method: "PUT", headers: getAuthHeaders(), body: JSON.stringify(data),
  });
  return handleResponse(response);
};

export const enviarOrdenCarga = async (id) => {
  const response = await fetch(`${API_URL}/ordenes-carga/${id}/enviar`, {
    method: "PUT", headers: getAuthHeaders(),
  });
  return handleResponse(response);
};

export const entregarOrdenCarga = async (id, data) => {
  const response = await fetch(`${API_URL}/ordenes-carga/${id}/entregar`, {
    method: "PUT", headers: getAuthHeaders(), body: JSON.stringify(data),
  });
  return handleResponse(response);
};

export const eliminarOrdenCarga = async (id) => {
  const response = await fetch(`${API_URL}/ordenes-carga/${id}`, {
    method: "DELETE", headers: getAuthHeaders(),
  });
  return handleResponse(response);
};

export const liberarOrdenCarga = async (id) => {
  const response = await fetch(`${API_URL}/ordenes-carga/${id}/liberar`, {
    method: "POST", headers: getAuthHeaders(),
  });
  return handleResponse(response);
};

export const revertirOrdenCarga = async (id) => {
  const response = await fetch(`${API_URL}/ordenes-carga/${id}/revertir`, {
    method: "PUT", headers: getAuthHeaders(),
  });
  return handleResponse(response);
};

// ============= REMITOS GRANJA =============

export const obtenerRemitoGranjaPorId = async (id) => {
  const response = await fetch(`${API_URL}/remitos-granja/${id}`, { headers: getAuthHeaders() });
  return handleResponse(response);
};

export const obtenerRemitosGranja = async (filtros = {}) => {
  const params = new URLSearchParams();
  if (filtros.estado) params.append("estado", filtros.estado);
  const response = await fetch(`${API_URL}/remitos-granja?${params}`, { headers: getAuthHeaders() });
  return handleResponse(response);
};

export const crearRemitoGranja = async (data) => {
  const response = await fetch(`${API_URL}/remitos-granja`, {
    method: "POST", headers: getAuthHeaders(), body: JSON.stringify(data),
  });
  return handleResponse(response);
};

export const confirmarRecepcionRemito = async (id, data) => {
  const response = await fetch(`${API_URL}/remitos-granja/${id}/recepcion`, {
    method: "PATCH", headers: getAuthHeaders(), body: JSON.stringify(data),
  });
  return handleResponse(response);
};

export const eliminarRemitoGranja = async (id) => {
  const response = await fetch(`${API_URL}/remitos-granja/${id}`, {
    method: "DELETE", headers: getAuthHeaders(),
  });
  return handleResponse(response);
};

export const ingresarLoteDesdeRemito = async (id, data) => {
  const response = await fetch(`${API_URL}/remitos-granja/${id}/ingreso-lote`, {
    method: "POST", headers: getAuthHeaders(), body: JSON.stringify(data),
  });
  return handleResponse(response);
};

// ============= STOCK EMPAQUE =============

export const obtenerStockEstadisticas = async () => {
  const response = await fetch(`${API_URL}/stock-empaque/estadisticas`, { headers: getAuthHeaders() });
  return handleResponse(response);
};

export const obtenerStockArticulos = async () => {
  const response = await fetch(`${API_URL}/stock-empaque/articulos`, { headers: getAuthHeaders() });
  return handleResponse(response);
};

export const crearStockArticulo = async (data) => {
  const response = await fetch(`${API_URL}/stock-empaque/articulos`, {
    method: "POST", headers: getAuthHeaders(), body: JSON.stringify(data),
  });
  return handleResponse(response);
};

export const actualizarStockArticulo = async (id, data) => {
  const response = await fetch(`${API_URL}/stock-empaque/articulos/${id}`, {
    method: "PUT", headers: getAuthHeaders(), body: JSON.stringify(data),
  });
  return handleResponse(response);
};

export const eliminarStockArticulo = async (id) => {
  const response = await fetch(`${API_URL}/stock-empaque/articulos/${id}`, {
    method: "DELETE", headers: getAuthHeaders(),
  });
  return handleResponse(response);
};

export const obtenerStockMovimientos = async (articuloId) => {
  const response = await fetch(`${API_URL}/stock-empaque/movimientos/${articuloId}`, { headers: getAuthHeaders() });
  return handleResponse(response);
};

export const consumirStockLote = async (data) => {
  const response = await fetch(`${API_URL}/stock-empaque/consumo-lote`, {
    method: "POST", headers: getAuthHeaders(), body: JSON.stringify(data),
  });
  return handleResponse(response);
};

export const registrarStockMovimiento = async (data) => {
  const response = await fetch(`${API_URL}/stock-empaque/movimientos`, {
    method: "POST", headers: getAuthHeaders(), body: JSON.stringify(data),
  });
  return handleResponse(response);
};

export const obtenerProveedoresEmpaque = async () => {
  const response = await fetch(`${API_URL}/stock-empaque/proveedores`, { headers: getAuthHeaders() });
  return handleResponse(response);
};

export const crearProveedorEmpaque = async (data) => {
  const response = await fetch(`${API_URL}/stock-empaque/proveedores`, {
    method: "POST", headers: getAuthHeaders(), body: JSON.stringify(data),
  });
  return handleResponse(response);
};

export const actualizarProveedorEmpaque = async (id, data) => {
  const response = await fetch(`${API_URL}/stock-empaque/proveedores/${id}`, {
    method: "PUT", headers: getAuthHeaders(), body: JSON.stringify(data),
  });
  return handleResponse(response);
};

export const eliminarProveedorEmpaque = async (id) => {
  const response = await fetch(`${API_URL}/stock-empaque/proveedores/${id}`, {
    method: "DELETE", headers: getAuthHeaders(),
  });
  return handleResponse(response);
};

// ============= PUSH NOTIFICATIONS =============

export const obtenerVapidKey = async () => {
  const response = await fetch(`${API_URL}/push/vapid-key`);
  return handleResponse(response, false);
};

export const suscribirPush = async (subscription) => {
  const response = await fetch(`${API_URL}/push`, {
    method: "POST", headers: getAuthHeaders(), body: JSON.stringify(subscription),
  });
  return handleResponse(response);
};

export const desuscribirPush = async (endpoint) => {
  const response = await fetch(`${API_URL}/push`, {
    method: "DELETE", headers: getAuthHeaders(), body: JSON.stringify({ endpoint }),
  });
  return handleResponse(response);
};

export const estadoPush = async () => {
  const response = await fetch(`${API_URL}/push/estado`, { headers: getAuthHeaders() });
  return handleResponse(response);
};

export const testPush = async () => {
  const response = await fetch(`${API_URL}/push/test`, {
    method: "POST", headers: getAuthHeaders(), body: JSON.stringify({}),
  });
  return handleResponse(response);
};

// Historial de movimientos de stock de cámara (solo superadmin).
export const obtenerMovimientosCamara = async (filtros = {}) => {
  const params = new URLSearchParams(
    Object.entries(filtros).filter(([, v]) => v != null && v !== "")
  );
  const qs = params.toString();
  const response = await fetch(`${API_URL}/movimientos-camara${qs ? `?${qs}` : ""}`, {
    headers: getAuthHeaders(),
  });
  return handleResponse(response);
};

// ── Trozado de enteros en la cámara de Cañete (2026-11-11) ──────────────────
export const obtenerLotesParaTrozar = async () => {
  const response = await fetch(`${API_URL}/trozados-camara/lotes`, { headers: getAuthHeaders() });
  return handleResponse(response);
};

export const obtenerTrozadosCamara = async (filtros = {}) => {
  const qs = new URLSearchParams(
    Object.entries(filtros).filter(([, v]) => v != null && v !== "")
  ).toString();
  const response = await fetch(`${API_URL}/trozados-camara${qs ? `?${qs}` : ""}`, {
    headers: getAuthHeaders(),
  });
  return handleResponse(response);
};

export const crearTrozadoCamara = async (data) => {
  const response = await fetch(`${API_URL}/trozados-camara`, {
    method: "POST", headers: getAuthHeaders(), body: JSON.stringify(data),
  });
  return handleResponse(response);
};

export const anularTrozadoCamara = async (id, motivo) => {
  const response = await fetch(`${API_URL}/trozados-camara/${id}/anular`, {
    method: "PATCH", headers: getAuthHeaders(), body: JSON.stringify({ motivo }),
  });
  return handleResponse(response);
};

// Reserva para trozar (2026-11-11): { lotes: [{ lote, enteros: [{ calibre, cajones }] }] }
export const obtenerLotesReservaTrozado = async () => {
  const response = await fetch(`${API_URL}/trozados-camara/reserva/lotes`, { headers: getAuthHeaders() });
  return handleResponse(response);
};

export const reservarParaTrozar = async (data) => {
  const response = await fetch(`${API_URL}/trozados-camara/reserva`, {
    method: "POST", headers: getAuthHeaders(), body: JSON.stringify(data),
  });
  return handleResponse(response);
};

export const liberarReservaTrozado = async (data) => {
  const response = await fetch(`${API_URL}/trozados-camara/reserva/liberar`, {
    method: "POST", headers: getAuthHeaders(), body: JSON.stringify(data),
  });
  return handleResponse(response);
};

// ── Envío a render desde la cámara de Cañete (2026-11-11) ───────────────────
export const obtenerLotesParaRender = async () => {
  const response = await fetch(`${API_URL}/render-camara/lotes`, { headers: getAuthHeaders() });
  return handleResponse(response);
};

export const obtenerEnviosRender = async (filtros = {}) => {
  const qs = new URLSearchParams(
    Object.entries(filtros).filter(([, v]) => v != null && v !== "")
  ).toString();
  const response = await fetch(`${API_URL}/render-camara${qs ? `?${qs}` : ""}`, {
    headers: getAuthHeaders(),
  });
  return handleResponse(response);
};

export const crearEnvioRender = async (data) => {
  const response = await fetch(`${API_URL}/render-camara`, {
    method: "POST", headers: getAuthHeaders(), body: JSON.stringify(data),
  });
  return handleResponse(response);
};

export const anularEnvioRender = async (id, motivo) => {
  const response = await fetch(`${API_URL}/render-camara/${id}/anular`, {
    method: "PATCH", headers: getAuthHeaders(), body: JSON.stringify({ motivo }),
  });
  return handleResponse(response);
};

// ============= REPRODUCTORES (galpones de postura + incubación) =============
// Sección hermana de Granja y Frigorífico. Flujo: lote reproductor → recría →
// postura (semana 24) → recolección diaria → incubadora (18 días) → nacedora
// (3 días) → pollitos. Los tres descartes del camino van a venta.

const buildQuery = (filtros = {}) => {
  const params = new URLSearchParams(
    Object.entries(filtros).filter(([, v]) => v != null && v !== "")
  );
  const s = params.toString();
  return s ? `?${s}` : "";
};

// ── Constantes del módulo (galpones, capacidad, unidades de huevo) ──
export const obtenerConstantesReproductores = async () => {
  const response = await fetch(`${API_URL}/lotes-reproductores/constantes`, {
    headers: getAuthHeaders(),
  });
  return handleResponse(response);
};

// ── Lotes reproductores ──
export const obtenerLotesReproductores = async (filtros = {}) => {
  const response = await fetch(`${API_URL}/lotes-reproductores${buildQuery(filtros)}`, {
    headers: getAuthHeaders(),
  });
  return handleResponse(response);
};

export const obtenerLotesEnProduccion = async () => {
  const response = await fetch(`${API_URL}/lotes-reproductores/en-produccion`, {
    headers: getAuthHeaders(),
  });
  return handleResponse(response);
};

export const crearLoteReproductor = async (data) => {
  const response = await fetch(`${API_URL}/lotes-reproductores`, {
    method: "POST", headers: getAuthHeaders(), body: JSON.stringify(data),
  });
  return handleResponse(response);
};

export const actualizarLoteReproductor = async (id, data) => {
  const response = await fetch(`${API_URL}/lotes-reproductores/${id}`, {
    method: "PUT", headers: getAuthHeaders(), body: JSON.stringify(data),
  });
  return handleResponse(response);
};

export const mudarLoteAPostura = async (id, data) => {
  const response = await fetch(`${API_URL}/lotes-reproductores/${id}/mudar-postura`, {
    method: "POST", headers: getAuthHeaders(), body: JSON.stringify(data),
  });
  return handleResponse(response);
};

export const eliminarLoteReproductor = async (id) => {
  const response = await fetch(`${API_URL}/lotes-reproductores/${id}`, {
    method: "DELETE", headers: getAuthHeaders(),
  });
  return handleResponse(response);
};

// ── Mortandad y pesajes (siempre por sexo) ──
export const registrarMortandadReproductor = async (id, data) => {
  const response = await fetch(`${API_URL}/lotes-reproductores/${id}/mortandad`, {
    method: "POST", headers: getAuthHeaders(), body: JSON.stringify(data),
  });
  return handleResponse(response);
};

export const editarMortandadReproductor = async (id, mortandadId, data) => {
  const response = await fetch(`${API_URL}/lotes-reproductores/${id}/mortandad/${mortandadId}`, {
    method: "PUT", headers: getAuthHeaders(), body: JSON.stringify(data),
  });
  return handleResponse(response);
};

export const eliminarMortandadReproductor = async (id, mortandadId) => {
  const response = await fetch(`${API_URL}/lotes-reproductores/${id}/mortandad/${mortandadId}`, {
    method: "DELETE", headers: getAuthHeaders(),
  });
  return handleResponse(response);
};

// Traslado de aves entre planteles (2026-10-27): no es mortandad.
export const trasladarAvesReproductor = async (data) => {
  const response = await fetch(`${API_URL}/lotes-reproductores/traslados`, {
    method: "POST", headers: getAuthHeaders(), body: JSON.stringify(data),
  });
  return handleResponse(response);
};

export const eliminarTrasladoReproductor = async (id, trasladoId) => {
  const response = await fetch(`${API_URL}/lotes-reproductores/${id}/traslado/${trasladoId}`, {
    method: "DELETE", headers: getAuthHeaders(),
  });
  return handleResponse(response);
};

export const registrarPesajeReproductor = async (id, data) => {
  const response = await fetch(`${API_URL}/lotes-reproductores/${id}/pesaje`, {
    method: "POST", headers: getAuthHeaders(), body: JSON.stringify(data),
  });
  return handleResponse(response);
};

export const editarPesajeReproductor = async (id, pesajeId, data) => {
  const response = await fetch(`${API_URL}/lotes-reproductores/${id}/pesaje/${pesajeId}`, {
    method: "PUT", headers: getAuthHeaders(), body: JSON.stringify(data),
  });
  return handleResponse(response);
};

export const eliminarPesajeReproductor = async (id, pesajeId) => {
  const response = await fetch(`${API_URL}/lotes-reproductores/${id}/pesaje/${pesajeId}`, {
    method: "DELETE", headers: getAuthHeaders(),
  });
  return handleResponse(response);
};

export const registrarControlSemanalReproductor = async (id, data) => {
  const response = await fetch(`${API_URL}/lotes-reproductores/${id}/control-semanal`, {
    method: "POST", headers: getAuthHeaders(), body: JSON.stringify(data),
  });
  return handleResponse(response);
};

export const editarControlSemanalReproductor = async (id, controlId, data) => {
  const response = await fetch(`${API_URL}/lotes-reproductores/${id}/control-semanal/${controlId}`, {
    method: "PUT", headers: getAuthHeaders(), body: JSON.stringify(data),
  });
  return handleResponse(response);
};

export const eliminarControlSemanalReproductor = async (id, controlId) => {
  const response = await fetch(`${API_URL}/lotes-reproductores/${id}/control-semanal/${controlId}`, {
    method: "DELETE", headers: getAuthHeaders(),
  });
  return handleResponse(response);
};

// ── Recolección diaria de huevos ──
export const obtenerRecoleccionesHuevos = async (filtros = {}) => {
  const response = await fetch(`${API_URL}/recolecciones-huevos${buildQuery(filtros)}`, {
    headers: getAuthHeaders(),
  });
  return handleResponse(response);
};

// Huevos API que ya están en Trigotuc, listos para incubar. Lo que sigue en la
// granja no entra acá: primero tiene que llegar con un remito.
export const obtenerStockIncubable = async () => {
  const response = await fetch(`${API_URL}/incubacion/stock-incubable`, {
    headers: getAuthHeaders(),
  });
  return handleResponse(response);
};

// Lo recolectado que todavía está en la granja, sin remitir, por plantel y tipo.
// `conPostura` (18/12): también los galpones en postura sin nada cargado (remito con faltante).
export const obtenerStockGranja = async ({ conPostura = false } = {}) => {
  const response = await fetch(`${API_URL}/recolecciones-huevos/stock-granja${conPostura ? "?conPostura=1" : ""}`, {
    headers: getAuthHeaders(),
  });
  return handleResponse(response);
};

export const obtenerResumenProduccion = async (loteId) => {
  const response = await fetch(`${API_URL}/recolecciones-huevos/resumen/${loteId}`, {
    headers: getAuthHeaders(),
  });
  return handleResponse(response);
};

export const crearRecoleccionHuevos = async (data) => {
  const response = await fetch(`${API_URL}/recolecciones-huevos`, {
    method: "POST", headers: getAuthHeaders(), body: JSON.stringify(data),
  });
  return handleResponse(response);
};

// El backend valida que no se baje por debajo de lo ya incubado o ya vendido, y
// reacomoda el stock de descarte con el nuevo número.
export const editarRecoleccionHuevos = async (id, data) => {
  const response = await fetch(`${API_URL}/recolecciones-huevos/${id}`, {
    method: "PUT", headers: getAuthHeaders(), body: JSON.stringify(data),
  });
  return handleResponse(response);
};

export const eliminarRecoleccionHuevos = async (id) => {
  const response = await fetch(`${API_URL}/recolecciones-huevos/${id}`, {
    method: "DELETE", headers: getAuthHeaders(),
  });
  return handleResponse(response);
};

// ── Remitos de huevos (granja → Trigotuc) ──
// Lo recolectado queda en stock en la granja; el remito es lo que lo mueve a
// Trigotuc. El número lo carga el usuario, del talonario de papel.
export const obtenerRemitosHuevos = async (filtros = {}) => {
  const response = await fetch(`${API_URL}/remitos-huevos${buildQuery(filtros)}`, {
    headers: getAuthHeaders(),
  });
  return handleResponse(response);
};

export const obtenerRemitoHuevosPorId = async (id) => {
  const response = await fetch(`${API_URL}/remitos-huevos/${id}`, {
    headers: getAuthHeaders(),
  });
  return handleResponse(response);
};

export const obtenerStockTrigotuc = async () => {
  const response = await fetch(`${API_URL}/remitos-huevos/stock-trigotuc`, {
    headers: getAuthHeaders(),
  });
  return handleResponse(response);
};

export const crearRemitoHuevos = async (data) => {
  const response = await fetch(`${API_URL}/remitos-huevos`, {
    method: "POST", headers: getAuthHeaders(), body: JSON.stringify(data),
  });
  return handleResponse(response);
};

// El remito no se edita: se anula y se vuelve a cargar, como el papel.
export const editarRemitoHuevos = async (id, data) => {
  const response = await fetch(`${API_URL}/remitos-huevos/${id}`, {
    method: "PUT", headers: getAuthHeaders(), body: JSON.stringify(data),
  });
  return handleResponse(response);
};

export const obtenerRemitosPendientes = async () => {
  const response = await fetch(`${API_URL}/remitos-huevos/pendientes`, {
    headers: getAuthHeaders(),
  });
  return handleResponse(response);
};

// `codigo`: el de envío del papel (solo los que dejó en viaje la granja).
// `lineas`: las cantidades controladas al validar el API (2026-12-28).
export const recibirRemitoHuevos = async (id, { codigo, lineas } = {}) => {
  const response = await fetch(`${API_URL}/remitos-huevos/${id}/recibir`, {
    method: "POST", headers: getAuthHeaders(), body: JSON.stringify({ codigo, lineas }),
  });
  return handleResponse(response);
};

export const anularRemitoHuevos = async (id, motivo) => {
  const response = await fetch(`${API_URL}/remitos-huevos/${id}/anular`, {
    method: "POST", headers: getAuthHeaders(), body: JSON.stringify({ motivo }),
  });
  return handleResponse(response);
};

// ── Incubación (incubadora → nacedora → nacimiento) ──
export const obtenerOcupacionMaquinas = async () => {
  const response = await fetch(`${API_URL}/incubacion/ocupacion`, {
    headers: getAuthHeaders(),
  });
  return handleResponse(response);
};

export const obtenerEstadoIncubadora = async () => {
  const response = await fetch(`${API_URL}/incubacion/estado`, { headers: getAuthHeaders() });
  return handleResponse(response);
};

export const obtenerStockPollitos = async () => {
  const response = await fetch(`${API_URL}/incubacion/stock-pollitos`, { headers: getAuthHeaders() });
  return handleResponse(response);
};

export const obtenerTandasIncubacion = async (filtros = {}) => {
  const response = await fetch(`${API_URL}/incubacion/tandas${buildQuery(filtros)}`, {
    headers: getAuthHeaders(),
  });
  return handleResponse(response);
};

export const crearTandaIncubacion = async (data) => {
  const response = await fetch(`${API_URL}/incubacion/tandas`, {
    method: "POST", headers: getAuthHeaders(), body: JSON.stringify(data),
  });
  return handleResponse(response);
};

// Carga en varios carros de una vez. Devuelve un array con una tanda por carro.
export const crearCargaIncubacion = async (data) => {
  const response = await fetch(`${API_URL}/incubacion/cargas`, {
    method: "POST", headers: getAuthHeaders(), body: JSON.stringify(data),
  });
  return handleResponse(response);
};

// Corrige el día de la carga ENTERA de `fecha` ("AAAA-MM-DD") a `fechaNueva`
// (2026-11-04: se cargó tarde). Devuelve { fecha, fechaNueva, tandas, planteles }.
export const corregirFechaCargaIncubacion = async (fecha, fechaNueva) => {
  const response = await fetch(`${API_URL}/incubacion/cargas/${fecha}`, {
    method: "PUT", headers: getAuthHeaders(), body: JSON.stringify({ fechaNueva }),
  });
  return handleResponse(response);
};

export const registrarTransferenciaNacedora = async (id, data) => {
  const response = await fetch(`${API_URL}/incubacion/tandas/${id}/transferencia`, {
    method: "PATCH", headers: getAuthHeaders(), body: JSON.stringify(data),
  });
  return handleResponse(response);
};

export const registrarNacimiento = async (id, data) => {
  const response = await fetch(`${API_URL}/incubacion/tandas/${id}/nacimiento`, {
    method: "PATCH", headers: getAuthHeaders(), body: JSON.stringify(data),
  });
  return handleResponse(response);
};

export const cancelarTandaIncubacion = async (id, motivo) => {
  const response = await fetch(`${API_URL}/incubacion/tandas/${id}/cancelar`, {
    method: "PATCH", headers: getAuthHeaders(), body: JSON.stringify({ motivo }),
  });
  return handleResponse(response);
};

// ── PROYECCIÓN (cruce granja + incubación) ──
// Almanaque: los cuatro carriles (huevos / nacimientos / galpones / faena) sobre
// un mismo eje de días. Las fechas vienen además como clave "AAAA-MM-DD" ya
// resuelta por el backend — posicionar SIEMPRE por clave, nunca parseando el ISO
// (el server corre en UTC y el navegador en UTC−3: se corre un día).
// Objetivo diario de faena. Es un parámetro de negocio que el cliente cambia
// cuando la planta da para más, así que vive en base y no en el código.
export const obtenerConfigFaena = async () => {
  const response = await fetch(`${API_URL}/proyeccion/config-faena`, {
    headers: getAuthHeaders(),
  });
  return handleResponse(response);
};

export const guardarConfigFaena = async (data) => {
  const response = await fetch(`${API_URL}/proyeccion/config-faena`, {
    method: "PUT",
    headers: getAuthHeaders(),
    body: JSON.stringify(data),
  });
  return handleResponse(response);
};

export const obtenerAlmanaque = async (filtros = {}) => {
  const response = await fetch(`${API_URL}/proyeccion/almanaque${buildQuery(filtros)}`, {
    headers: getAuthHeaders(),
  });
  return handleResponse(response);
};

// ── Reset del módulo Reproductores ──────────────────────────────────────────
// Deja en cero SOLO Reproductores: lotes, recolecciones, tandas, stock de huevos,
// salidas, ventas y reservas, más sus contadores. No toca Granja ni Frigorífico.
// El backend guarda un respaldo completo antes de borrar.

// Qué se borraría, sin tocar nada. Sirve para mostrarlo en la confirmación.
export const previewResetReproductores = async () => {
  const response = await fetch(`${API_URL}/reproductores/reset`, {
    headers: getAuthHeaders(),
  });
  return handleResponse(response);
};

// `confirmacion` tiene que ser exactamente "RESETEAR": lo valida el backend.
export const resetearReproductores = async (confirmacion) => {
  const response = await fetch(`${API_URL}/reproductores/reset`, {
    method: "POST",
    headers: getAuthHeaders(),
    body: JSON.stringify({ confirmacion }),
  });
  return handleResponse(response);
};

// Los 14 galpones de engorde con capacidad y si están fuera de servicio. La usan
// los selectores de galpón (ingreso de pollitos, reserva de pollitos) para no
// ofrecer uno que no puede recibir pollitos.
export const obtenerConfigGalpones = async () => {
  const response = await fetch(`${API_URL}/proyeccion/config-galpones`, {
    headers: getAuthHeaders(),
  });
  return handleResponse(response);
};

export const guardarConfigGalpon = async (data) => {
  const response = await fetch(`${API_URL}/proyeccion/config-galpones`, {
    method: "PUT", headers: getAuthHeaders(), body: JSON.stringify(data),
  });
  return handleResponse(response);
};

// ── Plan de pollitos ──
// La planilla del cliente: una fila por CARGA de incubadora, con lo que va a
// nacer, lo comprometido (clientes + engorde) y lo que queda libre para vender.
// Incluye las cargas que todavía no se hicieron, proyectadas desde los huevos.
export const obtenerPlanPollitos = async (filtros = {}) => {
  const response = await fetch(`${API_URL}/reservas-pollitos/plan${buildQuery(filtros)}`, {
    headers: getAuthHeaders(),
  });
  return handleResponse(response);
};

// Mover una carga futura a otro día ("AAAA-MM-DD"; desde el 2026-11-04 a
// cualquiera), o volverla a su día habitual con `fecha: null` (también repone una
// eliminada). Se lleva sus reservas. `fechaHabitual` = lunes/jueves o `extra:<id>`.
export const moverCargaIncubadora = async (fechaHabitual, fecha) => {
  const response = await fetch(`${API_URL}/reservas-pollitos/plan/cargas/${encodeURIComponent(fechaHabitual)}`, {
    method: "PUT", headers: getAuthHeaders(), body: JSON.stringify({ fecha }),
  });
  return handleResponse(response);
};

// Sacar una carga futura del plan (2026-11-04). Devuelve { reservasSinCarga }.
export const eliminarCargaIncubadora = async (fechaHabitual) => {
  const response = await fetch(`${API_URL}/reservas-pollitos/plan/cargas/${encodeURIComponent(fechaHabitual)}`, {
    method: "DELETE", headers: getAuthHeaders(),
  });
  return handleResponse(response);
};

// Agregar una carga tentativa en un día futuro (2026-11-04).
export const agregarCargaIncubadora = async (fecha) => {
  const response = await fetch(`${API_URL}/reservas-pollitos/plan/cargas`, {
    method: "POST", headers: getAuthHeaders(), body: JSON.stringify({ fecha }),
  });
  return handleResponse(response);
};

// ── Reserva de pollitos por tanda ──
// El reparto se arma antes de que nazcan: clientes + granjas propias contra los
// pollitos estimados de cada tanda.
//
// Sin uso en el front: el Plan de Pollitos lee `/plan`, que es esto mismo pero
// agrupado por carga. El endpoint sigue vivo en el back.
export const obtenerRepartoPollitos = async (filtros = {}) => {
  const response = await fetch(`${API_URL}/reservas-pollitos${buildQuery(filtros)}`, {
    headers: getAuthHeaders(),
  });
  return handleResponse(response);
};

export const crearReservaPollitos = async (data) => {
  const response = await fetch(`${API_URL}/reservas-pollitos`, {
    method: "POST", headers: getAuthHeaders(), body: JSON.stringify(data),
  });
  return handleResponse(response);
};

// Sin uso en el front desde que el Plan de Pollitos absorbió Asignaciones y el
// reparto de Proyección (2026-09-20). Se deja porque editar una reserva es el
// hueco que le queda al Plan: hoy solo se puede agregar o liberar.
export const actualizarReservaPollitos = async (id, data) => {
  const response = await fetch(`${API_URL}/reservas-pollitos/${id}`, {
    method: "PUT", headers: getAuthHeaders(), body: JSON.stringify(data),
  });
  return handleResponse(response);
};

export const eliminarReservaPollitos = async (id) => {
  const response = await fetch(`${API_URL}/reservas-pollitos/${id}`, {
    method: "DELETE", headers: getAuthHeaders(),
  });
  return handleResponse(response);
};

// Pasa una reserva a otra carga (2026-10-01): `{ tanda }` para llevarla a una
// carga real, `{ fechaNacimiento: "AAAA-MM-DD" }` para otro día proyectado.
export const pasarReservaPollitos = async (id, data) => {
  const response = await fetch(`${API_URL}/reservas-pollitos/${id}/pasar`, {
    method: "PUT", headers: getAuthHeaders(), body: JSON.stringify(data),
  });
  return handleResponse(response);
};

// Manda a la granja un compromiso "a engorde" de una carga nacida (2026-10-21):
// crea el pedido de Ingreso de pollitos y descuenta las tandas.
// data: { galpon, cantidad, fechaIngreso }
export const enviarReservaAGranja = async (id, data) => {
  const response = await fetch(`${API_URL}/reservas-pollitos/${id}/enviar-granja`, {
    method: "POST", headers: getAuthHeaders(), body: JSON.stringify(data),
  });
  return handleResponse(response);
};

// ── Ventas del módulo (huevos de descarte y pollitos) ──
export const descartarApiHuevos = async (data) => {
  const response = await fetch(`${API_URL}/reproductores/descarte-api`, {
    method: "POST", headers: getAuthHeaders(), body: JSON.stringify(data),
  });
  return handleResponse(response);
};

export const enviarApiAVenta = async (data) => {
  const response = await fetch(`${API_URL}/reproductores/api-a-venta`, {
    method: "POST", headers: getAuthHeaders(), body: JSON.stringify(data),
  });
  return handleResponse(response);
};

// Stock de Huevos (2026-10-04): totales + las dos cuentas corrientes, consumo y API.
export const obtenerMovimientosHuevos = async () => {
  const response = await fetch(`${API_URL}/reproductores/stock-huevos/movimientos`, { headers: getAuthHeaders() });
  return handleResponse(response);
};

export const obtenerStockHuevosDescarte = async () => {
  const response = await fetch(`${API_URL}/reproductores/stock-huevos`, { headers: getAuthHeaders() });
  return handleResponse(response);
};

// Salidas de stock sin cliente (provisorio hasta que exista el módulo de ventas)
export const obtenerSalidasHuevos = async (filtros = {}) => {
  const response = await fetch(`${API_URL}/reproductores/salidas-huevos${buildQuery(filtros)}`, {
    headers: getAuthHeaders(),
  });
  return handleResponse(response);
};

export const crearSalidaHuevos = async (data) => {
  const response = await fetch(`${API_URL}/reproductores/salidas-huevos`, {
    method: "POST", headers: getAuthHeaders(), body: JSON.stringify(data),
  });
  return handleResponse(response);
};

export const anularSalidaHuevos = async (id, motivo) => {
  const response = await fetch(`${API_URL}/reproductores/salidas-huevos/${id}/anular`, {
    method: "PATCH", headers: getAuthHeaders(), body: JSON.stringify({ motivo }),
  });
  return handleResponse(response);
};

export const obtenerVentasHuevos = async (filtros = {}) => {
  const response = await fetch(`${API_URL}/reproductores/ventas-huevos${buildQuery(filtros)}`, {
    headers: getAuthHeaders(),
  });
  return handleResponse(response);
};

export const crearVentaHuevos = async (data) => {
  const response = await fetch(`${API_URL}/reproductores/ventas-huevos`, {
    method: "POST", headers: getAuthHeaders(), body: JSON.stringify(data),
  });
  return handleResponse(response);
};

export const anularVentaHuevos = async (id, motivo) => {
  const response = await fetch(`${API_URL}/reproductores/ventas-huevos/${id}/anular`, {
    method: "PATCH", headers: getAuthHeaders(), body: JSON.stringify({ motivo }),
  });
  return handleResponse(response);
};

export const obtenerVentasPollitos = async (filtros = {}) => {
  const response = await fetch(`${API_URL}/reproductores/ventas-pollitos${buildQuery(filtros)}`, {
    headers: getAuthHeaders(),
  });
  return handleResponse(response);
};

export const crearVentaPollitos = async (data) => {
  const response = await fetch(`${API_URL}/reproductores/ventas-pollitos`, {
    method: "POST", headers: getAuthHeaders(), body: JSON.stringify(data),
  });
  return handleResponse(response);
};

export const anularVentaPollitos = async (id, motivo) => {
  const response = await fetch(`${API_URL}/reproductores/ventas-pollitos/${id}/anular`, {
    method: "PATCH", headers: getAuthHeaders(), body: JSON.stringify({ motivo }),
  });
  return handleResponse(response);
};

// ── Órdenes de carga de pollitos ────────────────────────────────────────────
// La salida del stock de nacimientos hacia un cliente: pendiente (compromete)
// → entregada (descuenta FIFO por fecha de nacimiento).

// Camión desde el Plan (2026-12-06, en desarrollo: solo superadmin): una orden por
// cliente, todas en el mismo viaje. data: { reservas: [id], patente, chofer, telefonoChofer }
export const emitirCamionPollitos = async (data) => {
  const response = await fetch(`${API_URL}/ordenes-carga-pollitos/camion`, {
    method: "POST", headers: getAuthHeaders(), body: JSON.stringify(data),
  });
  return handleResponse(response);
};

export const obtenerStockOrdenesPollitos = async () => {
  const response = await fetch(`${API_URL}/ordenes-carga-pollitos/stock`, {
    headers: getAuthHeaders(),
  });
  return handleResponse(response);
};

export const obtenerOrdenesCargaPollitos = async (filtros = {}) => {
  const response = await fetch(`${API_URL}/ordenes-carga-pollitos${buildQuery(filtros)}`, {
    headers: getAuthHeaders(),
  });
  return handleResponse(response);
};

// Enviar a faena un plantel de Reproductoras. Se lleva TODAS las aves del sexo
// elegido: la cantidad no se manda, la pone el galpón.
export const enviarPlantelAFaena = async (data) => {
  const response = await fetch(`${API_URL}/ordenes-carga/reproductoras`, {
    method: "POST", headers: getAuthHeaders(), body: JSON.stringify(data),
  });
  return handleResponse(response);
};
export const crearOrdenCargaPollitos = async (data) => {
  const response = await fetch(`${API_URL}/ordenes-carga-pollitos`, {
    method: "POST", headers: getAuthHeaders(), body: JSON.stringify(data),
  });
  return handleResponse(response);
};

export const actualizarOrdenCargaPollitos = async (id, data) => {
  const response = await fetch(`${API_URL}/ordenes-carga-pollitos/${id}`, {
    method: "PUT", headers: getAuthHeaders(), body: JSON.stringify(data),
  });
  return handleResponse(response);
};

export const entregarOrdenCargaPollitos = async (id, data = {}) => {
  const response = await fetch(`${API_URL}/ordenes-carga-pollitos/${id}/entregar`, {
    method: "PUT", headers: getAuthHeaders(), body: JSON.stringify(data),
  });
  return handleResponse(response);
};

export const anularOrdenCargaPollitos = async (id, motivo) => {
  const response = await fetch(`${API_URL}/ordenes-carga-pollitos/${id}/anular`, {
    method: "PATCH", headers: getAuthHeaders(), body: JSON.stringify({ motivo }),
  });
  return handleResponse(response);
};

// Envíos de pollitos al mostrador (2026-10-10): salen de las tandas y entran
// directo al stock del mostrador, que los vende por Salida de Mostrador.
export const obtenerEnviosPollitosMostrador = async () => {
  const response = await fetch(`${API_URL}/envios-pollitos-mostrador`, { headers: getAuthHeaders() });
  return handleResponse(response);
};

export const crearEnvioPollitosMostrador = async (data) => {
  const response = await fetch(`${API_URL}/envios-pollitos-mostrador`, {
    method: "POST", headers: getAuthHeaders(), body: JSON.stringify(data),
  });
  return handleResponse(response);
};

export const anularEnvioPollitosMostrador = async (id, motivo) => {
  const response = await fetch(`${API_URL}/envios-pollitos-mostrador/${id}/anular`, {
    method: "PATCH", headers: getAuthHeaders(), body: JSON.stringify({ motivo }),
  });
  return handleResponse(response);
};

// ───────────────────────────── ALIMENTO ─────────────────────────────
// Trigotuc despacha a las granjas. No lleva stock propio: el stock vive en los
// silos de la granja y nace cuando ahí aceptan el envío.
export const obtenerConstantesAlimento = async () => {
  const response = await fetch(`${API_URL}/envios-alimento/constantes`, { headers: getAuthHeaders() });
  return handleResponse(response);
};
export const obtenerEnviosAlimento = async (filtros = {}) => {
  const params = new URLSearchParams(filtros);
  const response = await fetch(`${API_URL}/envios-alimento?${params}`, { headers: getAuthHeaders() });
  return handleResponse(response);
};
export const crearEnvioAlimento = async (data) => {
  const response = await fetch(`${API_URL}/envios-alimento`, {
    method: "POST", headers: getAuthHeaders(), body: JSON.stringify(data),
  });
  return handleResponse(response);
};
export const editarEnvioAlimento = async (id, data) => {
  const response = await fetch(`${API_URL}/envios-alimento/${id}`, {
    method: "PUT", headers: getAuthHeaders(), body: JSON.stringify(data),
  });
  return handleResponse(response);
};
// La granja confirma lo que recibió y a qué silo entró cada línea.
export const aceptarEnvioAlimento = async (id, data) => {
  const response = await fetch(`${API_URL}/envios-alimento/${id}/aceptar`, {
    method: "PUT", headers: getAuthHeaders(), body: JSON.stringify(data),
  });
  return handleResponse(response);
};
export const anularEnvioAlimento = async (id, motivo) => {
  const response = await fetch(`${API_URL}/envios-alimento/${id}`, {
    method: "DELETE", headers: getAuthHeaders(), body: JSON.stringify({ motivo }),
  });
  return handleResponse(response);
};
export const obtenerStockSilos = async (destino = "reproductoras") => {
  const response = await fetch(`${API_URL}/envios-alimento/stock-silos?destino=${destino}`, { headers: getAuthHeaders() });
  return handleResponse(response);
};
// Ajuste contra el recuento real: se manda lo que se contó, no la diferencia.
export const ajustarSilo = async (data) => {
  const response = await fetch(`${API_URL}/envios-alimento/ajustes`, {
    method: "POST", headers: getAuthHeaders(), body: JSON.stringify(data),
  });
  return handleResponse(response);
};
// Corregir / borrar un ajuste y corregir / deshacer una recepción (2026-09-30).
// Todos deshacen lo que el registro movió en el silo antes de cambiarlo.
export const editarAjusteSilo = async (id, data) => {
  const response = await fetch(`${API_URL}/envios-alimento/ajustes/${id}`, {
    method: "PUT", headers: getAuthHeaders(), body: JSON.stringify(data),
  });
  return handleResponse(response);
};
export const eliminarAjusteSilo = async (id) => {
  const response = await fetch(`${API_URL}/envios-alimento/ajustes/${id}`, {
    method: "DELETE", headers: getAuthHeaders(),
  });
  return handleResponse(response);
};
export const editarRecepcionAlimento = async (id, data) => {
  const response = await fetch(`${API_URL}/envios-alimento/${id}/recepcion`, {
    method: "PUT", headers: getAuthHeaders(), body: JSON.stringify(data),
  });
  return handleResponse(response);
};
export const deshacerRecepcionAlimento = async (id) => {
  const response = await fetch(`${API_URL}/envios-alimento/${id}/recepcion`, {
    method: "DELETE", headers: getAuthHeaders(),
  });
  return handleResponse(response);
};
export const obtenerAjustesSilo = async (filtros = {}) => {
  const params = new URLSearchParams(filtros);
  const response = await fetch(`${API_URL}/envios-alimento/ajustes?${params}`, { headers: getAuthHeaders() });
  return handleResponse(response);
};
// Transferencia de alimento entre silos (2026-10-01): sale de uno y entra en otro.
export const transferirAlimentoSilo = async (data) => {
  const response = await fetch(`${API_URL}/envios-alimento/transferencias`, {
    method: "POST", headers: getAuthHeaders(), body: JSON.stringify(data),
  });
  return handleResponse(response);
};
export const editarTransferenciaSilo = async (id, data) => {
  const response = await fetch(`${API_URL}/envios-alimento/transferencias/${id}`, {
    method: "PUT", headers: getAuthHeaders(), body: JSON.stringify(data),
  });
  return handleResponse(response);
};
export const eliminarTransferenciaSilo = async (id) => {
  const response = await fetch(`${API_URL}/envios-alimento/transferencias/${id}`, {
    method: "DELETE", headers: getAuthHeaders(),
  });
  return handleResponse(response);
};
export const obtenerTransferenciasSilo = async (filtros = {}) => {
  const params = new URLSearchParams(filtros);
  const response = await fetch(`${API_URL}/envios-alimento/transferencias?${params}`, { headers: getAuthHeaders() });
  return handleResponse(response);
};

// Vacía el galpón de un sexo SIN destino definido. Al fin de ciclo el galpón tiene
// que quedar vacío aunque no se sepa a dónde va todo (hoy, los gallos): salen
// igual y quedan contados en el egreso como pendientes de destino.
export const sacarSinDestino = async (loteId, data) => {
  const response = await fetch(`${API_URL}/lotes-reproductores/${loteId}/salida-sin-destino`, {
    method: "POST", headers: getAuthHeaders(), body: JSON.stringify(data),
  });
  return handleResponse(response);
};

// ============================================
// SANIDAD DEL GALPÓN (vacunas y tratamientos)
// ============================================
// Mismo formulario en Granja y en Reproductoras (2026-09-30). `modulo` elige el
// back: "granja" → /lotes-granja, "reproductores" → /lotes-reproductores.
// `tipo` es "vacuna" o "tratamiento". Todas devuelven el lote actualizado.
const BASE_SANIDAD = { granja: "lotes-granja", reproductores: "lotes-reproductores" };

export const agregarSanidad = async (modulo, loteId, tipo, data) => {
  const response = await fetch(`${API_URL}/${BASE_SANIDAD[modulo]}/${loteId}/${tipo}`, {
    method: "POST", headers: getAuthHeaders(), body: JSON.stringify(data),
  });
  return handleResponse(response);
};

export const editarSanidad = async (modulo, loteId, tipo, registroId, data) => {
  const response = await fetch(`${API_URL}/${BASE_SANIDAD[modulo]}/${loteId}/${tipo}/${registroId}`, {
    method: "PUT", headers: getAuthHeaders(), body: JSON.stringify(data),
  });
  return handleResponse(response);
};

export const eliminarSanidad = async (modulo, loteId, tipo, registroId) => {
  const response = await fetch(`${API_URL}/${BASE_SANIDAD[modulo]}/${loteId}/${tipo}/${registroId}`, {
    method: "DELETE", headers: getAuthHeaders(),
  });
  return handleResponse(response);
};

// ── Cuenta corriente UNIFICADA del grupo (2026-12-11) ─────────────────────────
// Solo lectura: suma las cuentas de cada empresa. En desarrollo: solo superadmin.
export const obtenerCuentasCorrientesGrupo = async () => {
  const response = await fetch(`${API_URL}/cuentas-corrientes`, { headers: getAuthHeaders() });
  return handleResponse(response);
};

export const obtenerCuentaClienteGrupo = async (clienteId) => {
  const response = await fetch(`${API_URL}/cuentas-corrientes/${clienteId}`, { headers: getAuthHeaders() });
  return handleResponse(response);
};

// Compensación entre las cuentas de un cliente (2026-12-20, solo superadmin).
// Disponible: { forratuc|avicola: { aFavor, debe, pendientes[] } }
export const obtenerCompensacionDisponible = async (clienteId) => {
  const response = await fetch(`${API_URL}/cuentas-corrientes/compensaciones/disponible/${clienteId}`, { headers: getAuthHeaders() });
  return handleResponse(response);
};
// data: { cliente, desde, hacia, importe, observaciones }
export const registrarCompensacion = async (data) => {
  const response = await fetch(`${API_URL}/cuentas-corrientes/compensaciones`, {
    method: "POST", headers: getAuthHeaders(), body: JSON.stringify(data),
  });
  return handleResponse(response);
};

// Nota de crédito o débito a mano (2026-12-30): { empresa, tipo: "credito" | "debito", documento, importe, motivo }.
// Si no es el superadmin, vuelve { pendienteAutorizacion, solicitud }.
export const registrarNotaCuenta = async (data) => {
  const response = await fetch(`${API_URL}/cuentas-corrientes/notas`, {
    method: "POST", headers: getAuthHeaders(), body: JSON.stringify(data),
  });
  return handleResponse(response);
};

// Lo pendiente de POLLITOS del cliente en la Avícola, para cobrarlo junto con Forratuc (2026-12-20).
export const obtenerPollitosClienteForratuc = async (clienteId) => {
  const response = await fetch(`${API_URL}/cuentas-corrientes-forratuc/${clienteId}/pollitos`, { headers: getAuthHeaders() });
  return handleResponse(response);
};

// ── Cuenta corriente de clientes de la AVÍCOLA (2026-12-03) ─────────────────
// Saldos del sistema anterior (remitos pendientes al 30/11/2026) + cobros RCA-.
// En desarrollo: solo superadmin.
export const obtenerConstantesCtaCteAvicola = async () => {
  const response = await fetch(`${API_URL}/cuentas-corrientes-avicola/constantes`, { headers: getAuthHeaders() });
  return handleResponse(response);
};

export const obtenerCuentasCorrientesAvicola = async () => {
  const response = await fetch(`${API_URL}/cuentas-corrientes-avicola`, { headers: getAuthHeaders() });
  return handleResponse(response);
};

export const obtenerCuentaClienteAvicola = async (clienteId) => {
  const response = await fetch(`${API_URL}/cuentas-corrientes-avicola/${clienteId}`, { headers: getAuthHeaders() });
  return handleResponse(response);
};

// data: { cliente, fecha, pagos[], imputaciones: [{ comprobante, importe }], observaciones }
export const registrarCobroAvicola = async (data) => {
  const response = await fetch(`${API_URL}/cuentas-corrientes-avicola/cobros`, {
    method: "POST", headers: getAuthHeaders(), body: JSON.stringify(data),
  });
  return handleResponse(response);
};

// Cobranza de la avícola (2026-12-14): los cobros RCA- por fecha, usuario y rubro.
export const obtenerCobrosAvicola = async (desde, hasta, { usuario, rubro } = {}) => {
  const q = new URLSearchParams({ ...(desde && { desde }), ...(hasta && { hasta }), ...(usuario && { usuario }), ...(rubro && { rubro }) });
  const response = await fetch(`${API_URL}/cuentas-corrientes-avicola/cobros?${q}`, { headers: getAuthHeaders() });
  return handleResponse(response);
};

export const obtenerRubrosCobranzaAvicola = async () => {
  const response = await fetch(`${API_URL}/cuentas-corrientes-avicola/cobros/rubros`, { headers: getAuthHeaders() });
  return handleResponse(response);
};

export const anularCobroAvicola = async (id, motivo) => {
  const response = await fetch(`${API_URL}/cuentas-corrientes-avicola/cobros/${id}/anular`, {
    method: "PATCH", headers: getAuthHeaders(), body: JSON.stringify({ motivo }),
  });
  return handleResponse(response);
};

// Precios de una orden de carga que entró sin precio (2026-12-08): [{ clave, precioUnitario }].
export const ponerPreciosComprobanteAvicola = async (id, precios) => {
  const response = await fetch(`${API_URL}/cuentas-corrientes-avicola/comprobantes/${id}/precios`, {
    method: "PATCH", headers: getAuthHeaders(), body: JSON.stringify({ precios }),
  });
  return handleResponse(response);
};

export const anularComprobanteAvicola = async (id, motivo) => {
  const response = await fetch(`${API_URL}/cuentas-corrientes-avicola/comprobantes/${id}/anular`, {
    method: "PATCH", headers: getAuthHeaders(), body: JSON.stringify({ motivo }),
  });
  return handleResponse(response);
};

// ════════════════════════════════════════════════════════════════════════════
// PEDIDOS DE AUTORIZACIÓN DE AJUSTES DE STOCK (2026-12-14)
// El superadmin ve los pendientes (popup); los demás, los suyos.
// ════════════════════════════════════════════════════════════════════════════
export const listarSolicitudesAjuste = async ({ todas = false } = {}) => {
  const response = await fetch(`${API_URL}/solicitudes-ajuste${todas ? "?todas=1" : ""}`, { headers: getAuthHeaders() });
  return handleResponse(response);
};

export const aprobarSolicitudAjuste = async (id) => {
  const response = await fetch(`${API_URL}/solicitudes-ajuste/${id}/aprobar`, { method: "POST", headers: getAuthHeaders() });
  return handleResponse(response);
};

export const rechazarSolicitudAjuste = async (id, motivo) => {
  const response = await fetch(`${API_URL}/solicitudes-ajuste/${id}/rechazar`, {
    method: "POST", headers: getAuthHeaders(), body: JSON.stringify({ motivo }),
  });
  return handleResponse(response);
};

export const cancelarSolicitudAjuste = async (id) => {
  const response = await fetch(`${API_URL}/solicitudes-ajuste/${id}/cancelar`, { method: "POST", headers: getAuthHeaders() });
  return handleResponse(response);
};

// ── PROVEEDORES (2026-12-14) ── padrón del grupo + cuenta corriente y pagos por empresa.
export const obtenerProveedores = async () => {
  const response = await fetch(`${API_URL}/proveedores`, { headers: getAuthHeaders() });
  return handleResponse(response);
};
export const crearProveedor = async (data) => {
  const response = await fetch(`${API_URL}/proveedores`, { method: "POST", headers: getAuthHeaders(), body: JSON.stringify(data) });
  return handleResponse(response);
};
export const actualizarProveedor = async (id, data) => {
  const response = await fetch(`${API_URL}/proveedores/${id}`, { method: "PUT", headers: getAuthHeaders(), body: JSON.stringify(data) });
  return handleResponse(response);
};
export const eliminarProveedor = async (id) => {
  const response = await fetch(`${API_URL}/proveedores/${id}`, { method: "DELETE", headers: getAuthHeaders() });
  return handleResponse(response);
};
export const obtenerConstantesProveedores = async () => {
  const response = await fetch(`${API_URL}/proveedores/cuenta/constantes`, { headers: getAuthHeaders() });
  return handleResponse(response);
};
export const obtenerSaldosProveedores = async (empresa) => {
  const q = empresa ? `?empresa=${empresa}` : "";
  const response = await fetch(`${API_URL}/proveedores/cuenta/saldos${q}`, { headers: getAuthHeaders() });
  return handleResponse(response);
};
export const obtenerCuentaProveedor = async (proveedorId, empresa) => {
  const response = await fetch(`${API_URL}/proveedores/cuenta/${proveedorId}?empresa=${empresa}`, { headers: getAuthHeaders() });
  return handleResponse(response);
};
// data: { empresa, proveedor, tipo, letra, numero, fecha, vencimiento, total, observaciones }
export const registrarComprobanteProveedor = async (data) => {
  const response = await fetch(`${API_URL}/proveedores/cuenta/comprobantes`, { method: "POST", headers: getAuthHeaders(), body: JSON.stringify(data) });
  return handleResponse(response);
};
export const anularComprobanteProveedor = async (id, motivo) => {
  const response = await fetch(`${API_URL}/proveedores/cuenta/comprobantes/${id}/anular`, { method: "PATCH", headers: getAuthHeaders(), body: JSON.stringify({ motivo }) });
  return handleResponse(response);
};
export const obtenerPagosProveedores = async (empresa, desde, hasta, { proveedor } = {}) => {
  const q = new URLSearchParams({ empresa, ...(desde && { desde }), ...(hasta && { hasta }), ...(proveedor && { proveedor }) });
  const response = await fetch(`${API_URL}/proveedores/cuenta/pagos?${q}`, { headers: getAuthHeaders() });
  return handleResponse(response);
};
// data: { empresa, proveedor, fecha, pagos[], imputaciones: [{ comprobante, importe }], observaciones }
export const registrarPagoProveedor = async (data) => {
  const response = await fetch(`${API_URL}/proveedores/cuenta/pagos`, { method: "POST", headers: getAuthHeaders(), body: JSON.stringify(data) });
  return handleResponse(response);
};
export const anularPagoProveedor = async (id, motivo) => {
  const response = await fetch(`${API_URL}/proveedores/cuenta/pagos/${id}/anular`, { method: "PATCH", headers: getAuthHeaders(), body: JSON.stringify({ motivo }) });
  return handleResponse(response);
};
export const obtenerComprobantesProveedores = async (empresa, desde, hasta, { proveedor, tipo } = {}) => {
  const q = new URLSearchParams({ empresa, ...(desde && { desde }), ...(hasta && { hasta }), ...(proveedor && { proveedor }), ...(tipo && { tipo }) });
  const response = await fetch(`${API_URL}/proveedores/cuenta/comprobantes?${q}`, { headers: getAuthHeaders() });
  return handleResponse(response);
};
// Cliente que le transfiere directo a proveedores (2026-12-14): cobro + órdenes de pago.
export const registrarPagoTercero = async (data) => {
  const response = await fetch(`${API_URL}/proveedores/cuenta/terceros`, { method: "POST", headers: getAuthHeaders(), body: JSON.stringify(data) });
  return handleResponse(response);
};
export const obtenerSaldosEntreEmpresas = async () => {
  const response = await fetch(`${API_URL}/proveedores/cuenta/terceros/entre-empresas`, { headers: getAuthHeaders() });
  return handleResponse(response);
};
// Advertencias de crédito de todo el listado (2026-12-14): { [clienteId]: [{ empresa, texto }] }.
export const obtenerAdvertenciasCuentasGrupo = async () => {
  const response = await fetch(`${API_URL}/cuentas-corrientes/advertencias`, { headers: getAuthHeaders() });
  return handleResponse(response);
};

// ── RENDICIONES PENDIENTES (2026-12-18) ─────────────────────────────────────
// { todas, usuarios: [{ id, nombre, ventas[], cajas[], totales }], totales }
export const obtenerRendicionesPendientes = async () =>
  handleResponse(await fetch(`${API_URL}/rendiciones`, { headers: getAuthHeaders() }));
// Solo superadmin: caja = "forratuc" | "pollitos".
export const saldarFaltanteCaja = async (caja, id, nota) =>
  handleResponse(await fetch(`${API_URL}/rendiciones/cajas/${caja}/${id}/saldar`, {
    method: "POST", headers: getAuthHeaders(), body: JSON.stringify({ nota }),
  }));
// Cobranzas a rendir (21/12). Solo superadmin: cobros = [{ empresa: "forratuc" | "avicola", id }].
export const rendirCobranzas = async (cobros, nota) =>
  handleResponse(await fetch(`${API_URL}/rendiciones/cobros/rendir`, {
    method: "POST", headers: getAuthHeaders(), body: JSON.stringify({ cobros, nota }),
  }));
export const deshacerRendicionCobranza = async (empresa, id) =>
  handleResponse(await fetch(`${API_URL}/rendiciones/cobros/${empresa}/${id}/deshacer`, {
    method: "POST", headers: getAuthHeaders(),
  }));
// Historial de las rendidas: { desde, hasta } "AAAA-MM-DD" (por defecto, los últimos 30 días).
export const obtenerCobranzasRendidas = async ({ desde, hasta } = {}) => {
  const q = new URLSearchParams(Object.entries({ desde, hasta }).filter(([, v]) => v));
  return handleResponse(await fetch(`${API_URL}/rendiciones/cobros/rendidos?${q}`, { headers: getAuthHeaders() }));
};

// ── TICKETS (2026-12-30) ────────────────────────────────────────────────────
const ticketGet = async (ruta) => handleResponse(await fetch(`${API_URL}/tickets${ruta}`, { headers: getAuthHeaders() }));
const ticketPost = async (ruta, body) =>
  handleResponse(await fetch(`${API_URL}/tickets${ruta}`, { method: "POST", headers: getAuthHeaders(), body: JSON.stringify(body) }));
export const obtenerConstantesTickets = () => ticketGet("/constantes");
export const contarTickets = () => ticketGet("/contador");
export const obtenerTickets = () => ticketGet("");
export const obtenerTicket = (id) => ticketGet(`/${id}`);
export const crearTicket = (datos) => ticketPost("", datos);
export const responderTicket = (id, texto) => ticketPost(`/${id}/respuestas`, { texto });
export const finalizarTicket = (id, texto) => ticketPost(`/${id}/finalizar`, { texto });
export const reabrirTicket = (id, texto) => ticketPost(`/${id}/reabrir`, { texto });
