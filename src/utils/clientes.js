/**
 * Datos del alta de clientes (2026-11-26, "alta clientes/Clientes Datos.xlsx").
 * Copia de trigotuc_back/utils/clientes.js: cambiar en los dos.
 */
export const TIPOS_CLIENTE = [
  { key: "cuenta_corriente", etiqueta: "Cuenta corriente" },
  { key: "consumidor_final", etiqueta: "Consumidor final" },
];

export const CONDICIONES_IVA = [
  { key: "responsable_inscripto", etiqueta: "Responsable inscripto" },
  { key: "monotributo", etiqueta: "Monotributo" },
  { key: "consumidor_final", etiqueta: "Consumidor final" },
  { key: "exento", etiqueta: "Exento" },
  { key: "no_inscripto", etiqueta: "Responsable no inscripto" },
];

export const RUBROS_CLIENTE = [
  { key: "alimentos", etiqueta: "Alimentos balanceados" },
  { key: "pollitos", etiqueta: "Pollitos BB" },
  { key: "pollos", etiqueta: "Pollos eviscerados" },
];

// Los de antes no tienen tipo: son de cuenta corriente.
export const tipoCliente = (c) => c?.tipo || "cuenta_corriente";
export const esConsumidorFinal = (c) => tipoCliente(c) === "consumidor_final";

/**
 * Localidades por provincia (datos de Georef, datos.gob.ar, bajados el
 * 26/11/2026). Se cargan recién cuando se abre el formulario.
 */
let _localidades = null;

// Límite de crédito POR DEFECTO (2026-12-14, pedido del usuario): Forratuc 3 M,
// Avícola 2 M y entre las dos no más de 4 M. Vacío en el cliente = el de por
// defecto; subirlo, solo el admin (altas.clientes.ampliar-credito).
// ⚠️ Mismos valores que TOPES_CREDITO en trigotuc_back/utils/clientes.js.
export const TOPES_CREDITO = { forratuc: 3000000, avicola: 2000000, total: 4000000 };
// Plazo de pago por defecto (14/12): 20 días Forratuc, 15 la Avícola (mismo que el back).
// Por ahora el crédito SOLO ADVIERTE (14/12): mismo interruptor que CREDITO.bloquea del back.
export const CREDITO_BLOQUEA = true; // 16/12: vuelve a bloquear (pide autorización)
export const PLAZOS_PAGO = { forratuc: 20, avicola: 15 };
export const pesosTope = (n) => `$ ${Number(n).toLocaleString("es-AR")}`;
export const cargarLocalidades = async () => {
  if (!_localidades) _localidades = (await import("../data/localidadesArgentina.json")).default;
  return _localidades;
};
