# Trust Way

Внутренние приложения для учёта сделок и поиска товаров.

| Каталог | Назначение |
|---|---|
| `apps/frontend` | Next.js и React. Вход, управление сотрудниками, «Учёт» и «Поиск товара». |
| `apps/backend` | NestJS с Express. REST API, сессии, проверка ролей и транзакции PostgreSQL. |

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

## PostgreSQL в Dokploy

Создайте и запустите сервис PostgreSQL в Dokploy. В разделе **General → Internal Credentials** скопируйте **Internal Connection URL** в переменную `DATABASE_URL` окружения бэкенда. Внутренний адрес доступен бэкенду в той же сети Dokploy. Запуском PostgreSQL и резервными копиями можно управлять в Dokploy. [Подключение к БД](https://docs.dokploy.com/docs/core/databases/connection) · [Резервные копии](https://docs.dokploy.com/docs/core/databases/backups)

Если в прежней PostgreSQL уже есть рабочие данные, перенесите их в базу Dokploy до переключения `DATABASE_URL`. Сделайте дамп старой базы, восстановите его в новой и затем примените миграции.

## Запуск приложения

Нужны Node.js 24 и npm. Для локального запуска скопируйте `.env.example` в `.env` и задайте в `DATABASE_URL` адрес базы Dokploy, доступный с вашей машины. Задайте `SESSION_SECRET` и `OWNER_SETUP_TOKEN` независимо друг от друга. Для каждого значения можно использовать `openssl rand -hex 32`.

```bash
npm ci
npm run build
npm run migrate
```

Если есть база предыдущей локальной версии, выполните `npm run import:sqlite`. Скрипт читает `.trust-way/trust-way.sqlite3` и добавляет отсутствующие записи и вложения в PostgreSQL. Источник остаётся доступен для проверки. Записи из Claude требуют отдельного экспорта.

Запустите API командой `npm run start:api`. Во втором терминале запустите `npm run start:web`.

- [Учёт](http://127.0.0.1:8765/uchet.html)
- [Поиск товара](http://127.0.0.1:8765/poisk.html)
- [Сотрудники](http://127.0.0.1:8765/team)
- [Накладная](http://127.0.0.1:8765/nakladnaya.html)
- [Описание REST API](http://127.0.0.1:8765/api/v1/openapi.json)

При первом открытии создайте профиль владельца. Форма попросит код `OWNER_SETUP_TOKEN` из `.env`. Через «Сотрудники» владелец создаёт аккаунты менеджеров и управляет их доступом. Менеджер в России видит свои сделки и заявки. Менеджер в Китае работает с очередью поиска и добавляет варианты к взятым им заявкам.

PostgreSQL хранит записи и сессии. При локальном запуске API слушает порт `8768` на `127.0.0.1`, а Next.js направляет запросы `/api/v1` на него с того же адреса, по которому открыт интерфейс.

Автоматический перевод в «Поиске товара» использует языковые модели совместимого браузера. «Накладная» открывается по прежней ссылке. Для её кнопок скачивания по-прежнему требуется среда Claude.

## Вложения в S3

Задайте `S3_BUCKET` и `AWS_REGION` в окружении бэкенда. Для S3-совместимого сервиса укажите `S3_ENDPOINT` и включите `S3_FORCE_PATH_STYLE`, если этого требует провайдер. Бэкенд использует стандартные источники учётных данных AWS SDK, в том числе IAM-роль или переменные `AWS_ACCESS_KEY_ID` и `AWS_SECRET_ACCESS_KEY`. Для временных ключей также задайте `AWS_SESSION_TOKEN`.

Используйте приватный бакет и дайте бэкенду права `s3:PutObject`, `s3:GetObject` и `s3:DeleteObject` на объекты под `attachments/`. Примените `npm run migrate` и перезапустите API. Тела новых вложений будут записываться в бакет, а метаданные останутся в PostgreSQL. Приложение выдаёт файлы через API после проверки доступа. Существующие вложения и файлы из импорта SQLite читаются из PostgreSQL. При пустом `S3_BUCKET` новые файлы тоже записываются в PostgreSQL.
