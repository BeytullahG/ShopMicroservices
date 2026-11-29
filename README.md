# ShopMicroservices

Учебный интернет-магазин на ASP.NET Core и .NET 10. **Identity** отвечает за учётные записи и выдаёт токены. **Catalog** хранит товары и категории, а для административных операций проверяет токены Identity. Сейчас клиент обращается к этим API напрямую. Следующий этап по плану — единая точка входа через YARP.

| Компонент | Состояние в `main` | Данные |
|---|---|---|
| [Identity](services/Identity/Shop.Identity.Api) | Регистрация, вход, обновление токенов, выход и проверка ролей | PostgreSQL · `identity_db` |
| [Catalog](services/Catalog/Shop.Catalog.Api) | Есть контроллеры, логика чтения и записи, обработка изображений. Для вызова API требуется завершить регистрацию зависимостей | PostgreSQL · `catalog_db`, кэш Redis, файлы изображений |
| [Gateway](gateway/Shop.Gateway) | Заготовка с ответом на `GET /`. Маршрутизация через YARP запланирована | — |
| [Cart](services/Cart), [Orders](services/Orders), [Notifications](services/Notifications) | Заготовки проектов. Корзина, оформление заказа и отправка писем запланированы | По плану — Redis для корзины, PostgreSQL для заказов и истории уведомлений |

## Identity

Новый пользователь получает роль `Customer`. При запуске сервис создаёт недостающие роли и учётную запись администратора из настроек `Seed`. Регистрация пользователя и назначение роли выполняются в одной транзакции.

| Запрос | Что делает |
|---|---|
| `POST /auth/register` | Принимает `email` и `password`. Возвращает `201`, идентификатор и email пользователя |
| `POST /auth/login` | Принимает те же поля. Возвращает access-токен и срок действия в JSON, устанавливает refresh-cookie |
| `POST /auth/refresh` | По refresh-cookie выдаёт новый access-токен и заменяет cookie |
| `POST /auth/logout` | Отзывает текущий refresh-токен и удаляет cookie |
| `POST /auth/logout-all` | По Bearer-токену отзывает все активные refresh-токены пользователя |
| `GET /auth/me` | Возвращает claims из Bearer-токена, в том числе идентификатор пользователя и роли |
| `GET /auth/admin-ping` | Для роли `Admin` возвращает `{"message":"pong"}` |

Identity подписывает JWT закрытым RSA-ключом (RS256). По умолчанию access-токен действует 15 минут, refresh-токен — 7 дней. Клиент отправляет JWT в заголовке `Authorization: Bearer <token>`. Для обновления сессии используется cookie `shop_refresh` с атрибутами `HttpOnly`, `Secure`, `SameSite=Strict` и путём `/auth`. В PostgreSQL хранится SHA-256-хеш refresh-токена. Повторная попытка обновить сессию уже заменённым токеном отзывает остальные активные refresh-токены пользователя. Выданный JWT действует до истечения своего срока.

## Catalog

Публичная витрина показывает активные товары. Карточка открывается по `slug` — читаемому идентификатору в URL. Фильтр по категории включает её подкатегории. PostgreSQL хранит данные каталога, Redis кэширует категории на час, карточку товара на 10 минут, страницу списка на 5 минут. При ошибке чтения из Redis сервис запрашивает данные из PostgreSQL.

| Доступ | Маршруты контроллеров | Назначение |
|---|---|---|
| Публичный | `GET /categories` | Дерево категорий с дочерними узлами |
| Публичный | `GET /products`, `GET /products/{slug}` | Постраничный список и карточка товара |
| `Admin` | `POST /products`, `PUT /products/{id}`, `DELETE /products/{id}` | Создание, изменение и деактивация товара. Деактивированный товар исчезает с витрины |
| `Admin` | `POST /categories`, `PUT /categories/{id}`, `DELETE /categories/{id}` | Управление категориями и их положением в дереве |
| `Admin` | `POST /products/{productId}/images`, `DELETE /products/{productId}/images/{imageId}` | Загрузка JPEG/PNG в поле `file` формы и удаление изображения. Обработчик готовит WebP-варианты с максимальной стороной 300, 800 и 1600 пикселей |

Пример запроса списка — `GET /products?minPrice=1000&maxPrice=5000&inStock=true&sort=PriceAsc&page=1&pageSize=20`. Чтобы выбрать ветку каталога, добавь `category=<slug>`. Доступны сортировки `Newest` (по умолчанию), `PriceAsc`, `PriceDesc` и `NameAsc`.

**Ограничение текущей версии.** Контроллеры товаров и категорий получают сервисы записи через конструкторы, включая обработку публичных GET-запросов. В [Program.cs каталога](services/Catalog/Shop.Catalog.Api/Program.cs) отсутствуют регистрации `IProductWtiteService` и `ICategoryWriteService`, поэтому ASP.NET Core не может создать эти контроллеры при запросе. Для маршрутов изображений также требуется связать `ProductImageService` с интерфейсом `IProductImageService` и зарегистрировать его.

## Локальный запуск

Понадобятся Docker Compose, .NET SDK 10 и инструмент `dotnet-ef` версии 10.x для миграций. Выполняй команды из корня репозитория.

### 1. Поднять инфраструктуру

Скопируй `.env.example` в `.env`. Заполни `POSTGRES_USER`, `POSTGRES_PASSWORD`, `RABBITMQ_USER` и `RABBITMQ_PASSWORD`. Для `POSTGRES_DB` укажи `postgres`. При первом запуске с пустым томом [SQL-скрипт](docker/postgres/init-databases.sql) создаст четыре базы сервисов.

```bash
docker compose up -d
docker compose ps
```

| Компонент | Адрес на машине разработчика |
|---|---|
| PostgreSQL | `localhost:5433` |
| Redis | `localhost:6379` |
| RabbitMQ | AMQP на `localhost:5672`, [панель управления](http://localhost:15672) |
| Mailpit | SMTP на `localhost:1025`, [просмотр писем](http://localhost:8025) |

### 2. Настроить API

Compose запускает инфраструктуру. Для самих API задай настройки через .NET User Secrets соответствующего проекта или переменные окружения. При использовании переменных окружения замени `:` в именах ключей на `__`.

| Проект | Настройки разработки |
|---|---|
| Identity | `ConnectionStrings:Identity` — подключение к `identity_db` на порту 5433 с реквизитами PostgreSQL из `.env`. `Jwt:PrivateKey` — содержимое закрытого RSA-ключа в PEM. `Seed:AdminEmail` и `Seed:AdminPassword` — данные начального администратора |
| Catalog | `ConnectionStrings:Catalog` — подключение к `catalog_db`. `ConnectionStrings:Redis` в Development уже указывает на `localhost:6379`. `Jwt:PublicKeyPath` — путь к PEM-файлу открытого ключа из той же пары. Задай `Jwt:Issuer=shop-Identity` и `Jwt:Audience=shop` в **корневой секции Jwt** — именно её читает Catalog |

### 3. Применить миграции и запустить API

```bash
export ASPNETCORE_ENVIRONMENT=Development
dotnet ef database update --project services/Identity/Shop.Identity.Api
dotnet ef database update --project services/Catalog/Shop.Catalog.Api
```

Запусти каждый процесс в отдельном терминале. Для профиля HTTPS нужен локальный сертификат разработки ASP.NET Core.

```bash
dotnet run --project services/Identity/Shop.Identity.Api --launch-profile https
```

```bash
dotnet run --project services/Catalog/Shop.Catalog.Api --launch-profile http
```

В Development описание API доступно в формате OpenAPI. [Identity](https://localhost:7262/openapi/v1.json) · [Catalog](http://localhost:5086/openapi/v1.json).

## Дальнейшая архитектура

По плану React-клиент будет обращаться к Gateway, а Cart — получать цены из Catalog по HTTP. Для обмена между Orders, Catalog и Notifications предусмотрены RabbitMQ и MassTransit. В [Shop.Shared](shared/Shop.Shared) уже описаны контракты `OrderPlaced`, `StockReserved`, `OrderPaid` и `OrderCancelled`. Публикация и обработка событий относятся к следующим этапам.

[Решение .NET](Shop.slnx) · [План разработки по этапам](Roadmap%20ShopMCR.html) · [Конфигурация Docker Compose](docker-compose.yml)
