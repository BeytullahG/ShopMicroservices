# Этап 3 · От Docker до первого refresh через Gateway

Начни с **3.5.1**. В [общем роадмапе](Roadmap%20ShopMCR.html) у этапа осталось два пункта: «Всё в докере» и «Health и Swagger». Здесь один рабочий вариант для текущих Identity и Catalog. Cart, Orders и Notifications пока не участвуют. В каждом пункте сначала попробуй решить задачу по подсказке, затем сверься с фрагментом.

## 3.5.1 · Собери три образа от корня решения

**Подсказка.** Dockerfile уже есть у всех трёх приложений. Найди, откуда сборка берёт версию .NET и версии NuGet-пакетов. В каждом Dockerfile сейчас строка с двумя файлами и двумя обозначениями текущего каталога. Замени её одной инструкцией ниже. Контекстом сборки в Compose будет корень решения, чтобы Identity и Catalog также видели Shop.Shared.

[gateway/Dockerfile](gateway/Dockerfile) · [services/Identity/Dockerfile](services/Identity/Dockerfile) · [services/Catalog/Dockerfile](services/Catalog/Dockerfile)

```dockerfile
COPY Directory.Build.props Directory.Packages.props ./
```

**Проверь YARP до сборки.** У двух PathRemovePrefix пропущен начальный слеш. В catalog-write поставь `/api/catalog`, в Identity-admin-ping — `/api/identity`. У последнего укажи ClusterId в том же написании, что у кластера. Ниже фрагмент именно для Identity-admin-ping, остальные его поля сохрани.

[gateway/Shop.Gateway/appsettings.json](gateway/Shop.Gateway/appsettings.json)

```json
"ClusterId": "identity",
"Transforms": [{ "PathRemovePrefix": "/api/identity" }]
```

## 3.5.2 · Подготовь конфигурацию

**Подсказка.** Identity читает сам PEM из Jwt:PrivateKey. Gateway и Catalog читают файл по Jwt:PublicKeyPath. Используй одну пару ключей. Публичный PEM положи рядом с Compose под именем public.pem. Приватный PEM передай только в Identity. Для новой локальной базы скопируй шаблон в .env и заполни значения. Для существующего тома PostgreSQL сохрани его текущие учётные данные. Значение POSTGRES_DB для нового тома — postgres: init-скрипт сам создаёт identity_db и catalog_db.

[.env.example](.env.example) → локальный файл `.env` рядом с шаблоном

```dotenv
POSTGRES_USER=shop
POSTGRES_DB=postgres
POSTGRES_PASSWORD=<локальный пароль БД>
RABBITMQ_USER=shop
RABBITMQ_PASSWORD=<локальный пароль RabbitMQ>
ADMIN_EMAIL=admin@shop.local
ADMIN_PASSWORD=<пароль администратора с буквами и цифрами>
JWT_PRIVATE_KEY='-----BEGIN PRIVATE KEY-----
<сюда вставь полный PEM со своими переносами строк>
-----END PRIVATE KEY-----'
```

Если пара уже настроена через user-secrets, перенеси существующие значения. Для новой локальной установки можно создать пару следующими командами в корне. Выбери свободные имена файлов, чтобы сохранить существующие ключи. Для нового пароля БД подойдёт случайная строка из букв и цифр.

[Конфигурация Identity, для которой создаётся ключ](services/Identity/Shop.Identity.Api/Program.cs) · команды терминала

```sh
(umask 077 && openssl genpkey -algorithm RSA -pkeyopt rsa_keygen_bits:3072 -out private.pem)
openssl pkey -in private.pem -pubout -out public.pem
```

## 3.5.3 · Свяжи приложения в Compose

**Подсказка.** Запрос с ноутбука приходит на localhost:5239. В контейнере Gateway адрес localhost указывает на сам Gateway. Какие адреса нужны в двух Destinations? Возьми имена из services и внутренний порт 8080. Двойное подчёркивание в переменной окружения задаёт следующий уровень вложенности настройки ASP.NET Core.

Добавь три записи **в существующую секцию services** на уровне redis. У postgres, redis, rabbitmq и mailpit убери их блоки ports, чтобы единственным опубликованным портом проекта остался Gateway. Сохрани их сети, тома и healthcheck. В нижнюю секцию volumes добавь запись `catalog-images:`, чтобы переживали пересоздание контейнера и загруженные изображения.

[docker-compose.yml](docker-compose.yml)

```yaml
  identity:
    build:
      context: .
      dockerfile: services/Identity/Dockerfile
    environment:
      ASPNETCORE_ENVIRONMENT: Development
      ASPNETCORE_HTTP_PORTS: "8080"
      ConnectionStrings__Identity: "Host=postgres;Database=identity_db;Username=${POSTGRES_USER};Password=${POSTGRES_PASSWORD}"
      Jwt__PrivateKey: "${JWT_PRIVATE_KEY:?set JWT_PRIVATE_KEY}"
      Seed__AdminEmail: "${ADMIN_EMAIL:?set ADMIN_EMAIL}"
      Seed__AdminPassword: "${ADMIN_PASSWORD:?set ADMIN_PASSWORD}"
    depends_on:
      postgres: { condition: service_healthy }
    networks: [shop-net]

  catalog:
    build:
      context: .
      dockerfile: services/Catalog/Dockerfile
    environment:
      ASPNETCORE_ENVIRONMENT: Development
      ASPNETCORE_HTTP_PORTS: "8080"
      ConnectionStrings__Catalog: "Host=postgres;Database=catalog_db;Username=${POSTGRES_USER};Password=${POSTGRES_PASSWORD}"
      ConnectionStrings__Redis: redis:6379
      Jwt__PublicKeyPath: /keys/public.pem
    volumes:
      - ./public.pem:/keys/public.pem:ro
      - catalog-images:/app/storage/images
    depends_on:
      postgres: { condition: service_healthy }
      redis: { condition: service_healthy }
    networks: [shop-net]

  gateway:
    build:
      context: .
      dockerfile: gateway/Dockerfile
    environment:
      ASPNETCORE_ENVIRONMENT: Development
      ASPNETCORE_HTTP_PORTS: "8080"
      Jwt__PublicKeyPath: /keys/public.pem
      ReverseProxy__Clusters__identity__Destinations__identity-api__Address: http://identity:8080/
      ReverseProxy__Clusters__catalog__Destinations__catalog-api__Address: http://catalog:8080/
    volumes:
      - ./public.pem:/keys/public.pem:ro
    ports:
      - "127.0.0.1:5239:8080"
    depends_on: [identity, catalog]
    networks: [shop-net]
```

## 3.5.4 · Примени миграции до запуска API

**Подсказка.** Оба Program.cs вызывают seeder сразу после Build(). На пустой базе таблиц ещё нет. Добавь отдельный режим запуска того же образа: при переменной APPLY_MIGRATIONS=1 приложение применяет EF-миграции и завершает процесс до seed. Обычный запуск затем создаст роли и начальные категории. Вставь каждый блок сразу после `var app = builder.Build();`.

[services/Identity/Shop.Identity.Api/Program.cs](services/Identity/Shop.Identity.Api/Program.cs)

```csharp
if (builder.Configuration["APPLY_MIGRATIONS"] == "1")
{
    await using var scope = app.Services.CreateAsyncScope();
    var db = scope.ServiceProvider.GetRequiredService<AppDbContext>();
    await db.Database.MigrateAsync();
    return;
}
```

[services/Catalog/Shop.Catalog.Api/Program.cs](services/Catalog/Shop.Catalog.Api/Program.cs)

```csharp
if (builder.Configuration["APPLY_MIGRATIONS"] == "1")
{
    await using var scope = app.Services.CreateAsyncScope();
    var db = scope.ServiceProvider.GetRequiredService<CatalogDbContext>();
    await db.Database.MigrateAsync();
    return;
}
```

**Проверка.** Выполняй команды из корня по очереди. После каждой миграции ожидай код выхода 0. Повторный запуск применит только новые миграции. Конфигурацию проверяй с флагом -q, чтобы значения секретов остались вне вывода.

[docker-compose.yml](docker-compose.yml) · команды терминала

```sh
docker compose config -q
docker compose build identity catalog gateway
docker compose up -d --wait postgres redis
docker compose run --rm -e APPLY_MIGRATIONS=1 identity
docker compose run --rm -e APPLY_MIGRATIONS=1 catalog
docker compose up -d gateway
docker compose ps
curl -i http://localhost:5239/api/catalog/categories
```

Ожидай 200 и JSON категорий. При 502 проверь `docker compose logs gateway identity catalog`. Ошибка «database does not exist» на старом томе означает, что стоит проверить список баз: [init-databases.sql](docker/postgres/init-databases.sql) выполняется при первом создании хранилища PostgreSQL.

## 3.6.1 · Сделай /health полезным через одну точку входа

**Подсказка.** Сначала научи каждый API отвечать за себя. Потом заставь Gateway сделать два коротких параллельных запроса. Для этой проверки доступности достаточно ответа HTTP от процесса. Если один API остановлен, клиент должен увидеть 503 и имя недоступного сервиса.

Добавь строку в оба приложения перед app.Run().

[Identity/Program.cs](services/Identity/Shop.Identity.Api/Program.cs) · [Catalog/Program.cs](services/Catalog/Shop.Catalog.Api/Program.cs)

```csharp
app.MapGet("/health", () => Results.Ok(new { status = "up" }));
```

На Gateway до Build() зарегистрируй клиент. Адреса для проверок возьми из тех же Destinations, что и у прокси: это сохранит работу локальных профилей и Compose.

[gateway/Shop.Gateway/Program.cs](gateway/Shop.Gateway/Program.cs)

```csharp
builder.Services.AddHttpClient("health", client =>
    client.Timeout = TimeSpan.FromSeconds(2));
```

В том же файле перед app.Run() добавь обработчик.

[gateway/Shop.Gateway/Program.cs](gateway/Shop.Gateway/Program.cs)

```csharp
app.MapGet("/health", async (IHttpClientFactory factory, IConfiguration config,
    CancellationToken ct) =>
{
    using var client = factory.CreateClient("health");
    var checks = new[] { "identity", "catalog" }.Select(async name =>
    {
        var address = config[$"ReverseProxy:Clusters:{name}:Destinations:{name}-api:Address"];
        try
        {
            using var response = await client.GetAsync(new Uri(new Uri(address!), "health"), ct);
            return (name, up: response.IsSuccessStatusCode);
        }
        catch (HttpRequestException) { return (name, up: false); }
        catch (OperationCanceledException) when (!ct.IsCancellationRequested)
        { return (name, up: false); }
    });
    var services = (await Task.WhenAll(checks)).ToDictionary(x => x.name, x => x.up);
    return Results.Json(services, statusCode: services.Values.All(up => up) ? 200 : 503);
});
```

## 3.6.2 · Открой документацию обоих API в одном Swagger UI

**Подсказка.** Identity и Catalog уже вызывают AddOpenApi() и MapOpenApi() в Development. Через имеющиеся маршруты YARP документы доступны по адресам /api/identity/openapi/v1.json и /api/catalog/openapi/v1.json. Для кнопки Try it out каждому документу нужен свой внешний базовый путь. Замени существующий вызов AddOpenApi() в каждом API таким фрагментом. В Catalog укажи /api/catalog вместо /api/identity.

[Identity/Program.cs](services/Identity/Shop.Identity.Api/Program.cs) · [Catalog/Program.cs](services/Catalog/Shop.Catalog.Api/Program.cs)

```csharp
builder.Services.AddOpenApi(options =>
    options.AddDocumentTransformer((document, context, ct) =>
    {
        document.Servers = [new Microsoft.OpenApi.OpenApiServer { Url = "/api/identity" }];
        return Task.CompletedTask;
    }));
```

**Страница Gateway.** Для учебного запуска можно загрузить Swagger UI из CDN (браузеру понадобится интернет). Добавь маршрут перед app.Run(). В списке справа появятся оба документа.

[gateway/Shop.Gateway/Program.cs](gateway/Shop.Gateway/Program.cs)

```csharp
if (app.Environment.IsDevelopment())
{
    app.MapGet("/swagger", () => Results.Content("""
        <!doctype html>
        <html lang="ru"><meta charset="utf-8"><title>Shop API</title>
        <link rel="stylesheet" href="https://cdn.jsdelivr.net/npm/swagger-ui-dist@5/swagger-ui.css">
        <div id="swagger-ui"></div>
        <script src="https://cdn.jsdelivr.net/npm/swagger-ui-dist@5/swagger-ui-bundle.js"></script>
        <script src="https://cdn.jsdelivr.net/npm/swagger-ui-dist@5/swagger-ui-standalone-preset.js"></script>
        <script>
        SwaggerUIBundle({
          dom_id: '#swagger-ui',
          urls: [
            {name: 'Identity', url: '/api/identity/openapi/v1.json'},
            {name: 'Catalog', url: '/api/catalog/openapi/v1.json'}
          ],
          presets: [SwaggerUIBundle.presets.apis, SwaggerUIStandalonePreset],
          layout: 'StandaloneLayout'
        });
        </script></html>
        """, "text/html"));
}
```

**Проверка.** Пересобери изменённые приложения. Открой http://localhost:5239/swagger, переключись с Identity на Catalog и выполни GET /categories. В Request URL должен быть путь /api/catalog/categories. Затем проверь ошибку health и восстановление.

[docker-compose.yml](docker-compose.yml) · команды терминала

```sh
docker compose up -d --build gateway
curl -i http://localhost:5239/health
docker compose stop catalog
curl -i http://localhost:5239/health
docker compose start catalog
curl -i http://localhost:5239/health
```

После старта дождись готовности процесса и повтори запрос. Последовательность ожидаемых статусов — 200, 503 с catalog=false, затем 200.

## 3.6.3 · Пройди путь покупателя через Gateway

**Подсказка.** Сгенерируй новый email, зарегистрируй пользователя и войди с теми же данными. Для refresh нужен cookie jar: Identity выставляет HttpOnly-куку shop_refresh с путём /api/identity/auth. В существующем .http есть сохранённые JWT; для этого прогона используй токены из текущего ответа. Ниже терминальный эквивалент запросов для macOS с curl и jq. Используй именно localhost: curl обрабатывает его как доверенный хост для Secure-cookie.

[Запросы Gateway · Shop.Gateway.http](gateway/Shop.Gateway/Shop.Gateway.http) · команды терминала

```sh
base=http://localhost:5239
email="stage3-$(date +%s)@example.org"
body=$(jq -nc --arg email "$email" '{email:$email,password:"ShopStage3abc9"}')
jar=$(mktemp)
curl -i --json "$body" "$base/api/identity/auth/register"
login=$(curl -fsS -c "$jar" --json "$body" "$base/api/identity/auth/login")
token=$(jq -er '.accessToken' <<< "$login")
curl -i -H "Authorization: Bearer $token" "$base/api/identity/auth/me"
curl -i "$base/api/catalog/categories"
curl -i -b "$jar" -c "$jar" -X POST "$base/api/identity/auth/refresh"
curl -i -X POST "$base/api/identity/auth/refresh"
rm -f "$jar"
```

| Контрольная точка | Ожидаемый результат |
|---|---|
| Регистрация | 201, ответ содержит email нового покупателя |
| Вход и /auth/me | Вход выдаёт accessToken и куку. С полученным JWT запрос /me возвращает 200 |
| Каталог | 200 и категории через тот же базовый URL |
| Refresh с кукой | 200, новый accessToken и заголовок Set-Cookie с обновлённой кукой |
| Refresh без куки | 401 |

**Перед отметкой всего этапа.** В локальной версии Gateway уже есть JWT и политики, но в Program.cs пока отсутствуют CORS, rate limiting и настройка таймаутов из шагов 3.3–3.4. В Identity также проверь обработку forwarded headers от доверенного прокси. Если эти изменения лежат в другой версии ветки, объедини их до финального прогона. Для закрытия этапа дополнительно проверь preflight от http://localhost:5173 с credentials, ответ 429 при превышении выбранного лимита, IP клиента в Identity и завершение медленного запроса по заданному таймауту. Эти проверки независимы от успешного curl-запроса к каталогу.
