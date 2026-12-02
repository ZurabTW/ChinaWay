# Trust Way

Внутренние программы Trust Way (Шэньчжэнь): выкуп и доставка товаров из Китая в Россию.

| Файл | Что это |
|---|---|
| `apps/uchet.html` | «Trust Way · Учёт» — сделки, оплаты клиентов, расходы, кошельки (Россия / Китай), касса менеджеров, процент менеджеров |
| `apps/poisk.html` | «Поиск товара» — заявки на поиск от менеджеров в России к менеджеру в Китае, найденные варианты, отчёт по времени работы (RU / 中文) |
| `apps/nakladnaya.html` | «Накладная Trust Way» — накладная клиенту на доставку с процентом сверх ставки перевозчика, выгрузка в PNG / PDF / Excel |

## Важно

`uchet.html` и `poisk.html` написаны как страницы Claude (artifacts): база данных, пользователи, фото и перевод
берутся из среды Claude через `window.claude.use("db" | "user" | "assets" | "sample")`.
Если открыть файл просто в браузере, страница покажет «Откройте страницу в Claude».
Чтобы программы работали отдельно от Claude, нужно заменить эти вызовы на свой сервер и базу данных.

`nakladnaya.html` работает и сама по себе в браузере, кроме кнопок скачивания (они используют `downloads` из Claude).

## Продакшен

| Компонент | Где находится |
|---|---|
| Сайт CRM | [https://exportway.ru/](https://exportway.ru/). Состояние API и PostgreSQL проверяет [эндпоинт `/api/v1/health`](https://exportway.ru/api/v1/health). |
| Панель управления | [Dokploy](http://exportway.ru:3000/). Через панель управляются развёртыванием и PostgreSQL. |
| Сервер | [HOSTKEY](https://hostkey.ru/), публичный IPv4 `141.105.71.236`. |
| Домен и DNS | `exportway.ru` зарегистрирован через REG.RU. Авторитетные DNS-серверы — `ns1.hostkey.ru` и `ns2.hostkey.ru`. |
| Файлы | Backend настроен записывать новые вложения в Timeweb Cloud S3 под `attachments/`. Ранее сохранённые в PostgreSQL вложения читаются оттуда же. На 2 декабря 2026 года в S3 по префиксу `attachments/` объектов не было. Настройки бакета и доступа находятся в окружении `TrustWay → production → Backend` в Dokploy. |
| База данных | Рабочий Backend использует базу `trust_way` в отдельном сервисе `TrustWay PostgreSQL` (PostgreSQL 17). Внутреннее подключение настраивается через `TRUSTWAY_DATABASE_URL` в окружении Backend в Dokploy. Перенос из прежнего Compose-сервиса `db` завершён 2 декабря 2026 года. |
| Резервные копии | Отдельный PostgreSQL копируется ежедневно в 03:00 МСК в Timeweb Cloud S3, регион `ru-1`. Первый бэкап новой базы завершился **2 декабря 2026 года в 07:37:15 МСК**. Файл `2026-12-02T04-37-14-330Z.sql.gz` (163 659 байт) найден в бакете. Прежняя база и её расписание резервного копирования сохранены. |
| Telegram Mini App | [@exportway_bot](https://t.me/exportway_bot). |
| Исходный код и деплой | Публичный репозиторий этой рабочей копии — [ZurabTW/Trust-Way-](https://github.com/ZurabTW/Trust-Way-). Продакшен развёрнут двумя Compose-стеками Dokploy из отдельных приватных репозиториев [Trust-Way/trustway-website](https://github.com/Trust-Way/trustway-website) и [Trust-Way/trustway-backend](https://github.com/Trust-Way/trustway-backend). В обоих репозиториях активны вебхуки GitHub на push. Автодеплой из `main` ранее проверен на обоих стеках. |
