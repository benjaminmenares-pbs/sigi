self.addEventListener('push', (event) => {
  let payload = { title: 'Nuestras Finanzas', body: 'Tienes gastos por categorizar.', url: '/pendientes' }
  try {
    if (event.data) payload = { ...payload, ...event.data.json() }
  } catch {
    // Una notificación sin datos legibles igual se muestra con el texto por defecto.
  }

  event.waitUntil(
    self.registration.showNotification(payload.title, {
      body: payload.body,
      icon: '/pwa-192.png',
      tag: 'pendientes',
      renotify: true,
      data: { url: payload.url },
    }),
  )
})

self.addEventListener('notificationclick', (event) => {
  event.notification.close()
  const target = (event.notification.data && event.notification.data.url) || '/'

  event.waitUntil(
    (async () => {
      const windows = await self.clients.matchAll({ type: 'window', includeUncontrolled: true })
      for (const client of windows) {
        if ('focus' in client) {
          await client.focus()
          if ('navigate' in client) await client.navigate(target)
          return
        }
      }
      await self.clients.openWindow(target)
    })(),
  )
})
