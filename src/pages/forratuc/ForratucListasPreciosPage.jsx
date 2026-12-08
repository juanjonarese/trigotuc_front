import React from "react";
import ListasPreciosEditor from "../../components/ListasPreciosEditor";
import {
  obtenerCatalogoPreciosForratuc,
  obtenerListasPreciosForratuc,
  guardarListaPreciosForratuc,
  eliminarListaPreciosForratuc,
} from "../../services/api";

// Listas de precios de Forratuc: alimento, otros y el flete por bolsa de cada
// tramo (2026-12-08). Lo avícola tiene precio en las listas de la Avícola.
const API = {
  catalogo: obtenerCatalogoPreciosForratuc,
  listas: obtenerListasPreciosForratuc,
  guardar: guardarListaPreciosForratuc,
  eliminar: eliminarListaPreciosForratuc,
};

const ForratucListasPreciosPage = () => (
  <ListasPreciosEditor api={API} volverA="/forratuc"
    nota="Pollo, trozado, huevo y pollitos tienen su precio en las listas de la Avícola: el presupuesto lo toma de ahí (la lista avícola del cliente o la principal)." />
);

export default ForratucListasPreciosPage;
