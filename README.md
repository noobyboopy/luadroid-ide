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

## Структура

```
server.js          сервер Express: статика + POST /api/run
src/app.js         исходник интерфейса (CodeMirror)
public/            index.html, style.css, app.js (сборка)
bin/luau           официальный исполняемый файл движка Luau (Linux x64)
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
