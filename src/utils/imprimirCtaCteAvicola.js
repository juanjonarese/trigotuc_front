import { imprimirReciboForratuc } from "./forratuc/imprimirForratuc";

// Recibo de la cuenta corriente de la avícola (2026-12-03): el mismo papel que
// el de Forratuc, con el nombre de la firma ("Trigotuc Avícola" en los papeles).
const EMISOR_AVICOLA = {
  razonSocial: "TRIGOTUC AVÍCOLA",
  subtitulo: "Cuenta corriente de clientes",
  direccion: "", localidad: "", telefono: "", cuit: "",
};

export const imprimirReciboAvicola = (recibo, { medios = [], cliente = null } = {}) =>
  imprimirReciboForratuc(recibo, { medios, cliente, emisor: EMISOR_AVICOLA, firma: "Trigotuc Avícola", etiquetaComprobante: "remito" });
