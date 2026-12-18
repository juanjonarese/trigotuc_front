/**
 * Consultar algo cada tanto SOLO con la pestaña a la vista (2026-12-18: alerta de
 * conexiones de MongoDB Atlas). Cada pestaña abierta que consulta cada 30–60 s
 * mantiene vivas instancias del back en Vercel, y cada instancia tiene su pool de
 * conexiones. Con la pestaña oculta no se consulta; al volver, si ya pasó el
 * intervalo, se consulta enseguida.
 *
 *   useEffect(() => cadaTanto(cargar, 60000), [cargar]);
 *
 * No llama a `fn` al arrancar (eso lo hace cada pantalla como hasta ahora).
 * Devuelve la función que lo detiene, lista para el cleanup del useEffect.
 */
export const cadaTanto = (fn, ms) => {
  let ultima = Date.now();
  const correr = () => {
    ultima = Date.now();
    fn();
  };
  const t = setInterval(() => {
    if (document.visibilityState === "visible") correr();
  }, ms);
  const alVolver = () => {
    if (document.visibilityState === "visible" && Date.now() - ultima >= ms) correr();
  };
  document.addEventListener("visibilitychange", alVolver);
  return () => {
    clearInterval(t);
    document.removeEventListener("visibilitychange", alVolver);
  };
};
