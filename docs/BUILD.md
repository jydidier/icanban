# Building

Run `npm install` once at the root. Node.js 24 or later is required.

## Thunderbird

`npm run build:thunderbird` produces `dist/thunderbird` and
`dist/icanban-thunderbird-<version>.xpi`; the version is the one of
`apps/thunderbird/manifest.json`.

To try the working copy:

1. Build it, then open `about:debugging` in Thunderbird.
2. Select **This Thunderbird**.
3. Click **Load Temporary Add-on...** and select `dist/thunderbird/manifest.json`.
4. Open the Kanban board from the toolbar button or the **Tools** menu.

The temporary add-on is unloaded when Thunderbird closes. Check **Tools >
Developer Tools > Error Console** if it fails to load.

The sources of `packages/core` and `apps/thunderbird` cannot be loaded directly:
they have to be assembled first.

## Android

Requirements: JDK 21 or later and the Android SDK. The first build downloads the
missing SDK components and the Node.js runtime.

```
export JAVA_HOME=~/android-studio/jbr   # the JDK of Android Studio will do
export ANDROID_HOME=~/Android/Sdk
npm run build:android
```

There is one APK per processor architecture in
`apps/android/android/app/build/outputs/apk/debug/`, about 130 MB each because
of the embedded Node.js. Recent phones need `arm64-v8a`:

```
adb install apps/android/android/app/build/outputs/apk/debug/app-arm64-v8a-debug.apk
```

`npm run open -w icanban-android` opens the project in Android Studio. After a
change of the pages, `npm run build:android:web && npm run sync -w icanban-android`
is enough.

Only certificates known to Node.js are accepted: a server with a self-signed
certificate cannot be used over `https`.

## Tests

`npm test` runs the unit tests. The CalDAV tests need a server with at least two
empty task calendars, for instance [Radicale](https://radicale.org):

```
CALDAV_URL=http://localhost:5232/ CALDAV_USER=test CALDAV_PASSWORD=test npm test
```
