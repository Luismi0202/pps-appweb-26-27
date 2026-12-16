/* ============================================================
   Ludoteca móvil · integración con Firebase (Analytics + Crashlytics)
   ------------------------------------------------------------
   Se inyecta en cada página del panel SOLO dentro de la app
   (scripts/preparar-web.mjs). Usa los plugins nativos de Capacitor
   (@capacitor-firebase/analytics y /crashlytics), que hablan con el
   SDK de Firebase de Android/iOS configurado con google-services.json.

   - Analytics: pantalla vista, inicio de sesión y uso de la app.
   - Crashlytics: errores de JavaScript no capturados y contexto.
   Nunca se envían emails ni contraseñas: solo el id numérico del usuario.
   ============================================================ */
(() => {
  const cap = window.Capacitor;
  if (!cap || typeof cap.isNativePlatform !== "function" || !cap.isNativePlatform()) return;

  const { FirebaseAnalytics: analytics, FirebaseCrashlytics: crashlytics } = cap.Plugins;
  const silencio = (promesa) => promesa && promesa.catch && promesa.catch(() => {});
  const pantalla = (location.pathname.split("/").pop() || "index.html").replace(".html", "");

  function usuarioGuardado() {
    try { return JSON.parse(localStorage.getItem("ludoteca_usuario") || "null"); } catch (_) { return null; }
  }

  // ---------- Analytics ----------
  if (analytics) {
    silencio(analytics.setCurrentScreen({ screenName: pantalla, screenClassOverride: "PanelLudoteca" }));
    silencio(analytics.logEvent({ name: "screen_view", params: { firebase_screen: pantalla } }));

    const usuario = usuarioGuardado();
    if (usuario && usuario.id != null) {
      silencio(analytics.setUserId({ userId: String(usuario.id) }));
      silencio(analytics.setUserProperty({ key: "rol", value: usuario.rol || "usuario" }));
      // Un evento "login" por sesión de la app (al entrar al panel con sesión nueva).
      if (pantalla === "index" && !sessionStorage.getItem("ludoteca_login_registrado")) {
        sessionStorage.setItem("ludoteca_login_registrado", "1");
        silencio(analytics.logEvent({ name: "login", params: { method: "email" } }));
      }
    }
  }

  // ---------- Crashlytics ----------
  if (crashlytics) {
    const usuario = usuarioGuardado();
    if (usuario && usuario.id != null) silencio(crashlytics.setUserId({ userId: String(usuario.id) }));
    silencio(crashlytics.setCustomKey({ key: "pantalla", value: pantalla, type: "string" }));
    silencio(crashlytics.setCustomKey({ key: "api", value: String(window.LUDOTECA_API || ""), type: "string" }));
    silencio(crashlytics.log({ message: `Pantalla: ${pantalla}` }));

    const registrar = (mensaje, pila) => silencio(crashlytics.recordException({
      message: String(mensaje).slice(0, 500),
      stacktrace: pila ? String(pila).split("\n").slice(0, 20).map((linea) => ({ fileName: linea.trim() })) : undefined,
    }));
    window.addEventListener("error", (e) => registrar(e.message || "Error de JavaScript", e.error && e.error.stack));
    window.addEventListener("unhandledrejection", (e) => {
      const r = e.reason;
      // Los fallos de red/API ya se muestran al usuario; solo se registran los inesperados.
      if (r && /Sesión caducada|Failed to fetch|NetworkError/.test(String(r.message || r))) return;
      registrar(r && r.message ? r.message : String(r), r && r.stack);
    });
  }

  // Para comprobar Crashlytics desde la consola de depuración (chrome://inspect):
  //   ludotecaProbarCrashlytics()  -> cierra la app y envía un informe de prueba
  window.ludotecaProbarCrashlytics = () => crashlytics && crashlytics.crash({ message: "Cierre de prueba de Crashlytics" });
})();
