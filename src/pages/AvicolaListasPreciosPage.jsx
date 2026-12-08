import React from "react";
import ListasPreciosEditor from "../components/ListasPreciosEditor";
import {
  obtenerCatalogoPreciosAvicola,
  obtenerListasPreciosAvicola,
  guardarListaPreciosAvicola,
  eliminarListaPreciosAvicola,
} from "../services/api";

// Listas de precios de la Avícola (2026-12-08): pollo entero, trozado, huevo y
// pollitos. Valorizan las órdenes de carga del frigorífico en la cuenta
// corriente del cliente y proponen el precio en el presupuesto de Forratuc.
const API = {
  catalogo: obtenerCatalogoPreciosAvicola,
  listas: obtenerListasPreciosAvicola,
  guardar: guardarListaPreciosAvicola,
  eliminar: eliminarListaPreciosAvicola,
};

const AvicolaListasPreciosPage = () => (
  <ListasPreciosEditor api={API} volverA="/dashboard"
    nota="Cada cliente lleva su lista de la Avícola (Altas → Clientes); sin lista, vale la principal. Forratuc toma de acá el precio de lo avícola que vende." />
);

export default AvicolaListasPreciosPage;
