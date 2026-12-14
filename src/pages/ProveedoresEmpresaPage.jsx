import React from "react";
import { useSearchParams } from "react-router-dom";
import Layout from "../components/Layout";
import CuentasProveedores from "../components/proveedores/CuentasProveedores";
import ComprobantesProveedores from "../components/proveedores/ComprobantesProveedores";
import PagosProveedores from "../components/proveedores/PagosProveedores";
import { nombreEmpresa } from "../utils/empresas";

/**
 * Proveedores de una empresa (2026-12-14, pedido del usuario: "una page que se
 * llame proveedores, ahí tenemos 3 pages: cuenta corriente, carga de
 * comprobantes y pago a proveedores"). En el menú de la Avícola y de Forratuc
 * (`empresa`). El ALTA de proveedores sigue en Altas → Proveedores (del grupo).
 * La solapa va en la URL (?solapa=), así se puede volver a ella.
 */
const SOLAPAS = [
  { key: "cuenta", texto: "Cuenta corriente", icono: "bi-journal-text" },
  { key: "comprobantes", texto: "Carga de comprobantes", icono: "bi-file-earmark-plus" },
  { key: "pagos", texto: "Pago a proveedores", icono: "bi-wallet2" },
];

const ProveedoresEmpresaPage = ({ empresa }) => {
  const [params, setParams] = useSearchParams();
  const solapa = SOLAPAS.some((s) => s.key === params.get("solapa")) ? params.get("solapa") : "cuenta";
  return (
    <Layout>
      <div className="container-fluid py-3">
        <h4 className="mb-3"><i className="bi bi-shop me-2"></i>Proveedores · {nombreEmpresa(empresa)}</h4>
        <ul className="nav nav-tabs mb-3">
          {SOLAPAS.map((s) => (
            <li className="nav-item" key={s.key}>
              <button className={`nav-link ${solapa === s.key ? "active fw-semibold" : ""}`} onClick={() => setParams({ solapa: s.key }, { replace: true })}>
                <i className={`bi ${s.icono} me-1`}></i>{s.texto}
              </button>
            </li>
          ))}
        </ul>
        {solapa === "cuenta" && <CuentasProveedores key={`c-${empresa}`} empresa={empresa} />}
        {solapa === "comprobantes" && <ComprobantesProveedores key={`f-${empresa}`} empresa={empresa} />}
        {solapa === "pagos" && <PagosProveedores key={`p-${empresa}`} empresa={empresa} />}
      </div>
    </Layout>
  );
};

export default ProveedoresEmpresaPage;
