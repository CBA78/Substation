# Модели распознавания речи (Vosk, офлайн)

Джарвис распознаёт русскую речь **локально** — через `vosk-browser` (Kaldi → WASM).
Для работы нужен один файл модели в формате `.tar.gz`. Положите его в эту папку
(`public/models/`) — в сборке Electron он попадёт в `resources/assets/models/`.

| Модель | Размер | Скачать |
|---|---|---|
| `vosk-model-small-ru-0.22.tar.gz` (рекомендуется) | ≈ 45 МБ | https://alphacephei.com/vosk/models/vosk-model-small-ru-0.22.zip → распаковать и упаковать в `.tar.gz`, либо взять готовый архив из релиза Vosk |
| `vosk-model-ru-0.22.tar.gz` (точнее, тяжёлее) | ≈ 1.8 ГБ | https://alphacephei.com/vosk/models/vosk-model-ru-0.22.zip |

> Vosk раздаёт модели в `.zip`. Нужен `.tar.gz` (так требует vosk-browser):
> ```bash
> unzip vosk-model-small-ru-0.22.zip && tar -czf vosk-model-small-ru-0.22.tar.gz vosk-model-small-ru-0.22
> mv vosk-model-small-ru-0.22.tar.gz public/models/
> ```
> Внутри архива должна быть папка модели верхнего уровня (`vosk-model-small-ru-0.22/amfonnet`, `conf`, …).

Имя файла (или полный URL) можно переопределить в панели Джарвиса: поле «Модель Vosk».
При первой загрузке модель распаковывается в IndexedDB (IDBFS) — повторные запуски быстрее.

Если модель не найдена, Джарвис попытается использовать Web Speech API браузера
(в обычном Chrome он обращается к серверам Google — это **не** офлайн), а в Electron
голосовой ввод будет недоступен до появления модели. Текстовый ввод работает всегда.
