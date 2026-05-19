using Microsoft.AspNetCore.Authentication.JwtBearer;
using Microsoft.EntityFrameworkCore;
using Microsoft.IdentityModel.Tokens;
using AuthApi.Data;
using AuthApi.Services;
using System.Text;

var builder = WebApplication.CreateBuilder(args);

// -------------------------
// SQLite DB (永久儲存帳號)
// -------------------------
builder.Services.AddDbContext<AppDb>(options =>
    options.UseSqlite("Data Source=app.db"));


// -------------------------
// CORS（從 appsettings.json 讀取允許的來源）
// -------------------------
var allowedOrigins = builder.Configuration.GetSection("Cors:AllowedOrigins").Get<string[]>()
    ?? new[] { "http://localhost:5501", "http://127.0.0.1:5501" };

builder.Services.AddCors(options =>
{
    options.AddPolicy("AllowConfiguredOrigins", policy =>
    {
        policy.WithOrigins(allowedOrigins)
        .AllowAnyHeader()
        .AllowAnyMethod()
        .AllowCredentials()
        .SetIsOriginAllowedToAllowWildcardSubdomains();
    });
});


// -------------------------
// JWT Authentication
// -------------------------
builder.Services.AddAuthentication(JwtBearerDefaults.AuthenticationScheme)
    .AddJwtBearer(options =>
    {
        options.TokenValidationParameters = new TokenValidationParameters
        {
            ValidateIssuer = false,       // 同機器：先關掉 issuer/audience 驗證最穩
            ValidateAudience = false,
            ValidateLifetime = true,
            ValidateIssuerSigningKey = true,

            IssuerSigningKey = new SymmetricSecurityKey(
                Encoding.UTF8.GetBytes(builder.Configuration["Jwt:Key"]!)
            )
        };
    });

builder.Services.AddAuthorization();


// -------------------------
// Email Service
// -------------------------
builder.Services.AddScoped<IEmailService, EmailService>();


// -------------------------
// MVC + Swagger
// -------------------------
builder.Services.AddControllers();
builder.Services.AddEndpointsApiExplorer();
builder.Services.AddSwaggerGen();

var app = builder.Build();


// -------------------------
// 自動建立 / 更新資料庫（IMPORTANT）
// -------------------------
using (var scope = app.Services.CreateScope())
{
    var db = scope.ServiceProvider.GetRequiredService<AppDb>();
    db.Database.Migrate();

    // ★ 自動建立 admin/__CHANGE_ME_ON_FIRST_RUN__
    db.SeedAdmin();
}


// -------------------------
// Middlewares Pipeline
// -------------------------
if (app.Environment.IsDevelopment())
{
    app.UseSwagger();
    app.UseSwaggerUI();
}

app.UseCors("AllowConfiguredOrigins");

// 輸出配置資訊
Console.WriteLine("=========================================");
Console.WriteLine("AuthApi Configuration:");
Console.WriteLine($"  Allowed CORS Origins: {string.Join(", ", allowedOrigins)}");
Console.WriteLine($"  Server will listen on: 0.0.0.0:5287");
Console.WriteLine("=========================================");

app.UseHttpsRedirection();

app.UseAuthentication();   // 注意順序
app.UseAuthorization();

app.MapControllers();

app.Run();
