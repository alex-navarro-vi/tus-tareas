// ============================================================
//  PEGA AQUÍ LA CONFIGURACIÓN DE TU PROYECTO FIREBASE
//  (Firebase Console → Configuración del proyecto → Tus apps → Web)
//  Mientras las claves sigan siendo "TU_API_KEY" etc., la app
//  funcionará en modo demo (localStorage) para probarla.
//  Estas claves son públicas por diseño: la seguridad real la
//  ponen las reglas de Firestore (ver firestore.rules).
// ============================================================
window.FIREBASE_CONFIG = {
  apiKey: "TU_API_KEY",
  authDomain: "TU_PROJECT_ID.firebaseapp.com",
  projectId: "TU_PROJECT_ID",
  storageBucket: "TU_PROJECT_ID.appspot.com",
  messagingSenderId: "TU_SENDER_ID",
  appId: "TU_APP_ID"
};

// Correo(s) con acceso permitido. RECOMENDADO: pon aquí tu correo
// (ej. ["tu@correo.com"]) para que solo tú puedas entrar.
// Déjalo vacío [] solo si prefieres permitir a cualquier cuenta
// que inicie sesión (cada usuario vería solo SUS datos igualmente).
window.ALLOWED_EMAILS = ["alnavi2904@gmail.com"];
