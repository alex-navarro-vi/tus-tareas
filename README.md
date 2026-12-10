# 🏠 Tus Tareas — Casa limpia, puntos ganados

App web **gamificada** para gestionar las tareas de casa: sacar/poner el lavavajillas,
recoger las cacas del perro, tirar la basura, recoger la cocina y tu habitación, barrer,
aspirar… y **todas las que quieras añadir**.

Al completar una tarea ganas **XP** ⭐ y **monedas** 🪙, subes de **nivel**, mantienes tu
**racha** 🔥, desbloqueas **logros** 🏅 y haces evolucionar a tu **mascota avatar** 🥚→🐣→🦊→🐲👑.
Las monedas se canjean en la **tienda de premios** que defines tú (ver una serie, pedir
comida, tarde libre…). Todo con confeti a pantalla completa y recompensas muy visuales.

- **Móvil primero** (botones grandes, ideal para usar en casa) y responsive en PC.
- **Login privado** con Firebase (Google o correo+contraseña) — sin cuenta no se entra.
- **Sincronizado** móvil ⇄ PC con Firestore (tus datos, solo tuyos).
- **Gratis**: publicación en **GitHub Pages** (`<tu-usuario>.github.io/tus-tareas/`).

> Desarrollo en local: incluye un **modo demo** funcional (localStorage) para probarla
> sin configurar nada. Cuando conectes Firebase, el demo ya no hace falta.

---

## 1) Crear el proyecto Firebase (gratis, ~3 minutos)

> Esto solo puedes hacerlo tú, con tu cuenta de Google. El plan gratuito (Spark) basta y sobra.

1. Entra en [console.firebase.google.com](https://console.firebase.google.com) → **Crear proyecto**
   (nombre libre, ej. `tus-tareas`). Desactiva Google Analytics si te lo pregunta (no hace falta).
2. **Authentication** → **Sign-in method**:
   - Activa **Google**.
   - Activa **Correo electrónico/contraseña** (para poder entrar también con email).
3. **Firestore Database** → **Crear base de datos** → modo **producción**.
   - En *Reglas*, pega el contenido de [`firestore.rules`](firestore.rules) y pulsa **Publicar**.
     (Cada usuario solo accede a `users/{suUid}`, nada más.)
4. **Configuración del proyecto** (rueda ⚙️) → **Tus apps** → **Web** (`</>`).
   - Registra la app (nombre libre, ej. `tus-tareas-web`). Te dará la **configuración** (`apiKey`, `authDomain`, `projectId`…).
5. Pega esa configuración en [`firebase-config.js`](firebase-config.js) sustituyendo los `TU_...`.
   - En `window.ALLOWED_EMAILS` pon **tu correo** (ej. `["tu@correo.com"]`) para que
     **solo tú puedas entrar** (Google o email). Dejarlo vacío `[]` permite a cualquier
     cuenta autenticada, aunque cada usuario solo ve sus propios datos.
6. En Firebase → **Authentication → Settings → Authorized domains**, añade tu dominio de GitHub Pages:
   `<tu-usuario>.github.io` (imprescindible para que el login con Google funcione en la web).

> 🔐 Nota: las claves de Firebase en una web son **públicas por diseño** (viajan en el código).
> La seguridad real la dan las **reglas de Firestore** + el login: nadie puede leer tus datos
> sin tu cuenta, y cada usuario solo ve lo suyo.

## 2) Publicar en GitHub Pages

```bash
# desde la carpeta del proyecto (ya es repo git en local)
git add -A
git commit -m "Tus Tareas: app gamificada de tareas (v1)"
# crea el repo en github.com → New repository → nombre: tus-tareas → Public
git branch -M main
git remote add origin https://github.com/<TU_USUARIO>/tus-tareas.git
git push -u origin main
```

En GitHub: repo **tus-tareas** → **Settings → Pages** → *Build and deployment* →
**Deploy from a branch** → rama **`main`**, carpeta **`/ (root)`** → **Save**.

Tu app quedará en: **`https://<tu-usuario>.github.io/tus-tareas/`** 📣

> 💡 En el móvil: abre la URL → menúata del navegador → **“Añadir a pantalla de inicio”**.
> Se comportará como una app (icono propio, sin barras del navegador).

## 3) Uso diario

- **Hoy**: marca **¡Hecha! 🎉** en cada tarea → confeti, `+XP`, `+🪙`, y se programa la siguiente
  (diaria / semanal con día elegido / una sola vez). Si te equivocas, **Deshacer**.
- **Tareas**: crea/edita las tuyas (nombre, icono, repetición, XP y monedas a tu gusto).
  Vienen precargadas las 8 de casa.
- **Premios**: define tus recompensas y su precio en monedas; **Canjear** al conseguirlas.
- **Progreso**: estadísticas, **calendario** del mes (toca un día para ver qué hiciste) y **logros**.
- **Cabecera siempre visible**: nivel, barra XP, monedas, racha 🔥 y tu mascota evolucionando.

### Reglas del juego (llamadas “curva”)
- XP para subir de nivel: 100, 255, 440, 650… (`xpForLevel = 100 · nivel^1.35`).
- Racha: hacer al menos una tarea al día mantiene la racha; un día sin nada la reinicia.
- Mascota: evoluciona en 10 etapas (🥚 Huevo → 👑 Rey/Reina de la casa, nivel 50).
- Logros: primera tarea, 10/50/100 tareas, rachas de 3/7/30 días, niveles 5 y 10, día perfecto…

---

## Estructura

| Archivo | Qué es |
|---|---|
| `index.html` | Estructura de la app (login + 4 vistas + modales) |
| `styles.css` | Diseño móvil-primero: cabecera verde, tarjetas, confeti, toasts |
| `app.js` | Lógica: Auth, Firestore/demo, juego (XP, rachas, logros), render |
| `firebase-config.js` | **Tu configuración de Firebase** (a rellenar en el paso 1) |
| `firestore.rules` | Reglas de seguridad (solo tus datos, por usuario) |
| `manifest.webmanifest` / `icon.svg` | Instalable como app en el móvil |

Datos en Firestore: `users/{uid}` (perfil: XP, monedas, racha, logros) y subcolecciones
`tasks`, `rewards`, `completions`, `redemptions`. En modo demo todo vive en `localStorage`.
