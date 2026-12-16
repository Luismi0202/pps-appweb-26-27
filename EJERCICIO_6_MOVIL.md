# Ejercicio 6 – App móvil híbrida (Capacitor) con Firebase como plataforma de respaldo

**Autor:** Luis Miguel Gomila Domínguez
**Aplicación:** panel web "Ludoteca" ([`APPWEB_AUTH`](./APPWEB_AUTH)) convertido en app móvil ([`APP_MOVIL`](./APP_MOVIL))
**Fecha:** 16 de diciembre de 2026

> **Enunciado.** Opciones de desarrollo:
> - Frameworks de desarrollo nativo: Android Studio o Apple Xcode.
> - Frameworks de desarrollo híbrido: más accesibles, sobre todo partiendo de
>   una aplicación web de la que se reutilice el estilo del frontend.
>
> Independientemente del entorno de desarrollo, sería conveniente usar de
> respaldo una plataforma de desarrollo móvil como Google Firebase o AWS Amplify.

**Resultado:** app **híbrida** con **Capacitor 9** que reutiliza el frontend y
el estilo de la web, compilada para **Android** (probada en el emulador) y
generada para **iOS**, conectada a la **API de Render** y con **Firebase**
(Analytics, Crashlytics y App Distribution) como plataforma de respaldo.

<p align="center">
  <img src="APP_MOVIL/docs/capturas/01_login.png" width="250" alt="Login en la app Android">
  &nbsp;&nbsp;
  <img src="APP_MOVIL/docs/capturas/02_panel.png" width="250" alt="Panel en la app Android">
</p>

---

## Dónde está cada cosa

| Qué | Archivo | Sección |
|-----|---------|---------|
| Proyecto de la app (y su README) | [`APP_MOVIL/`](./APP_MOVIL) · [`APP_MOVIL/README.md`](./APP_MOVIL/README.md) | [§3](#3-estructura-del-proyecto) |
| Cómo se reutiliza el frontend | [`APP_MOVIL/scripts/preparar-web.mjs`](./APP_MOVIL/scripts/preparar-web.mjs) | [§4](#4-cómo-se-reutiliza-el-frontend-de-la-web) |
| Integración con Firebase | [`APP_MOVIL/movil/movil.js`](./APP_MOVIL/movil/movil.js) · [`android/build.gradle`](./APP_MOVIL/android/build.gradle) | [§5](#5-firebase-como-plataforma-de-respaldo) |
| Estilo móvil | [`APP_MOVIL/movil/movil.css`](./APP_MOVIL/movil/movil.css) | [§4](#4-cómo-se-reutiliza-el-frontend-de-la-web) |
| Proyecto Android (Android Studio) | [`APP_MOVIL/android/`](./APP_MOVIL/android) | [§6](#6-cómo-compilar-y-ejecutar-la-app-paso-a-paso) |
| Proyecto iOS (Xcode) | [`APP_MOVIL/ios/`](./APP_MOVIL/ios) | [§6](#6-cómo-compilar-y-ejecutar-la-app-paso-a-paso) |
| Tests de frontend de la app móvil | [`APPWEB_AUTH/tests/frontend/movil.test.mjs`](./APPWEB_AUTH/tests/frontend/movil.test.mjs) | [§4](#4-cómo-se-reutiliza-el-frontend-de-la-web) |
| Abrir el emulador en el PC, instalar y depurar la app | — | [§6.1](#61-el-emulador-de-android-en-el-pc) |
| Activar Google Analytics / ver Crashlytics / añadir probadores | Consola de Firebase | [§5.3](#53-activar-google-analytics-paso-a-paso) · [§5.4](#54-ver-los-cierres-en-crashlytics) · [§5.5](#55-añadir-probadores-en-app-distribution-paso-a-paso) |
| Pruebas y resultados | — | [§7](#7-pruebas-y-resultados) |

---

## Índice

1. [Nativo o híbrido: por qué Capacitor](#1-nativo-o-híbrido-por-qué-capacitor)
2. [Firebase o AWS Amplify](#2-firebase-o-aws-amplify)
3. [Estructura del proyecto](#3-estructura-del-proyecto)
4. [Cómo se reutiliza el frontend de la web](#4-cómo-se-reutiliza-el-frontend-de-la-web)
5. [Firebase como plataforma de respaldo](#5-firebase-como-plataforma-de-respaldo) — [activar Analytics](#53-activar-google-analytics-paso-a-paso) · [Crashlytics](#54-ver-los-cierres-en-crashlytics) · [añadir probadores](#55-añadir-probadores-en-app-distribution-paso-a-paso)
6. [Cómo compilar y ejecutar la app (paso a paso)](#6-cómo-compilar-y-ejecutar-la-app-paso-a-paso) — [el emulador en el PC](#61-el-emulador-de-android-en-el-pc) · [compilar e instalar](#62-compilar-e-instalar-la-app)
7. [Pruebas y resultados](#7-pruebas-y-resultados)
8. [Incidencias](#8-incidencias)
9. [Limitaciones y mejoras](#9-limitaciones-y-mejoras)

---

## 1. Nativo o híbrido: por qué Capacitor

| | Nativo (Android Studio / Xcode) | Híbrido (**Capacitor**, elegido) |
|---|---|---|
| Lenguaje | Kotlin/Java (Android) y Swift (iOS): **dos apps distintas** | HTML, CSS y JavaScript: **el frontend que ya existe** |
| Reutiliza el panel web | No: hay que rehacer todas las pantallas | **Sí**: mismo HTML, mismo `styles.css`, mismo `app.js` |
| Acceso al móvil | Total | A través de plugins nativos (Firebase, barra de estado, splash…) |
| Rendimiento | El mejor | Suficiente para una app de gestión como esta |
| Mantenimiento | Tres bases de código (web + Android + iOS) | **Una**: un cambio en la web llega a la app en el siguiente build |

El enunciado apunta a lo mismo: el desarrollo híbrido es más accesible
"partiendo de una aplicación web de la que se reutilice el estilo del
frontend". La Ludoteca ya tiene un frontend completo y *responsive* en
HTML/CSS/JS sin framework, así que la opción híbrida reutiliza todo.

**¿Por qué Capacitor y no otro híbrido?**

| Opción | Por qué no / por qué sí |
|--------|-------------------------|
| **Capacitor** (Ionic) | ✅ Mete **cualquier web existente** en una app nativa sin reescribirla, genera proyectos **reales** de Android Studio y Xcode y tiene plugins oficiales y de la comunidad (Firebase incluido). |
| Cordova | Es el antecesor de Capacitor; hoy está mucho menos mantenido. |
| React Native / Flutter | Son híbridos, pero obligan a **reescribir la interfaz** en React o Dart: no reutilizan el HTML ni el CSS. |
| PWA | Instalable desde el navegador, pero sin acceso al SDK nativo de Firebase ni distribución como app. |

Capacitor **sí usa los entornos nativos** del enunciado: el proyecto `android/`
se abre y compila con **Android Studio** (su SDK y su JDK), y el proyecto `ios/`
con **Xcode**.

---

## 2. Firebase o AWS Amplify

| | **Google Firebase** (elegido) | AWS Amplify |
|---|---|---|
| Integración con Android | SDK nativo de Google; plugins de Capacitor mantenidos (`@capacitor-firebase/*`) | SDK de Amplify; con Capacitor hay que usar el SDK de JavaScript |
| Analítica | **Google Analytics for Firebase** | Amazon Pinpoint |
| Informes de cierres | **Crashlytics** (nativo, con contexto) | No incluido (hay que añadir otra herramienta) |
| Repartir la app a probadores | **App Distribution** (sin Play Store) | No incluido |
| Coste para este proyecto | Gratis (plan Spark) | Capa gratuita, con tarjeta de crédito en la cuenta |
| Lo que ya teníamos | La API, la base de datos y el login propios (JWT) | — |

La app ya tiene **su propio backend** (FastAPI + JWT en Render), así que no
hace falta que la plataforma de respaldo aporte base de datos ni login. Lo que
le falta a una app móvil es lo que da Firebase: **saber cómo se usa**
(Analytics), **enterarse de los fallos en los móviles de los usuarios**
(Crashlytics) y **hacer llegar la app a los probadores** (App Distribution).

---

## 3. Estructura del proyecto

```
APP_MOVIL/
├── package.json              # Capacitor 9.2 + plugins: Firebase Analytics/Crashlytics, splash, status bar
├── capacitor.config.json     # appId com.luismi0202.ludoteca, webDir www (lo genera preparar-web.mjs)
├── scripts/preparar-web.mjs  # Copia ../APPWEB_AUTH/frontend a www/panel/ y le añade lo de móvil
├── movil/
│   ├── movil.js              # Firebase Analytics + Crashlytics (solo dentro de la app)
│   └── movil.css             # Barra de estado, oculta el login social, toques
├── android/                  # Proyecto nativo Android (Gradle, Android Studio)
│   ├── build.gradle          # + plugin de Crashlytics
│   └── app/build.gradle      # Google Services + Crashlytics si hay google-services.json
├── ios/                      # Proyecto nativo iOS (Xcode, Swift Package Manager)
├── docs/capturas/            # Capturas del emulador
├── www/                      # (generado, no se sube) la web que va dentro de la app
└── README.md
```

| Dato | Valor |
|------|-------|
| Identificador de la app | `com.luismi0202.ludoteca` |
| Nombre | Ludoteca |
| Capacitor | 9.2.0 |
| Android | `minSdk` 26 (Android 8), `targetSdk`/`compileSdk` 37 |
| API en producción | `https://pps-appweb-26-27-sju7.onrender.com` |

---

## 4. Cómo se reutiliza el frontend de la web

El frontend **no se duplica**: [`scripts/preparar-web.mjs`](./APP_MOVIL/scripts/preparar-web.mjs)
lo copia de `APPWEB_AUTH/frontend` cada vez que se prepara la app (`npm run sync`).
Un cambio en la web llega a la app en el siguiente build.

```
APPWEB_AUTH/frontend/  ──copia──►  APP_MOVIL/www/panel/   ──cap sync──►  dentro del APK / de la app iOS
  index.html, login.html,           + movil-config.js  (URL de la API)
  styles.css, app.js,               + movil.js         (Firebase)
  auth.js, oauth.js…                + movil.css        (ajustes móvil)
```

**El único cambio necesario en la web:** en el navegador, el panel llama a la
API con rutas relativas (`/api/...`), porque la web y la API están en el mismo
servidor. Dentro de la app las páginas vienen del propio móvil
(`https://localhost/`), así que hay que decirle dónde está la API. Se ha hecho
con una línea en cada script, **compatible hacia atrás**:

```diff
-const API = location.protocol === "file:" ? "http://localhost:8000" : "";
+// La app móvil (Capacitor) define window.LUDOTECA_API con la URL de la API.
+const API = window.LUDOTECA_API ?? (location.protocol === "file:" ? "http://localhost:8000" : "");
```

En `app.js`, `auth.js`, `oauth.js`, `api.html` y `documentacion.html`. En la
web `window.LUDOTECA_API` no existe y **todo funciona exactamente igual**; en
la app lo define `movil-config.js`, que se carga el primero. Hay **6 tests
nuevos** en [`tests/frontend/movil.test.mjs`](./APPWEB_AUTH/tests/frontend/movil.test.mjs)
que lo comprueban (la suite de frontend pasa de 45 a **51 tests, todos en
verde**), y corren en el CI del [ejercicio 5](./EJERCICIO_5_CI.md).

**Ajustes solo para la app** (en la copia, no en la web):

| Ajuste | Por qué |
|--------|---------|
| La web va en `www/panel/` | Las rutas del panel (`/panel/login.html`…) funcionan igual que en la web |
| `"/panel/"` → `"/panel/index.html"` | Dentro de la app, una carpeta no resuelve sola a su `index.html` |
| Se oculta el login con Google/GitHub | Google **bloquea** su pantalla de login dentro de un WebView embebido (`disallowed_useragent`); en la app se entra con email y contraseña |
| Márgenes de la barra de estado (`safe-area-inset`) | Que el contenido no quede debajo del reloj o de la barra de navegación |
| Splash y barra de estado en el morado de la marca (`#5B4BD6`) | Coherencia con el estilo de la web |

El CORS de la API ya admitía cualquier origen, así que **el backend no ha
necesitado ningún cambio**.

---

## 5. Firebase como plataforma de respaldo

### 5.1 El proyecto

Creado con la **CLI de Firebase** desde este equipo:

| Dato | Valor |
|------|-------|
| Proyecto | **Ludoteca** (`ludoteca-app-b9dbb8`) · plan Spark (gratis) |
| App Android | `com.luismi0202.ludoteca` · `1:966412459533:android:56186a7b62b02a0dca3f44` |
| App iOS | `com.luismi0202.ludoteca` · `1:966412459533:ios:be4dc1542900d86fca3f44` |
| Consola | <https://console.firebase.google.com/project/ludoteca-app-b9dbb8/overview> |

```powershell
firebase projects:create ludoteca-app-b9dbb8 --display-name "Ludoteca"
```

```powershell
firebase apps:create ANDROID "Ludoteca Android" --package-name com.luismi0202.ludoteca --project ludoteca-app-b9dbb8
```

```powershell
firebase apps:create IOS "Ludoteca iOS" --bundle-id com.luismi0202.ludoteca --project ludoteca-app-b9dbb8
```

La configuración de cada app (`google-services.json` para Android y
`GoogleService-Info.plist` para iOS) se descarga con `firebase apps:sdkconfig`
(comandos en el [README de la app](./APP_MOVIL/README.md#firebase)). **No se
sube al repositorio** (`.gitignore`). Sin ella la app compila y funciona igual,
solo que sin Firebase: el plugin de Crashlytics de Gradle solo se aplica si el
archivo existe.

### 5.2 Los tres servicios

| Servicio | Qué hace en la Ludoteca | Cómo está integrado |
|----------|-------------------------|---------------------|
| **Analytics** | Pantallas visitadas (`screen_view`: login, panel…), inicios de sesión (`login`), identificador numérico del usuario y su **rol** como propiedad | [`movil.js`](./APP_MOVIL/movil/movil.js) llama al plugin nativo `@capacitor-firebase/analytics` |
| **Crashlytics** | Informes de **cierres de la app** y de **errores de JavaScript** no capturados, con contexto: pantalla, URL de la API e id del usuario | `@capacitor-firebase/crashlytics` + plugin de Gradle `firebase-crashlytics-gradle` 3.0.8; `movil.js` escucha `error` y `unhandledrejection` |
| **App Distribution** | Repartir el APK a probadores con un enlace, **sin Play Store** | CLI: `firebase appdistribution:distribute` |

**Privacidad:** a Firebase solo se envía el **id numérico** del usuario y su
rol, nunca el email ni la contraseña. Los fallos de red y de sesión caducada no
se envían a Crashlytics, porque ya se muestran al usuario y no son fallos de la app.

### 5.3 Activar Google Analytics (paso a paso)

> ✅ **Estado actual: activado.** Propiedad de Google Analytics
> `ludoteca-app-b9dbb8` (ID 570418783), en la cuenta "Default Account for
> Firebase", con un flujo de datos para **Ludoteca Android** y otro para
> **Ludoteca iOS**. Los eventos de la app ya se ven en DebugView (§7.2). Los
> pasos siguientes quedan como referencia para otro proyecto.

El proyecto se creó con la CLI, que **no** activa Google Analytics. La app ya
envía los eventos (§7.2), pero para **verlos en los paneles** hay que vincular
el proyecto a una cuenta de Google Analytics. Solo se hace una vez y lo tiene
que hacer el dueño del proyecto, porque hay que aceptar las condiciones de
Google Analytics.

1. Entra en la consola de Firebase:
   <https://console.firebase.google.com/project/ludoteca-app-b9dbb8/overview>
   (con la misma cuenta de Google con la que hiciste `firebase login`).
2. Arriba a la izquierda, junto a **Descripción general del proyecto**, pulsa el
   icono de la **rueda dentada ⚙️** → **Configuración del proyecto**.
3. Abre la pestaña **Integraciones**.
4. En la tarjeta **Google Analytics**, pulsa **Habilitar** (*Enable*).
5. Elige la **cuenta de Google Analytics**:
   - si no tienes ninguna, **Crear una cuenta nueva** y ponle un nombre (por
     ejemplo, `Ludoteca`);
   - si ya tienes una, selecciónala.
6. Elige la **ubicación de Analytics** (España), marca la casilla de **aceptar
   las condiciones** de Google Analytics y pulsa **Habilitar Google Analytics**.
7. Espera a que termine (unos segundos). En la tarjeta saldrá *"Vinculado"*.

**No hace falta volver a compilar la app:** el `google-services.json` actual
sirve igual.

#### Ver los eventos al momento (DebugView)

Los paneles normales de Analytics tardan **hasta 24 horas** en mostrar los
datos. Para verlos **en directo** mientras pruebas en el emulador:

1. Con el emulador abierto, activa el modo depuración de Analytics para la app:

```powershell
& "$env:LOCALAPPDATA\Android\Sdk\platform-tools\adb.exe" shell setprop debug.firebase.analytics.app com.luismi0202.ludoteca
```

2. Cierra la app del todo y vuelve a abrirla en el emulador.
3. En la consola: menú de la izquierda → **Analytics** → **DebugView**.
   En unos segundos aparece el emulador y, en la línea de tiempo, los eventos
   según usas la app: `screen_view` (login, index), `login`…
4. Para desactivarlo al terminar:

```powershell
& "$env:LOCALAPPDATA\Android\Sdk\platform-tools\adb.exe" shell setprop debug.firebase.analytics.app .none.
```

### 5.4 Ver los cierres en Crashlytics

1. En la consola: menú de la izquierda → **Crashlytics** (en *Ejecución y
   supervisión* / *Run*), y elige la app Android.
2. Aparecerán los cierres enviados, como el **"Cierre de prueba de
   Crashlytics"** de las pruebas (§7.2). Si la primera vez ves una pantalla de
   "Agregar SDK", pulsa *Ir al panel* o espera unos minutos: el informe llega
   la siguiente vez que se abre la app tras el cierre.
3. Para provocar otro cierre de prueba, con la app abierta en el emulador: en
   Chrome, `chrome://inspect` → *inspect* en la app (ver §6.1) → en la consola
   escribe `ludotecaProbarCrashlytics()` → vuelve a abrir la app.

### 5.5 Añadir probadores en App Distribution (paso a paso)

**Estado actual:** ya existe el grupo **Clase** (alias `clase`) con el autor
como probador, y la release **1.0 (1)** está distribuida a ese grupo (§7.4).
Para añadir más probadores, basta con meterlos en el grupo y volver a distribuir.

**Desde la consola (lo más fácil):**

1. En la consola: menú de la izquierda → **App Distribution** (en *Ejecución y
   supervisión* / *Run*). Si es la primera vez, pulsa **Comenzar** (*Get started*).
2. Arriba, comprueba que está seleccionada la app **Android
   (com.luismi0202.ludoteca)**.
3. Pestaña **Probadores y grupos** (*Testers & Groups*) → **Añadir grupo**
   (*Add group*) → ponle un nombre, por ejemplo `clase`.
4. Dentro del grupo, **Añadir probadores** (*Add testers*) y escribe los emails
   de quienes vayan a probar la app (tu propio email también vale) → **Añadir**.
5. Pestaña **Versiones** (*Releases*) → pulsa la versión **1.0 (1)**.
6. En **Probadores y grupos** de esa versión, añade el grupo `clase` y pulsa
   **Distribuir** (*Distribute*).

**Desde la terminal (alternativa):**

```powershell
firebase appdistribution:testers:add correo1@ejemplo.com correo2@ejemplo.com --group-alias clase --project ludoteca-app-b9dbb8
```

(`clase` es el **alias** del grupo: la consola lo muestra junto al nombre al
crearlo; si el grupo no existe, créalo antes en la consola.)

Y en cada versión nueva se reparte directamente al subirla, con `--groups`
(alias de grupos) o `--testers` (emails sueltos):

```powershell
firebase appdistribution:distribute android/app/build/outputs/apk/debug/app-debug.apk --app 1:966412459533:android:56186a7b62b02a0dca3f44 --groups clase --release-notes "Cambios de esta versión"
```

**Qué tiene que hacer cada probador en su móvil Android:**

1. Le llega un email de Firebase App Distribution: *"Has sido invitado a
   probar Ludoteca"*. Lo abre **en el móvil** y pulsa **Comenzar**.
2. Inicia sesión con su cuenta de Google y acepta la invitación.
3. Sigue los pasos para instalar la app **Firebase App Tester** (desde la propia
   web de la invitación) o descarga el APK directamente.
4. En App Tester aparece **Ludoteca 1.0 (1)** → **Descargar** → **Instalar**.
5. La primera vez, Android pide permitir **"Instalar aplicaciones desconocidas"**
   para App Tester o para el navegador: se activa y se vuelve atrás.
6. Cuando subas una versión nueva, le llega un aviso y la actualiza desde App Tester.

---

## 6. Cómo compilar y ejecutar la app (paso a paso)

### Requisitos

| Para | Necesitas |
|------|-----------|
| Todo | Node.js 22+ y npm |
| Android | **Android Studio**, que trae el SDK de Android y el JDK 21. Un emulador (*Device Manager*) o un móvil con la depuración USB activada |
| iOS | Un **Mac con Xcode** (Apple no permite compilar iOS en Windows) |
| Firebase | `firebase login` y descargar `google-services.json` (§5.1) |

### 6.1 El emulador de Android en el PC

El emulador es un **móvil Android virtual** que corre en el PC. Viene con
Android Studio. En este equipo ya hay uno creado: **`Medium_Phone_API_36.0`**
(un móvil mediano con Android 16, API 36).

#### Opción A: desde Android Studio (la más cómoda)

1. Abre **Android Studio**.
2. Abre el **Device Manager**: menú *View → Tool Windows → Device Manager*, o el
   icono del móvil en la barra lateral derecha. En la pantalla de bienvenida
   está en *More Actions → Virtual Device Manager*.
3. En la lista sale **Medium Phone API 36**. Pulsa el botón **▶ (Start)**.
4. Se abre una ventana con el móvil. La primera vez tarda 1-2 minutos en
   arrancar; las siguientes, menos.

#### Opción B: desde PowerShell (sin abrir Android Studio)

Ver los emuladores que hay creados:

```powershell
& "$env:LOCALAPPDATA\Android\Sdk\emulator\emulator.exe" -list-avds
```

Arrancar el de este equipo:

```powershell
& "$env:LOCALAPPDATA\Android\Sdk\emulator\emulator.exe" -avd Medium_Phone_API_36.0
```

Deja esa terminal abierta mientras uses el emulador (cerrarla lo apaga). Para
comprobar que está listo:

```powershell
& "$env:LOCALAPPDATA\Android\Sdk\platform-tools\adb.exe" devices
```

Debe salir una línea como `emulator-5554   device`. Si pone `offline`, aún
está arrancando: espera unos segundos.

> 💡 Para no escribir la ruta completa cada vez, añade al `PATH` de Windows las
> carpetas `%LOCALAPPDATA%\Android\Sdk\platform-tools` y
> `%LOCALAPPDATA%\Android\Sdk\emulator`. Así basta con `adb devices` y
> `emulator -avd Medium_Phone_API_36.0`.

#### Si no hay ningún emulador creado (en otro PC)

En Android Studio → **Device Manager** → **+** (*Create Virtual Device*) → elige
un teléfono (por ejemplo *Medium Phone*) → una imagen del sistema reciente con
**Google Play** (descárgala con el enlace *Download*) → **Finish**.

#### Instalar y abrir la app en el emulador

Con el emulador arrancado y la app compilada (§6.2):

- **Arrastrando:** arrastra el archivo
  `APP_MOVIL\android\app\build\outputs\apk\debug\app-debug.apk` sobre la
  ventana del emulador. Se instala solo y aparece **Ludoteca** en el cajón de
  aplicaciones (desliza hacia arriba en la pantalla de inicio).
- **Con adb:**

```powershell
& "$env:LOCALAPPDATA\Android\Sdk\platform-tools\adb.exe" install -r APP_MOVIL\android\app\build\outputs\apk\debug\app-debug.apk
```

```powershell
& "$env:LOCALAPPDATA\Android\Sdk\platform-tools\adb.exe" shell am start -n com.luismi0202.ludoteca/.MainActivity
```

- **Desde Android Studio:** con el proyecto abierto (`npm run android:abrir`),
  elige el emulador en el desplegable de dispositivos de arriba y pulsa
  **▶ Run 'app'**. Compila, instala y abre la app en un paso.

#### Usar la app en el emulador

- Se maneja con el ratón como si fuera el dedo; el teclado del PC sirve para escribir.
- Con la versión de **producción** (`npm run sync`), la app habla con Render:
  la primera vez puede tardar ~1 minuto si el servicio estaba dormido.
- Con la versión **local** (`npm run sync:local`), arranca antes la API en el
  PC (`python tests/servidor_aislado.py --port 8000` desde `APPWEB_AUTH`, o el
  `docker compose up -d` del [ejercicio 4](./EJERCICIO_4_DOCKER.md)) y entra con
  `admin@ludoteca.local` / `admin123`.

#### Ver lo que pasa dentro de la app (depurar)

La app es una página web dentro de un WebView, así que se depura con las
herramientas de Chrome:

1. Con la app abierta en el emulador, abre **Chrome** en el PC y ve a
   `chrome://inspect/#devices`.
2. Aparece el emulador con la página `https://localhost/panel/…`. Pulsa
   **inspect**.
3. Se abren las DevTools: **consola**, peticiones de **red** a la API,
   `localStorage` con los tokens… igual que en la web.

Para ver los mensajes nativos (Firebase, Capacitor) desde PowerShell:

```powershell
& "$env:LOCALAPPDATA\Android\Sdk\platform-tools\adb.exe" logcat -s Capacitor FirebaseCrashlytics FirebaseApp
```

#### Apagar el emulador

Cierra su ventana (o, en Device Manager, **■ Stop**). Al volver a arrancarlo la
app sigue instalada.

#### En un móvil Android de verdad

1. En el móvil: *Ajustes → Información del teléfono* → pulsa 7 veces en
   **Número de compilación** para activar las *Opciones de desarrollador*.
2. *Ajustes → Sistema → Opciones de desarrollador* → activa **Depuración USB**.
3. Conéctalo por USB al PC y acepta el aviso *"¿Permitir depuración USB?"*.
4. `adb devices` lo muestra, y se instala igual que en el emulador (`adb install`
   o ▶ Run en Android Studio). También se puede pasar el APK al móvil y abrirlo,
   o usar App Distribution (§5.5).

### 6.2 Compilar e instalar la app

#### Android

**1. Instalar dependencias** (desde `APP_MOVIL`):

```powershell
cd APP_MOVIL
```

```powershell
npm install
```

**2. Preparar la web y sincronizar con Android.** Copia el frontend, lo
configura contra la API de Render y lo mete en el proyecto Android:

```powershell
npm run sync
```

**3a. Abrirlo en Android Studio** y pulsar ▶ *Run* con el emulador ([§6.1](#61-el-emulador-de-android-en-el-pc)) o el móvil
seleccionado:

```powershell
npm run android:abrir
```

**3b. O compilar el APK desde la terminal:**

```powershell
npm run android:apk
```

El APK queda en `android/app/build/outputs/apk/debug/app-debug.apk`. Para
instalarlo en el emulador o en el móvil conectado:

```powershell
& "$env:LOCALAPPDATA\Android\Sdk\platform-tools\adb.exe" install -r android\app\build\outputs\apk\debug\app-debug.apk
```

**Probar contra una API local** (por ejemplo la de `python tests/servidor_aislado.py --port 8000`
o la del contenedor Docker del [ejercicio 4](./EJERCICIO_4_DOCKER.md)): `npm run sync:local`.
La app apunta a `http://10.0.2.2:8000`, que es el PC visto desde el emulador.
Antes de subir cambios, vuelve a `npm run sync` (producción).

#### iOS (en un Mac)

```bash
cd APP_MOVIL && npm install
npm run sync:ios      # copia la web y prepara los paquetes Swift
npm run ios:abrir     # abre el proyecto en Xcode
```

En Xcode: elegir un simulador o iPhone → ▶ *Run*. Para Firebase hay que dejar
`GoogleService-Info.plist` en `ios/App/App/`.

#### Repartir a probadores (App Distribution)

Primero hay que crear el grupo de probadores ([§5.5](#55-añadir-probadores-en-app-distribution-paso-a-paso)); después, en cada versión:

```powershell
firebase appdistribution:distribute android/app/build/outputs/apk/debug/app-debug.apk --app 1:966412459533:android:56186a7b62b02a0dca3f44 --release-notes "Cambios de esta versión" --testers "correo@ejemplo.com"
```

---

## 7. Pruebas y resultados

Todo probado el 16/12/2026 en Windows 11, con Android Studio (SDK 34–37,
JDK 21) y el emulador **Medium Phone, API 36**.

### 7.1 Compilación

| Paso | Resultado |
|------|-----------|
| `npm install` (Capacitor 9.2 + plugins) | ✅ 209 paquetes |
| `npx cap add android` | ✅ Proyecto Android generado |
| `npx cap add ios` | ✅ Proyecto Xcode generado (aviso de enlaces simbólicos, ver §8) |
| 1.ª compilación del APK (descarga Gradle y el SDK de Android 37) | ✅ `BUILD SUCCESSFUL in 10m 39s` · 8,4 MB |
| Compilación con Firebase (Google Services + Crashlytics) | ✅ `BUILD SUCCESSFUL` en 1 min 13 s · 8,8 MB |
| Compilación de producción (API de Render) | ✅ `BUILD SUCCESSFUL in 21s` |
| Tests de frontend (web + app móvil) | ✅ **51/51** |

### 7.2 La app en el emulador (contra una API local con BD temporal)

| Prueba | Resultado |
|--------|-----------|
| Instalar y abrir | ✅ Arranca sin cerrarse; splash y luego el login |
| Firebase al arrancar | ✅ `FirebaseApp initialization successful` · `Initializing Firebase Crashlytics 21.1.1` |
| Pantalla de login | ✅ Mismo diseño que la web, adaptado al móvil, **sin** botones de Google/GitHub (captura 1) |
| Iniciar sesión con la cuenta de ejemplo | ✅ Entra al panel como **admin / Administrador** |
| Panel | ✅ Catálogo con **10 juegos**, pestañas, "Nuevo juego" y pie **"API conectada"** (captura 2) |
| Analytics | ✅ Eventos enviados al SDK nativo: `setCurrentScreen` y `screen_view` (index, login), `setUserId` = 1, propiedad `rol` |
| Analytics, envío a Google (con Analytics ya vinculado) | ✅ `Network upload successful with code 204` en el log del móvil |
| Analytics en la consola (DebugView) | ✅ Los eventos de la app aparecen en tiempo real: 5 a las 14:19 y 7 a las 14:20, entre ellos `screen_view` (captura 3) |
| Crashlytics, cierre forzado (`ludotecaProbarCrashlytics()`) | ✅ `RuntimeException: Cierre de prueba de Crashlytics` |
| Crashlytics, envío del informe | ✅ `Crashlytics report successfully enqueued to DataTransport` y, al reabrir, `Loaded cached settings` del servidor |

<p align="center">
  <img src="APP_MOVIL/docs/capturas/03_debugview.png" width="520" alt="Eventos de la app en DebugView de Firebase Analytics">
  <br><em>Captura 3: eventos de la app llegando a DebugView de Firebase Analytics.</em>
</p>

### 7.3 Versión de producción (API de Render)

Para no meter credenciales en el despliegue real, en producción se
comprobaron peticiones **públicas** desde dentro de la app:

| Petición desde la app | Resultado |
|-----------------------|-----------|
| Configuración | ✅ `API = https://pps-appweb-26-27-sju7.onrender.com`, sin HTTP sin cifrar (`allowMixedContent: false`) |
| `GET /api/salud` | ✅ **200** `{"estado":"ok"}` (CORS correcto desde `https://localhost`) |
| `GET /api/videojuegos` sin token | ✅ **401**, lo esperado |
| `GET /api/auth/oauth/proveedores` | ✅ `{"google":true,"github":true}` (la API responde; en la app los botones siguen ocultos a propósito) |

### 7.4 App Distribution

| Paso | Resultado |
|------|-----------|
| Subir el APK de producción | ✅ **Release 1.0 (1)** publicada en el proyecto Ludoteca, con notas de la versión |
| Grupo de probadores | ✅ Grupo **Clase** (alias `clase`) creado con la CLI: `firebase appdistribution:groups:create "Clase" clase` |
| Probador | ✅ El autor, añadido al grupo con `firebase appdistribution:testers:add … --group-alias clase` |
| Distribución | ✅ Release **1.0 (1)** distribuida al grupo `clase` (*"distributed to testers/groups successfully"*): el probador recibe el email de invitación |

---

## 8. Incidencias

| Incidencia | Causa | Solución |
|------------|-------|----------|
| `firebase projects:create` → *401 invalid authentication credentials* | La sesión de la CLI de Firebase había caducado (token de 2025) | `firebase login --reauth`, iniciando sesión en el navegador hasta ver *Success! Logged in* |
| `cap add ios` / `cap sync ios` → *EPERM: operation not permitted, symlink* | Capacitor 9 crea enlaces simbólicos para los paquetes Swift y Windows no lo permite sin el "modo desarrollador" | No afecta: iOS solo se compila en un Mac, donde `npm run sync:ios` los crea. Los scripts de Android usan `cap sync android` para no fallar por esto |
| Aviso `EBADENGINE` (`@firebase/*` pide Node 24.12) | El SDK **web** de Firebase, que el plugin declara como dependencia | Sin efecto: la app usa el SDK **nativo** de Firebase |
| 1.ª compilación de 10 minutos | Gradle descarga sus dependencias y el SDK de Android 37 que pide Capacitor 9 | Solo la primera vez; después tarda unos 20 s |
| Pantalla en blanco en una captura del emulador | La captura se hizo mientras la app cambiaba de `index.html` a `login.html` | Inspeccionando el WebView con el depurador remoto de Chrome se vio que la app estaba bien |
| El panel en `/panel/` no cargaba dentro de la app | En la app, una carpeta no resuelve sola a su `index.html` | `preparar-web.mjs` usa `/panel/index.html` en la copia de la app |

---

## 9. Limitaciones y mejoras

| Limitación / mejora | Cómo |
|---------------------|------|
| **Login con Google/GitHub en la app** (ahora oculto) | Abrir el login en el navegador del sistema con `@capacitor/browser` y volver a la app con un *deep link* (`com.luismi0202.ludoteca://…`), o usar el login nativo de Google (Credential Manager) |
| **Versión para Play Store** | APK/AAB de *release* firmado con un *keystore* propio (`./gradlew bundleRelease`) |
| **Compilar el APK en el CI** | Un job en GitHub Actions (`ubuntu-latest` trae el SDK de Android) que haga `npm ci`, `npm run sync` y `gradlew assembleDebug`, y lo suba a App Distribution |
| **Compilar iOS sin Mac propio** | Runners `macos-latest` de GitHub Actions o servicios como Codemagic |
| **Notificaciones push** | Firebase Cloud Messaging (`@capacitor-firebase/messaging`) y que el backend las envíe |
| **Funcionar sin conexión** | Cachear el catálogo (Service Worker o `@capacitor/preferences`) |
| **Analytics** | Ya vinculado ([§5.3](#53-activar-google-analytics-paso-a-paso)). Siguiente paso: eventos propios del negocio (juego añadido a la colección, búsquedas) para ver qué se usa más |
