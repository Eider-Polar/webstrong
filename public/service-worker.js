self.addEventListener('push', (event) => {
  let data = { title: 'STRONG GYM', body: 'Tienes una nueva notificación de tu entrenamiento.' };
  if (event.data) {
    try {
      data = event.data.json();
    } catch (e) {
      data.body = event.data.text();
    }
  }

  const options = {
    body: data.mensaje || data.body || 'Alerta de entrenamiento o membresía en STRONG GYM',
    icon: data.icon || 'https://res.cloudinary.com/dalwp94xc/image/upload/v1795885350/stronggym/ecommerce/c1i1gj6x4em18mgrwab2.jpg',
    badge: data.badge || 'https://res.cloudinary.com/dalwp94xc/image/upload/v1795885350/stronggym/ecommerce/c1i1gj6x4em18mgrwab2.jpg',
    vibrate: [100, 50, 100],
    data: {
      url: data.url || '/'
    }
  };

  event.waitUntil(
    self.registration.showNotification(data.titulo || data.title || 'STRONG GYM', options)
  );
});

self.addEventListener('notificationclick', (event) => {
  event.notification.close();
  event.waitUntil(
    clients.matchAll({ type: 'window', includeUncontrolled: true }).then((clientList) => {
      for (const client of clientList) {
        if (client.url === '/' && 'focus' in client) {
          return client.focus();
        }
      }
      if (clients.openWindow) {
        return clients.openWindow(event.notification.data?.url || '/');
      }
    })
  );
});
