using System.ComponentModel.DataAnnotations;
using System.Net;
using System.Security.Cryptography;
using Microsoft.AspNetCore.Authentication.JwtBearer;
using Microsoft.IdentityModel.Tokens;
using System.Threading.RateLimiting;


var builder = WebApplication.CreateBuilder(args);
builder.Services.AddReverseProxy().LoadFromConfig(builder.Configuration.GetSection("ReverseProxy"));

var jwt = builder.Configuration.GetRequiredSection("Jwt");

var publicKeyPath = jwt["PublicKeyPath"]
    ?? throw new InvalidOperationException("Set Jwt__PublicKeyPath before starting Gateway");

var rsa = RSA.Create();
rsa.ImportFromPem(File.ReadAllText(publicKeyPath));
var signingKey = new RsaSecurityKey(rsa);

builder.Services.AddAuthentication(JwtBearerDefaults.AuthenticationScheme)
    .AddJwtBearer(options =>
    {
        options.MapInboundClaims = false;
        options.TokenValidationParameters = new TokenValidationParameters
        {
            ValidateIssuerSigningKey = true,
            IssuerSigningKey = signingKey,
            ValidateIssuer = true,
            ValidIssuer = jwt["Issuer"],
            ValidateAudience = true,
            ValidAudience = jwt["Audience"],
            ValidateLifetime = true,
            ClockSkew = TimeSpan.FromSeconds(30),
            NameClaimType = "sub",
            RoleClaimType = "role"
        };
    });

builder.Services.AddAuthorization(options =>
{
    options.AddPolicy("member", policy => policy.RequireAuthenticatedUser());
    options.AddPolicy("admin", policy => policy.RequireRole("Admin"));
});

builder.Services.AddCors(options => options.AddPolicy("vite", policy => policy
    .WithOrigins("http://localhost:5173")
    .AllowAnyMethod()
    .AllowAnyHeader()
    .AllowCredentials()
));


builder.Services.AddRateLimiter(options =>
{
    options.RejectionStatusCode = StatusCodes.Status429TooManyRequests;

    options.AddPolicy("per-ip", context => 
        RateLimitPartition.GetFixedWindowLimiter(
            context.Connection.RemoteIpAddress?.ToString() ?? "unknow", 
            _ => new FixedWindowRateLimiterOptions
            {
                PermitLimit = 60,
                Window = TimeSpan.FromMinutes(1),
                QueueLimit = 0,
                AutoReplenishment = true
            }));
});

builder.Services.AddRequestTimeouts();

builder.Services.AddHttpClient("health", client =>
{
    client.Timeout = TimeSpan.FromSeconds(2);
});

var app = builder.Build();

app.MapGet("/health", GetHealthAsync);


app.UseRouting();
app.UseCors();
app.UseRateLimiter();
app.UseRequestTimeouts();
app.UseAuthentication();
app.UseAuthorization();

app.MapReverseProxy();

app.Run();
static async Task<IResult> GetHealthAsync(IHttpClientFactory factory, IConfiguration config, CancellationToken ct)
{
    using var client = factory.CreateClient("health");
    bool identityUp = await IsServiceUpAsync(client, config, "identity", ct);
    bool catalogUp = await IsServiceUpAsync(client, config, "catalog", ct);

    int statusCode = 503;
    if(identityUp && catalogUp)
    {
        statusCode = 200;
    }
    return Results.Json(
        new {identity = identityUp, catalog = catalogUp}, 
        statusCode: statusCode
    );
}

static async Task<bool> IsServiceUpAsync(HttpClient client, IConfiguration config, string serviceName, CancellationToken ct)
{
    var address = config[$"ReverseProxy:Clusters:{serviceName}:Destinations:{serviceName}-api:Address"];
    
    if(!Uri.TryCreate(address, UriKind.Absolute, out var baseUri))
    {
        return false;
    }

    try
    {
        using var response = await client.GetAsync(new Uri(baseUri, "health"), ct);
        return response.IsSuccessStatusCode;
    }
    catch(HttpRequestException)
    {
        return false;
    }
    catch(OperationCanceledException) when (!ct.IsCancellationRequested)
    {
        return false;
    }
}
