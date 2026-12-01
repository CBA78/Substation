# 🕒 Журнал операций (Log)

> Хронологический журнал всех операций над базой знаний.
> Типы операций: `INIT`, `INGEST`, `UPDATE`, `LINT`, `BUILD_LESSON`, `PLAN`.
> Формат: `YYYY-MM-DD HH:MM` | `ТИП` | `объекты` | `краткий отчёт`.

---

## 2026-11-26 04:05 | INIT | `wiki/`, `raw/`, `outputs/course/` | Инициализация структуры проекта: созданы слои `raw/` (только чтение), `wiki/` (`concepts/`, `components/`, `diagnostics/`), `outputs/course/`; созданы пустые `wiki/index.md` и `wiki/log.md`. Ожидание первых материалов в `raw/`.
