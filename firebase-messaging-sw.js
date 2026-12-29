/* Painel Dock Tv — service worker do Firebase Cloud Messaging.
   Só entra em ação depois de colar a configuração do Firebase
   (a mesma de firebase-config.js) aqui embaixo. Enquanto estiver
   "COLE_AQUI", este arquivo não faz nada e o painel segue local.
   Passo a passo no README.md. */
const CONFIG = {
  apiKey: "COLE_AQUI",
  authDomain: "COLE_AQUI",
  projectId: "COLE_AQUI",
  storageBucket: "COLE_AQUI",
  messagingSenderId: "COLE_AQUI",
  appId: "COLE_AQUI"
};

if (CONFIG.apiKey !== "COLE_AQUI") {
  importScripts("https://www.gstatic.com/firebasejs/10.14.1/firebase-app-compat.js");
  importScripts("https://www.gstatic.com/firebasejs/10.14.1/firebase-messaging-compat.js");
  firebase.initializeApp(CONFIG);
  const messaging = firebase.messaging();
  messaging.onBackgroundMessage((payload) => {
    const n = payload.notification || {};
    self.registration.showNotification(n.title || "Painel Dock Tv", {
      body: n.body || "Tem lembrete no painel para você.",
      icon: "icons/icon-192.png",
      badge: "icons/icon-96.png",
      lang: "pt-BR"
    });
  });
}
