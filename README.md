# LuauDroid IDE

Веб-IDE для **Python** и **Luau** (язык Roblox, движок Luau 0.751). Похожа по идее на Pydroid, но это отдельный проект со своим кодом.

## Возможности

- Редактор кода с подсветкой (CodeMirror): `.luau`, `.lua`, `.py`
- Вкладки файлов, создание и закрытие файлов
- Сохранение файлов в браузере (localStorage)
- Запуск кода: **▶ Запуск** или `Ctrl+Enter`
- Остановка выполнения: **Стоп**, лимит времени 8 секунд на сервере
- Консоль: stdout, stderr, код выхода, время выполнения
- Поле «Ввод» для `input()` в Python
- Кнопка «Примеры» добавляет три готовых файла

## Запуск

Нужны Node.js 18+ и Python 3.

```bash
npm install
npm start
```

Открыть: http://localhost:3000

Порт меняется переменной окружения `PORT`.

## Android APK

В папке `android/` лежит Android-приложение с тем же интерфейсом. Оно работает на телефоне без сервера.

- Интерфейс — WebView с `public/` (CodeMirror, вкладки, localStorage).
- Python — через Chaquopy 17.2 (Python 3.12 внутри приложения, работает в процессе).
- Luau — официальный движок 0.751, собранный под Android arm64 и запущенный как отдельный процесс (`jniLibs/arm64-v8a/libluau.so`).
- Только архитектура `arm64-v8a` (почти все современные телефоны).
- Лимит 8 секунд работает для Luau. Python выполняется без таймаута: кнопка «Стоп» для него только скрывает результат.
- Ввод (stdin) работает только для Python, как и в веб-версии.

Собрать APK:

```bash
cd android
./gradlew assembleDebug
```

Нужны JDK 17 и Android SDK с платформой 35, build-tools 35.0.0. Путь к SDK — в `android/local.properties` (`sdk.dir=...`) или в переменной `ANDROID_HOME`. Результат: `android/app/build/outputs/apk/debug/app-debug.apk`.

Исходники Luau для Android: https://github.com/luau-lang/luau/releases/tag/0.751, сборка NDK r27:

```bash
cmake -S luau-0.751 -B luau-build -G Ninja \
  -DCMAKE_TOOLCHAIN_FILE=$ANDROID_NDK/build/cmake/android.toolchain.cmake \
  -DANDROID_ABI=arm64-v8a -DANDROID_PLATFORM=android-24 \
  -DCMAKE_BUILD_TYPE=Release -DLUAU_BUILD_TESTS=OFF
cmake --build luau-build --target Luau.Repl.CLI
```

## Структура

```
server.js          сервер Express: статика + POST /api/run
src/app.js         исходник интерфейса (CodeMirror)
public/            index.html, style.css, app.js (сборка)
bin/luau           официальный исполняемый файл движка Luau (Linux x64)
android/           Android-приложение (WebView + Chaquopy + Luau для arm64)
```

Пересобрать интерфейс после правок в `src/app.js`:

```bash
npm run build
```

## Как работает запуск

Сервер пишет код во временную папку и запускает его:

- Python: `python3 -I -u main.py`
- Luau: `bin/luau main.luau`

Вывод и ошибки возвращаются в браузер. Процесс убивается через 8 секунд.

Ограничение: движок Luau из командной строки не читает stdin, поэтому поле «Ввод» работает только для Python.

## Лицензии

- Luau: MIT, https://github.com/luau-lang/luau
- CodeMirror: MIT
