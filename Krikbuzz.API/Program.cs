
using System.Text;
using Krikbuzz.API.Data;
using Krikbuzz.API.Services;
using Krikbuzz.API.WebSockets;
using Microsoft.AspNetCore.Authentication.JwtBearer;
using Microsoft.EntityFrameworkCore;
using Microsoft.IdentityModel.Tokens;
using Microsoft.OpenApi.Models;

var builder = WebApplication.CreateBuilder(args);

// 1. Controllers
builder.Services.AddControllers();

// 2. WebSocket handler
builder.Services.AddSingleton<MatchWebSocketHandler>();

// 3. Gemini AI service and match simulator
builder.Services.AddHttpClient<GeminiService>();
builder.Services.AddHostedService<MatchSimulationService>();

// 4. JWT configuration
var jwtKey = builder.Configuration["Jwt:Key"]
    ?? throw new InvalidOperationException("JWT Key is missing.");

builder.Services.AddAuthentication(options =>
{
    options.DefaultAuthenticateScheme =
        JwtBearerDefaults.AuthenticationScheme;

    options.DefaultChallengeScheme =
        JwtBearerDefaults.AuthenticationScheme;
})
.AddJwtBearer(options =>
{
    options.TokenValidationParameters = new TokenValidationParameters
    {
        ValidateIssuer = true,
        ValidateAudience = true,
        ValidateLifetime = true,
        ValidateIssuerSigningKey = true,

        ValidIssuer = builder.Configuration["Jwt:Issuer"],
        ValidAudience = builder.Configuration["Jwt:Audience"],

        IssuerSigningKey = new SymmetricSecurityKey(
            Encoding.UTF8.GetBytes(jwtKey)
        ),

        ClockSkew = TimeSpan.Zero
    };
});

// 5. SQLite database
builder.Services.AddDbContext<ApplicationDbContext>(options =>
    options.UseSqlite(
        builder.Configuration.GetConnectionString("DefaultConnection")
    )
);

// 6. Swagger with JWT authorization
builder.Services.AddEndpointsApiExplorer();

builder.Services.AddSwaggerGen(options =>
{
    options.AddSecurityDefinition("Bearer",
        new OpenApiSecurityScheme
        {
            Name = "Authorization",
            Type = SecuritySchemeType.Http,
            Scheme = "Bearer",
            BearerFormat = "JWT",
            In = ParameterLocation.Header,
            Description = "Enter your JWT token."
        });

    options.AddSecurityRequirement(
        new OpenApiSecurityRequirement
        {
            {
                new OpenApiSecurityScheme
                {
                    Reference = new OpenApiReference
                    {
                        Type = ReferenceType.SecurityScheme,
                        Id = "Bearer"
                    }
                },
                Array.Empty<string>()
            }
        });
});

// 7. CORS
builder.Services.AddCors(options =>
{
    options.AddPolicy("AllowReact", policy =>
    {
        policy.AllowAnyOrigin()
              .AllowAnyHeader()
              .AllowAnyMethod();
    });
});

var app = builder.Build();

// 8. Enable WebSockets
app.UseWebSockets();

// 9. Swagger
if (app.Environment.IsDevelopment())
{
    app.UseSwagger();
    app.UseSwaggerUI();
}

// 10. Middleware
app.UseHttpsRedirection();
app.UseCors("AllowReact");
app.UseAuthentication();
app.UseAuthorization();

// 11. WebSocket endpoint
app.Map("/ws", async context =>
{
    if (!context.WebSockets.IsWebSocketRequest)
    {
        context.Response.StatusCode = 400;
        await context.Response.WriteAsync(
            "WebSocket connection required."
        );
        return;
    }

    var matchId = context.Request.Query["matchId"].ToString();
    var since = context.Request.Query["since"].ToString();

    if (!int.TryParse(matchId, out int parsedMatchId) ||
        !int.TryParse(since, out int parsedSince) ||
        parsedMatchId <= 0 ||
        parsedSince < 0)
    {
        context.Response.StatusCode = 400;
        await context.Response.WriteAsync(
            "Invalid matchId or since value."
        );
        return;
    }

    using var socket =
        await context.WebSockets.AcceptWebSocketAsync();

    var handler = context.RequestServices
        .GetRequiredService<MatchWebSocketHandler>();

    await handler.HandleConnection(
        socket,
        parsedMatchId,
        parsedSince
    );
});

// 12. API controllers
app.MapControllers();

app.Run();
