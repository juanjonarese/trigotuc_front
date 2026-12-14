import React from "react";
import RegistrarPagoModal from "../forratuc/RegistrarPagoModal";
import { obtenerCuentaProveedor, registrarPagoProveedor } from "../../services/api";
import { imprimirOrdenPago } from "../../utils/forratuc/imprimirForratuc";
import { nombreEmpresa } from "../../utils/empresas";

/**
 * Orden de pago a un proveedor (2026-12-14): el mismo modal que el cobro a
 * clientes (medios, qué comprobantes cancela, lo que sobra a cuenta), con el
 * proveedor en vez del cliente. No toca la caja (decisión del usuario).
 */
const PagoProveedorModal = ({ empresa, proveedores, proveedorInicial = "", mediosPago, onClose, onRegistrado }) => (
  <RegistrarPagoModal
    clientes={proveedores.filter((p) => p.activo !== false && (!(p.empresas || []).length || p.empresas.includes(empresa)))}
    mediosPago={mediosPago}
    clienteInicial={proveedorInicial}
    onClose={onClose}
    onRegistrado={onRegistrado}
    obtenerCuenta={(id) => obtenerCuentaProveedor(id, empresa)}
    registrar={registrarPagoProveedor}
    imprimir={(op, { medios, proveedor }) => imprimirOrdenPago(op, { medios, proveedor })}
    campoImputacion="comprobante"
    etiquetaComprobante="Factura"
    campoPersona="proveedor"
    datosExtra={{ empresa }}
    textos={{
      persona: `Proveedor (${nombreEmpresa(empresa)})`, faltaPersona: "Elegí a qué proveedor se le paga.", comoPago: "Cómo se paga",
      documento: "Orden de pago", boton: "Registrar e imprimir orden de pago", saldoEsDeuda: true,
    }}
  />
);

export default PagoProveedorModal;
