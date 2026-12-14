// Medios que pone solo el "cliente le paga a un proveedor" (2026-12-14): no se
// ofrecen en ningún modal, pero los recibos y las órdenes de pago los nombran.
// Mismas claves que MEDIOS_PAGO_TERCERO en trigotuc_back/utils/forratuc.js.
export const MEDIOS_TERCERO = [
  { key: "a_proveedor", etiqueta: "Transferencia a proveedor", campos: ["operacion"] },
  { key: "por_cliente", etiqueta: "Pagado por un cliente", campos: ["operacion"] },
];
export const conMediosTercero = (medios = []) => [...medios, ...MEDIOS_TERCERO];
