using Microsoft.EntityFrameworkCore;

using FluentValidation;

using Shop.Catalog.Api.Data;
using Shop.Catalog.Api.Seed;
using Shop.Catalog.Api.Services;
using Shop.Catalog.Api.Options;

using System.ComponentModel.DataAnnotations;
using System.Security.Cryptography;
using Microsoft.IdentityModel.Tokens;
using Microsoft.AspNetCore.Authentication.JwtBearer;
using Microsoft.IdentityModel.JsonWebTokens;
using Shop.Shared.Constants;
using Microsoft.Extensions.Options;
using Microsoft.Extensions.FileProviders;
using Shop.Catalog.Api.Common;
using System.Security.Cryptography.X509Certificates;

var builder = WebApplication.CreateBuilder(args);

var connectionString = builder.Configuration.GetConnectionString("Catalog")
    ?? throw new InvalidOperationException("Connection string Catalog not found");



var jwt =
    builder.Configuration
        .GetSection(JwtValidationOptions.SectionName)
        .Get<JwtValidationOptions>()
        ?? throw new InvalidOperationException("Configuration section Jwt no found");
Validator.ValidateObject(jwt, new ValidationContext(jwt), validateAllProperties: true);

var rsa = RSA.Create();
rsa.ImportFromPem(File.ReadAllText(jwt.PublicKeyPath));
var validationKey = new RsaSecurityKey(rsa);

builder.Services.AddAuthentication(JwtBearerDefaults.AuthenticationScheme)
    .AddJwtBearer(options =>
    {
        options.MapInboundClaims = false;
        options.TokenValidationParameters = new TokenValidationParameters
        {
            ValidateIssuerSigningKey = true,
            IssuerSigningKey = validationKey,
            ValidateIssuer = true,
            ValidIssuer = jwt.Issuer,
            ValidateAudience = true,
            ValidAudience = jwt.Audience,
            ValidateLifetime = true,
            ClockSkew = TimeSpan.FromSeconds(30),
            NameClaimType = JwtRegisteredClaimNames.Sub,
            RoleClaimType = ShopClaimTypes.Role,
        };
    });
builder.Services.AddAuthorization();

builder.Services.AddOptions<ImageStorageOptions>()
    .Bind(builder.Configuration.GetSection(ImageStorageOptions.SectionName))
    .ValidateDataAnnotations()
    .ValidateOnStart();


var redisConnection = builder.Configuration.GetConnectionString("Redis")
    ?? throw new InvalidOperationException("Connection string 'Redis' not found");
builder.Services.AddStackExchangeRedisCache(options =>
{
    options.Configuration = redisConnection;
    options.InstanceName = "catalog:";
});
builder.Services.AddSingleton<ICatalogCache, CatalogCache>();

builder.Services.AddAutoMapper(
    cfg => cfg.LicenseKey = builder.Configuration["AutoMapper:LicenseKey"],
    typeof(Program));
builder.Services.AddValidatorsFromAssemblyContaining<Program>();


builder.Services.AddScoped<ICatalogReadService, CatalogReadService>();
builder.Services.AddScoped<ICategoryWriteService, CategoryWriteService>();
builder.Services.AddScoped<IProductWtiteService, ProductWriteService>();
builder.Services.AddScoped<IProductImageService, ProductImageService>();


builder.Services.AddDbContext<CatalogDbContext>(options => options.UseNpgsql(connectionString));

builder.Services.AddControllers();
builder.Services.AddOpenApi();


var app = builder.Build();
if (builder.Configuration["APPLY_MIGRATIONS"] == "1")
{
    await using var scope = app.Services.CreateAsyncScope();
    var db = scope.ServiceProvider.GetRequiredService<CatalogDbContext>();
    await db.Database.MigrateAsync();
    return;
}
await app.SeedCatalogAsync();

// Configure the HTTP request pipeline.
if (app.Environment.IsDevelopment())
{
    app.MapOpenApi();
}

var imageOptions = app.Services.GetRequiredService<IOptions<ImageStorageOptions>>().Value;
var imagesRoot = Path.GetFullPath(imageOptions.RootPath, app.Environment.ContentRootPath);
Directory.CreateDirectory(imagesRoot);

app.UseStaticFiles(new StaticFileOptions
{
    FileProvider = new PhysicalFileProvider(imagesRoot),
    RequestPath = ImagePaths.RequestPath,
    OnPrepareResponse = ctx => ctx.Context.Response.Headers.CacheControl = "public, max-age=31536000, immutable"
});

app.MapGet("/health", () => Results.Ok(new { status = "up" }));

app.UseAuthentication();
app.UseAuthorization();

app.MapControllers();

app.Run();
