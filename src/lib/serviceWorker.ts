/**
 * Registro del service worker.
 *
 * El worker guarda la app para que abra sin internet, pero eso también significa que una
 * versión nueva no se ve hasta que el worker viejo es reemplazado. El registro que inyecta
 * vite-plugin-pwa solo registra el worker al cargar la página y nunca recarga: por eso un
 * cambio recién desplegado aparecía una apertura más tarde. Y en el iPhone, una app instalada
 * casi nunca se "carga" de cero — queda viva en el selector de apps —, así que esa apertura
 * siguiente podía no llegar en días.
 *
 * Acá se busca versión nueva cada vez que la app vuelve al frente, y se recarga apenas el
 * worker nuevo toma el control.
 */
export function registrarServiceWorker() {
  if (!('serviceWorker' in navigator)) return

  window.addEventListener('load', async () => {
    // Si ya había un worker controlando la página, un cambio de controlador significa que
    // llegó una versión nueva. En la primera visita no hay nada que recargar.
    const teniaControlador = Boolean(navigator.serviceWorker.controller)
    let recargando = false

    navigator.serviceWorker.addEventListener('controllerchange', () => {
      if (!teniaControlador || recargando) return
      recargando = true
      window.location.reload()
    })

    let registration: ServiceWorkerRegistration
    try {
      registration = await navigator.serviceWorker.register('/sw.js', { scope: '/' })
    } catch {
      return // Sin worker la app funciona igual, solo pierde el modo sin conexión.
    }

    const buscarVersionNueva = () => {
      if (document.visibilityState === 'visible') registration.update()
    }

    document.addEventListener('visibilitychange', buscarVersionNueva)
    window.addEventListener('focus', buscarVersionNueva)
  })
}
