import React from "react";
import { useNavigate } from "react-router-dom";
import Layout from "../../components/Layout";
import OrdenesCarga from "../../components/forratuc/OrdenesCarga";

/**
 * Órdenes de carga de alimento (2026-11-30, EN DESARROLLO: solo superadmin).
 * Forratuc la emite; Producción la carga desde su solapa "Órdenes de carga".
 * Todo en components/forratuc/OrdenesCarga.jsx.
 */
const ForratucOrdenesCargaPage = () => {
  const navigate = useNavigate();
  return (
    <Layout>
      <div className="container-fluid">
        <div className="d-flex flex-wrap gap-2 align-items-center mb-4">
          <button className="btn btn-outline-secondary btn-sm" onClick={() => navigate("/forratuc")}>
            <i className="bi bi-arrow-left"></i>
          </button>
          <h1 className="h3 mb-0">
            <i className="bi bi-truck me-2 text-success"></i>
            Órdenes de carga
          </h1>
        </div>
        <OrdenesCarga lado="forratuc" />
      </div>
    </Layout>
  );
};

export default ForratucOrdenesCargaPage;
