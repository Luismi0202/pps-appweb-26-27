# Ludoteca móvil (app híbrida con Capacitor)

App Android / iOS del panel **Ludoteca**. Es una app **híbrida**: reutiliza el
frontend de la web ([`../APPWEB_AUTH/frontend`](../APPWEB_AUTH/frontend)), con su
mismo estilo, dentro de una app nativa hecha con **[Capacitor](https://capacitorjs.com)**,
y habla con la API de Render. **Firebase** hace de plataforma de respaldo:
Analytics, Crashlytics y App Distribution.

Explicación completa, decisiones y resultados en
[`../EJERCICIO_6_MOVIL.md`](../EJERCICIO_6_MOVIL.md).

## Requisitos

- Node.js 22+ y npm
- **Android:** Android Studio (trae el SDK y el JDK 21). Un emulador o un móvil
  con la depuración USB activada.
- **iOS:** un Mac con Xcode (no se puede compilar en Windows).

## Estructura

```
APP_MOVIL/
├── package.json             # Capacitor 9 + plugins (Firebase, splash, status bar)
├── capacitor.config.json    # Lo genera scripts/preparar-web.mjs (producción o local)
├── scripts/preparar-web.mjs # Copia el frontend de la web a www/ y le añade lo de móvil
├── movil/
│   ├── movil.js             # Firebase Analytics + Crashlytics (solo dentro de la app)
│   └── movil.css            # Ajustes de estilo para móvil
├── android/                 # Proyecto nativo de Android (Android Studio)
├── ios/                     # Proyecto nativo de iOS (Xcode)
└── www/                     # (generado) web que va dentro de la app
```

## Uso

```powershell
npm install
```

| Quiero… | Comando |
|---------|---------|
| Preparar la app contra la API de **producción** (Render) | `npm run sync` |
| Prepararla contra una API **local** (emulador → tu PC, puerto 8000) | `npm run sync:local` |
| Compilar el APK de Android | `npm run android:apk` → `android/app/build/outputs/apk/debug/app-debug.apk` |
| Abrir el proyecto en Android Studio (ejecutar, emulador, depurar) | `npm run android:abrir` |
| En un Mac: preparar y abrir el proyecto de iOS en Xcode | `npm run sync:ios` y `npm run ios:abrir` |

> Antes de subir cambios a Git, deja la configuración en producción
> (`npm run sync`): el modo local permite HTTP sin cifrar hacia el PC.

## Firebase

El proyecto de Firebase es **Ludoteca** (`ludoteca-app-b9dbb8`). Los archivos
de configuración no se suben al repositorio (`.gitignore`); se descargan con
la CLI de Firebase (`firebase login` antes):

```powershell
firebase apps:sdkconfig ANDROID 1:966412459533:android:56186a7b62b02a0dca3f44 --project ludoteca-app-b9dbb8 -o android/app/google-services.json
```

```powershell
firebase apps:sdkconfig IOS 1:966412459533:ios:be4dc1542900d86fca3f44 --project ludoteca-app-b9dbb8 -o ios/App/App/GoogleService-Info.plist
```

Sin `google-services.json` la app compila y funciona igual, solo que sin Firebase.

Repartir el APK a probadores con **App Distribution**:

```powershell
firebase appdistribution:distribute android/app/build/outputs/apk/debug/app-debug.apk --app 1:966412459533:android:56186a7b62b02a0dca3f44 --release-notes "Versión de prueba"
```

## Limitaciones conocidas

- **Login con Google/GitHub:** oculto en la app. Google no permite su pantalla de
  login dentro de un WebView embebido (`disallowed_useragent`). En la app se
  entra con email y contraseña.
- **iOS en Windows:** el proyecto se genera, pero `cap sync ios` avisa de que no
  puede crear enlaces simbólicos (Windows sin modo desarrollador). Se resuelve
  solo al ejecutar `npm run sync:ios` en el Mac.
