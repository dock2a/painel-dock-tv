// ============================================================
// Painel Dock Tv — configuração do Firebase (opcional, para
// sincronizar clientes e receber notificação com o app fechado)
//
// COMO LIGAR (passo a passo completo no README.md):
// 1. Crie um projeto grátis em https://console.firebase.google.com
// 2. Adicione um "app da Web" e copie o objeto firebaseConfig
// 3. Cole os valores abaixo, no lugar dos textos "COLE_AQUI"
// 4. Em Cloud Messaging, gere o par de chaves Web Push (VAPID)
//    e cole a chave pública em vapidKey.
//
// Enquanto estiver "COLE_AQUI", o painel funciona 100% neste
// aparelho (localStorage), sem Firebase. Nada quebra.
// Essas chaves de app web do Firebase são públicas por natureza
// (a segurança vem das regras do Firestore), não são senha.
// ============================================================
window.PAINEL_FIREBASE = {
  apiKey: "COLE_AQUI",
  authDomain: "COLE_AQUI",
  projectId: "COLE_AQUI",
  storageBucket: "COLE_AQUI",
  messagingSenderId: "COLE_AQUI",
  appId: "COLE_AQUI",
  vapidKey: "COLE_AQUI" // chave pública Web Push (VAPID) do Cloud Messaging
};
