// Horizon 360 : service worker des notifications (Web Push).
// Affiche la notification recue du serveur et ouvre la bonne page au clic.

self.addEventListener("install", () => self.skipWaiting());
self.addEventListener("activate", (event) => event.waitUntil(self.clients.claim()));

self.addEventListener("push", (event) => {
  let donnees = {};
  try {
    donnees = event.data ? event.data.json() : {};
  } catch {
    donnees = { titre: "Horizon 360", corps: event.data ? event.data.text() : "" };
  }
  const titre = donnees.titre || "Horizon 360";
  event.waitUntil(
    self.registration.showNotification(titre, {
      body: donnees.corps || "",
      icon: "/logo-horizon360-icone.png",
      badge: "/logo-horizon360-icone.png",
      image: donnees.image,
      tag: donnees.etiquette,
      renotify: !!donnees.etiquette,
      data: { url: donnees.url || "/" },
    })
  );
});

self.addEventListener("notificationclick", (event) => {
  event.notification.close();
  const url = new URL((event.notification.data && event.notification.data.url) || "/", self.location.origin).href;
  event.waitUntil(
    self.clients.matchAll({ type: "window", includeUncontrolled: true }).then((fenetres) => {
      for (const f of fenetres) {
        if (new URL(f.url).origin === self.location.origin && "focus" in f) {
          f.navigate(url);
          return f.focus();
        }
      }
      return self.clients.openWindow(url);
    })
  );
});
