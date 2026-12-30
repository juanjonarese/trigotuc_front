import React, { Suspense } from "react";
// Las pantallas se bajan al entrar; si un deploy les cambió el nombre, se recarga sola (2026-11-16).
import { lazyConRecarga } from "./utils/recargaPorDeploy";
import { BrowserRouter, Routes, Route, Navigate } from "react-router-dom";
import LoginScreen from "./pages/LoginScreen";
const DashboardPage = lazyConRecarga(() => import("./pages/DashboarPage"));
const ClientesPage = lazyConRecarga(() => import("./pages/ClientesPage"));
const ProveedoresPage = lazyConRecarga(() => import("./pages/ProveedoresPage"));
const ProveedoresEmpresaPage = lazyConRecarga(() => import("./pages/ProveedoresEmpresaPage"));
const TicketsPage = lazyConRecarga(() => import("./pages/TicketsPage"));
const PersonalPage = lazyConRecarga(() => import("./pages/PersonalPage"));
const GranjaDashboardPage = lazyConRecarga(() => import("./pages/GranjaDashboardPage"));
const LoteCreatePage = lazyConRecarga(() => import("./pages/LoteCreatePage"));
const LoteFaenaCrearPage = lazyConRecarga(() => import("./pages/LoteFaenaCrearPage"));
const PedidosGranjaPage = lazyConRecarga(() => import("./pages/PedidosGranjaPage"));
const EnvioCamaraPage = lazyConRecarga(() => import("./pages/EnvioCamaraPage"));
const SalidaMostradorPage = lazyConRecarga(() => import("./pages/SalidaMostradorPage"));
const RecepcionCamaraPage = lazyConRecarga(() => import("./pages/RecepcionCamaraPage"));
const CamionesPage = lazyConRecarga(() => import("./pages/CamionesPage"));
const DecomisadosPage = lazyConRecarga(() => import("./pages/DecomisadosPage"));
const GranjaLotesPage = lazyConRecarga(() => import("./pages/GranjaLotesPage"));
const GranjaLoteNuevoPage = lazyConRecarga(() => import("./pages/GranjaLoteNuevoPage"));
const GranjaCargaDatosPage = lazyConRecarga(() => import("./pages/GranjaCargaDatosPage"));
const VentasGranjaPage = lazyConRecarga(() => import("./pages/VentasGranjaPage"));
const GranjaRemitosPage = lazyConRecarga(() => import("./pages/GranjaRemitosPage"));
const GranjaHistorialPage = lazyConRecarga(() => import("./pages/GranjaHistorialPage"));
const GranjaMovimientosPage = lazyConRecarga(() => import("./pages/GranjaMovimientosPage"));
const OrdenCargaListPage = lazyConRecarga(() => import("./pages/OrdenCargaListPage"));
const OrdenCargaDetallePage = lazyConRecarga(() => import("./pages/OrdenCargaDetallePage"));
const RecepcionOrdenCargaPage = lazyConRecarga(() => import("./pages/RecepcionOrdenCargaPage"));
const RecepcionRemitosPage = lazyConRecarga(() => import("./pages/RecepcionRemitosPage"));
const HistorialAccesosPage = lazyConRecarga(() => import("./pages/HistorialAccesosPage"));
const StockEmpaquePage = lazyConRecarga(() => import("./pages/StockEmpaquePage"));
const DespachoFrigorificoPage = lazyConRecarga(() => import("./pages/DespachoFrigorificoPage"));
const RecepcionFrigorificoPage = lazyConRecarga(() => import("./pages/RecepcionFrigorificoPage"));
const ReproductoresLotesPage = lazyConRecarga(() => import("./pages/ReproductoresLotesPage"));
const ReproductorLoteNuevoPage = lazyConRecarga(() => import("./pages/ReproductorLoteNuevoPage"));
const ReproductoresDatosPage = lazyConRecarga(() => import("./pages/ReproductoresDatosPage"));
const RecoleccionHuevosPage = lazyConRecarga(() => import("./pages/RecoleccionHuevosPage"));
const RecepcionHuevosPage = lazyConRecarga(() => import("./pages/RecepcionHuevosPage"));
const IncubadoraPage = lazyConRecarga(() => import("./pages/IncubadoraPage"));
// Ventas de Reproductores: en pausa por pedido del cliente.
// import VentaHuevosPage from "./pages/VentaHuevosPage";
// import VentaPollitosPage from "./pages/VentaPollitosPage";
const ProyeccionPage = lazyConRecarga(() => import("./pages/ProyeccionPage"));
const OrdenCargaPollitosPage = lazyConRecarga(() => import("./pages/OrdenCargaPollitosPage"));
const AlimentoEnviosPage = lazyConRecarga(() => import("./pages/AlimentoEnviosPage"));
const AlimentoSilosPage = lazyConRecarga(() => import("./pages/AlimentoSilosPage"));
const PlanPollitosPage = lazyConRecarga(() => import("./pages/PlanPollitosPage"));
const StockHuevosPage = lazyConRecarga(() => import("./pages/StockHuevosPage"));
const InicioPage = lazyConRecarga(() => import("./pages/InicioPage"));
const SinPermisosPage = lazyConRecarga(() => import("./pages/SinPermisosPage"));
const ForratucInicioPage = lazyConRecarga(() => import("./pages/forratuc/ForratucInicioPage"));
const ForratucPresupuestosPage = lazyConRecarga(() => import("./pages/forratuc/ForratucPresupuestosPage"));
const ForratucPagosPage = lazyConRecarga(() => import("./pages/forratuc/ForratucPagosPage"));
const ForratucRepartosPage = lazyConRecarga(() => import("./pages/forratuc/ForratucRepartosPage"));
const ForratucMoraPage = lazyConRecarga(() => import("./pages/forratuc/ForratucMoraPage"));
const ForratucAnalisisClientesPage = lazyConRecarga(() => import("./pages/forratuc/ForratucAnalisisClientesPage"));
const ForratucProductosPage = lazyConRecarga(() => import("./pages/forratuc/ForratucProductosPage"));
const ForratucPlantaPage = lazyConRecarga(() => import("./pages/forratuc/ForratucPlantaPage"));
const ForratucStockPage = lazyConRecarga(() => import("./pages/forratuc/ForratucStockPage"));
const ForratucProduccionPage = lazyConRecarga(() => import("./pages/forratuc/ForratucProduccionPage"));
const ForratucPedidosProduccionPage = lazyConRecarga(() => import("./pages/forratuc/ForratucPedidosProduccionPage"));
const ForratucOrdenesCargaPage = lazyConRecarga(() => import("./pages/forratuc/ForratucOrdenesCargaPage"));
const ForratucListasPreciosPage = lazyConRecarga(() => import("./pages/forratuc/ForratucListasPreciosPage"));
const ForratucCajaPage = lazyConRecarga(() => import("./pages/forratuc/ForratucCajaPage"));
const RendicionPollitosPage = lazyConRecarga(() => import("./pages/forratuc/RendicionPollitosPage"));
const AvicolaProductosPage = lazyConRecarga(() => import("./pages/AvicolaProductosPage"));
const CuentasCorrientesGrupoPage = lazyConRecarga(() => import("./pages/CuentasCorrientesGrupoPage"));
const RendicionesPendientesPage = lazyConRecarga(() => import("./pages/RendicionesPendientesPage"));
const AvicolaListasPreciosPage = lazyConRecarga(() => import("./pages/AvicolaListasPreciosPage"));
import ProtectedRoute from "./components/ProtectedRoute";

// Cada pantalla se descarga recién cuando se abre (2026-11-06): el bundle único
// pesaba 2,7 MB y se bajaba entero en el primer ingreso y después de cada deploy.
// El login va directo, para que la primera pantalla no espere nada.
const Cargando = () => (
  <div className="d-flex justify-content-center align-items-center" style={{ minHeight: "60vh" }}>
    <div className="spinner-border text-primary" role="status"></div>
  </div>
);

function App() {
  return (
    <BrowserRouter>
      <Suspense fallback={<Cargando />}>
      <Routes>
        <Route path="/login" element={<LoginScreen />} />

        {/* Tarjetas de ingreso: elegir empresa del grupo (2026-10-16). */}
        <Route path="/inicio" element={<ProtectedRoute><InicioPage /></ProtectedRoute>} />
        <Route path="/sin-permisos" element={<ProtectedRoute><SinPermisosPage /></ProtectedRoute>} />

        {/* Forratuc — local de venta al público. En desarrollo: solo superadmin.
            El mostrador es de Forratuc; la ruta vieja /frigorifico/salida-mostrador
            sigue para los roles de la avícola que lo usan hoy. */}
        <Route path="/forratuc" element={<ProtectedRoute><ForratucInicioPage /></ProtectedRoute>} />
        {/* El mostrador de Forratuc emite presupuestos (2026-10-21). La salida
            suelta de stock queda en /forratuc/salidas: ahí se ven también las
            salidas que generan los presupuestos. */}
        <Route path="/forratuc/mostrador" element={<ProtectedRoute><ForratucPresupuestosPage /></ProtectedRoute>} />
        <Route path="/forratuc/salidas" element={<ProtectedRoute><SalidaMostradorPage /></ProtectedRoute>} />
        {/* Cuentas corrientes (12/12): una sola pantalla, la unificada, desde el menú de cada empresa. */}
        <Route path="/forratuc/cuentas-corrientes" element={<ProtectedRoute><CuentasCorrientesGrupoPage /></ProtectedRoute>} />
        {/* "Pagos" pasó a llamarse Cobranza el 2026-12-04; la ruta vieja redirige. */}
        <Route path="/forratuc/cobranza" element={<ProtectedRoute><ForratucPagosPage key="forratuc" /></ProtectedRoute>} />
        <Route path="/forratuc/pagos" element={<Navigate to="/forratuc/cobranza" replace />} />
        {/* Clientes en mora y análisis de clientes (2026-12-04, en desarrollo: solo superadmin). */}
        <Route path="/forratuc/mora" element={<ProtectedRoute><ForratucMoraPage /></ProtectedRoute>} />
        <Route path="/forratuc/clientes" element={<ProtectedRoute><ForratucAnalisisClientesPage /></ProtectedRoute>} />
        <Route path="/forratuc/productos" element={<ProtectedRoute><ForratucProductosPage /></ProtectedRoute>} />
        {/* Planta de alimento (2026-11-04): fórmula → elaboración → envío. */}
        <Route path="/forratuc/planta" element={<ProtectedRoute><ForratucPlantaPage /></ProtectedRoute>} />
        {/* Stock del local (2026-10-26): pollo, huevo, pollitos y alimento balanceado. */}
        <Route path="/forratuc/stock" element={<ProtectedRoute><ForratucStockPage /></ProtectedRoute>} />
        <Route path="/forratuc/produccion" element={<ProtectedRoute><ForratucProduccionPage /></ProtectedRoute>} />
        <Route path="/forratuc/ordenes-carga" element={<ProtectedRoute><ForratucOrdenesCargaPage /></ProtectedRoute>} />
        {/* Reparto en camión (2026-12-06, en desarrollo: solo superadmin). */}
        <Route path="/forratuc/repartos" element={<ProtectedRoute><ForratucRepartosPage /></ProtectedRoute>} />
        <Route path="/forratuc/pedidos-produccion" element={<ProtectedRoute><ForratucPedidosProduccionPage /></ProtectedRoute>} />
        {/* Observaciones del cliente (2026-10-29) */}
        <Route path="/forratuc/listas-precios" element={<ProtectedRoute><ForratucListasPreciosPage /></ProtectedRoute>} />
        <Route path="/forratuc/caja" element={<ProtectedRoute><ForratucCajaPage /></ProtectedRoute>} />
        <Route path="/forratuc/rendicion-pollitos" element={<ProtectedRoute><RendicionPollitosPage /></ProtectedRoute>} />

        <Route path="/dashboard" element={<ProtectedRoute><DashboardPage /></ProtectedRoute>} />
        {/* Productos de la avícola (2026-11-04): los administra ella; los vende Forratuc. */}
        <Route path="/avicola/productos" element={<ProtectedRoute><AvicolaProductosPage /></ProtectedRoute>} />
        <Route path="/avicola/cuentas-corrientes" element={<ProtectedRoute><CuentasCorrientesGrupoPage /></ProtectedRoute>} />
        {/* Cobranza de la avícola (2026-12-14): la misma pantalla que la de Forratuc. */}
        <Route path="/avicola/cobranza" element={<ProtectedRoute><ForratucPagosPage key="avicola" empresa="avicola" /></ProtectedRoute>} />
        {/* Proveedores de cada empresa (2026-12-14, en desarrollo: solo superadmin):
            cuenta corriente, carga de comprobantes y pago a proveedores. */}
        <Route path="/avicola/proveedores" element={<ProtectedRoute><ProveedoresEmpresaPage key="avicola" empresa="avicola" /></ProtectedRoute>} />
        <Route path="/forratuc/proveedores" element={<ProtectedRoute><ProveedoresEmpresaPage key="forratuc" empresa="forratuc" /></ProtectedRoute>} />
        <Route path="/avicola/pago-proveedores" element={<Navigate to="/avicola/proveedores?solapa=pagos" replace />} />
        <Route path="/forratuc/pago-proveedores" element={<Navigate to="/forratuc/proveedores?solapa=pagos" replace />} />
        <Route path="/avicola/listas-precios" element={<ProtectedRoute><AvicolaListasPreciosPage /></ProtectedRoute>} />
        {/* Proyección vive en la raíz del menú (cruza Reproductores y Granja). */}
        <Route path="/proyeccion" element={<ProtectedRoute><ProyeccionPage /></ProtectedRoute>} />
        <Route path="/clientes" element={<ProtectedRoute><ClientesPage /></ProtectedRoute>} />
        <Route path="/proveedores" element={<ProtectedRoute><ProveedoresPage /></ProtectedRoute>} />
        <Route path="/personal" element={<ProtectedRoute><PersonalPage /></ProtectedRoute>} />
        <Route path="/camiones" element={<ProtectedRoute><CamionesPage /></ProtectedRoute>} />
        <Route path="/tickets" element={<ProtectedRoute><TicketsPage /></ProtectedRoute>} />
        <Route path="/rendiciones" element={<ProtectedRoute><RendicionesPendientesPage /></ProtectedRoute>} />
        <Route path="/cuentas-corrientes" element={<Navigate to="/forratuc/cuentas-corrientes" replace />} />

        {/* Frigorifico */}
        <Route path="/frigorifico" element={<ProtectedRoute><GranjaDashboardPage /></ProtectedRoute>} />
        <Route path="/frigorifico/lotes/nuevo" element={<ProtectedRoute><LoteCreatePage /></ProtectedRoute>} />
        <Route path="/frigorifico/lotes/crear" element={<ProtectedRoute><LoteFaenaCrearPage /></ProtectedRoute>} />
        <Route path="/frigorifico/pedidos-granja" element={<ProtectedRoute><PedidosGranjaPage /></ProtectedRoute>} />
        <Route path="/frigorifico/envios" element={<ProtectedRoute><EnvioCamaraPage /></ProtectedRoute>} />
        <Route path="/frigorifico/salida-mostrador" element={<ProtectedRoute><SalidaMostradorPage /></ProtectedRoute>} />
        <Route path="/frigorifico/recepcion-camara" element={<ProtectedRoute><RecepcionCamaraPage /></ProtectedRoute>} />
        <Route path="/frigorifico/decomisados" element={<ProtectedRoute><DecomisadosPage /></ProtectedRoute>} />
        <Route path="/frigorifico/stock-empaque" element={<ProtectedRoute><StockEmpaquePage /></ProtectedRoute>} />
        <Route path="/frigorifico/ordenes-carga" element={<ProtectedRoute><DespachoFrigorificoPage /></ProtectedRoute>} />
        <Route path="/frigorifico/recepcion" element={<ProtectedRoute><RecepcionFrigorificoPage /></ProtectedRoute>} />
        <Route path="/frigorifico/recepcion-remitos" element={<ProtectedRoute><RecepcionRemitosPage /></ProtectedRoute>} />
        <Route path="/frigorifico/historial-accesos" element={<ProtectedRoute><HistorialAccesosPage /></ProtectedRoute>} />

        {/* Granja (crianza) */}
        <Route path="/granja/galpones" element={<ProtectedRoute><GranjaLotesPage /></ProtectedRoute>} />
        <Route path="/granja/galpones/nuevo" element={<ProtectedRoute><GranjaLoteNuevoPage /></ProtectedRoute>} />
        <Route path="/granja/cargar-datos" element={<ProtectedRoute><GranjaCargaDatosPage /></ProtectedRoute>} />
        <Route path="/granja/historial" element={<ProtectedRoute><GranjaHistorialPage /></ProtectedRoute>} />
        <Route path="/granja/movimientos" element={<ProtectedRoute><GranjaMovimientosPage /></ProtectedRoute>} />
        <Route path="/granja/ordenes-carga" element={<ProtectedRoute><OrdenCargaListPage /></ProtectedRoute>} />
        <Route path="/granja/ordenes-carga/:id" element={<ProtectedRoute><OrdenCargaDetallePage /></ProtectedRoute>} />
        <Route path="/granja/recepcion-ordenes" element={<ProtectedRoute><RecepcionOrdenCargaPage /></ProtectedRoute>} />
        <Route path="/granja/ventas" element={<ProtectedRoute><VentasGranjaPage /></ProtectedRoute>} />
        <Route path="/granja/remitos" element={<ProtectedRoute><GranjaRemitosPage /></ProtectedRoute>} />
        {/* Silos de la Granja de engorde (2026-11-21): la misma pantalla que Reproductoras. */}
        <Route path="/granja/silos" element={<ProtectedRoute><AlimentoSilosPage destinos={["granja_canete", "granja_los_pinos"]} /></ProtectedRoute>} />

        {/* Reproductores (postura + incubación) */}
        <Route path="/reproductores/galpones" element={<ProtectedRoute><ReproductoresLotesPage /></ProtectedRoute>} />
        <Route path="/reproductores/galpones/nuevo" element={<ProtectedRoute><ReproductorLoteNuevoPage /></ProtectedRoute>} />
        <Route path="/reproductores/datos-semanales" element={<ProtectedRoute><ReproductoresDatosPage /></ProtectedRoute>} />
        <Route path="/reproductores/recoleccion" element={<ProtectedRoute><RecoleccionHuevosPage /></ProtectedRoute>} />
        {/* Remitos de Huevos se unió a Recepción de huevos el 2026-12-26. */}
        <Route path="/reproductores/remitos" element={<Navigate to="/reproductores/recepcion-huevos" replace />} />
        <Route path="/reproductores/recepcion-huevos" element={<ProtectedRoute><RecepcionHuevosPage /></ProtectedRoute>} />
        {/* Recepción de API pasó a ser Recepción de huevos (API y consumo) el 2026-10-04. */}
        <Route path="/reproductores/recepcion-api" element={<Navigate to="/reproductores/recepcion-huevos" replace />} />
        <Route path="/reproductores/incubadora" element={<ProtectedRoute><IncubadoraPage /></ProtectedRoute>} />
        {/* Nacimientos se absorbió en Incubadora (tarjetas de nacedora + solapa). */}
        <Route path="/reproductores/nacimientos" element={<Navigate to="/reproductores/incubadora" replace />} />
        {/* Ruta vieja: Proyección se mudó a la raíz. */}
        <Route path="/reproductores/reserva-pollitos" element={<Navigate to="/proyeccion" replace />} />
        {/* Plan de Pollitos: una fila por carga de incubadora — lo que va a nacer,
            lo vendido, lo que va a engorde y lo que queda libre. Es la planilla
            del cliente, y la pantalla con la que se decide a quién se le vende. */}
        <Route path="/reproductores/plan" element={<ProtectedRoute><PlanPollitosPage /></ProtectedRoute>} />
        {/* Asignaciones se absorbió en el Plan de Pollitos (2026-09-20): era la
            misma lista de reservas, suelta y sin la foto de lo que va a nacer. */}
        <Route path="/reproductores/asignaciones" element={<Navigate to="/reproductores/plan" replace />} />
        {/* Órdenes de carga de pollitos: la salida del stock de nacimientos hacia el cliente. */}
        <Route path="/reproductores/ordenes-carga" element={<ProtectedRoute><OrdenCargaPollitosPage /></ProtectedRoute>} />

        {/* Alimento: Trigotuc despacha a las granjas. Módulo hermano de Granja,
            Reproductoras y Frigorífico. */}
        <Route path="/alimento/envios"    element={<ProtectedRoute><AlimentoEnviosPage /></ProtectedRoute>} />
        {/* La recepción de alimento se hace en Silos desde el 2026-09-30. */}
        <Route path="/alimento/recepcion" element={<Navigate to="/alimento/silos" replace />} />
        <Route path="/alimento/silos"     element={<ProtectedRoute><AlimentoSilosPage /></ProtectedRoute>} />
        <Route path="/reproductores/stock-huevos" element={<ProtectedRoute><StockHuevosPage /></ProtectedRoute>} />
        {/* Ventas de Reproductores: en pausa por pedido del cliente.
        <Route path="/reproductores/ventas-huevos" element={<ProtectedRoute><VentaHuevosPage /></ProtectedRoute>} />
        <Route path="/reproductores/ventas-pollitos" element={<ProtectedRoute><VentaPollitosPage /></ProtectedRoute>} />
        */}

        {/* "Cargas Camión" (ChoferPage) se dio de baja: los choferes no van a
            usar la app. Los despachos delivery_chofer los sigue manejando
            administración desde Órdenes de Carga. */}

        <Route path="/" element={<Navigate to="/login" replace />} />
        <Route path="*" element={<Navigate to="/login" replace />} />
      </Routes>
      </Suspense>
    </BrowserRouter>
  );
}

export default App;
