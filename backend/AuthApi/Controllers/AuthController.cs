using BCrypt.Net;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;
using AuthApi.Data;
using AuthApi.Models;
using AuthApi.Services;
using System.IdentityModel.Tokens.Jwt;
using System.Security.Claims;
using Microsoft.IdentityModel.Tokens;
using System.Text;

namespace AuthApi.Controllers
{
    [ApiController]
    [Route("api/auth")]
    public class AuthController : ControllerBase
    {
        private readonly AppDb _db;
        private readonly IConfiguration _cfg;
        private readonly IEmailService _emailService;

        public AuthController(AppDb db, IConfiguration cfg, IEmailService emailService)
        {
            _db = db;
            _cfg = cfg;
            _emailService = emailService;
        }


        // ------------------------------
        //  註冊 Register
        // ------------------------------
        [HttpPost("register")]
        public async Task<IActionResult> Register(UserDto dto)
        {
            if (await _db.Users.AnyAsync(x => x.Username == dto.Username))
                return BadRequest("帳號已存在");

            var user = new User
            {
                Username = dto.Username,
                Email = dto.Email ?? "",
                PasswordHash = BCrypt.Net.BCrypt.HashPassword(dto.Password)
            };

            _db.Users.Add(user);
            await _db.SaveChangesAsync();

            return Ok("註冊成功");
        }


        // ------------------------------
        //  登入 Login → 回傳 JWT
        // ------------------------------
        [HttpPost("login")]
        public async Task<IActionResult> Login(UserDto dto)
        {
            var user = await _db.Users
                .FirstOrDefaultAsync(x => x.Username == dto.Username);

            if (user == null)
                return Unauthorized("帳號不存在");

            if (!BCrypt.Net.BCrypt.Verify(dto.Password, user.PasswordHash))
                return Unauthorized("密碼錯誤");

            var token = GenerateToken(user.Username);
            return Ok(new { token });
        }


        // ------------------------------
        //  忘記密碼 - 發送驗證碼
        // ------------------------------
        [HttpPost("forgot-password")]
        public async Task<IActionResult> ForgotPassword([FromBody] ForgotPasswordDto dto)
        {
            // 查找用戶
            var user = await _db.Users.FirstOrDefaultAsync(x => x.Email == dto.Email);
            if (user == null)
                return BadRequest("此 Email 不存在");

            // 生成唯一 Token（GUID）和 6 位數驗證碼
            var resetToken = Guid.NewGuid().ToString();
            var verificationCode = new Random().Next(100000, 999999).ToString();

            // 建立密碼重設記錄
            var passwordResetToken = new PasswordResetToken
            {
                UserId = user.Id,
                Token = resetToken,
                VerificationCode = verificationCode,
                ExpiresAt = DateTime.UtcNow.AddMinutes(15), // 15 分鐘有效期
                IsUsed = false,
                CreatedAt = DateTime.UtcNow
            };

            _db.PasswordResetTokens.Add(passwordResetToken);
            await _db.SaveChangesAsync();

            // 發送郵件
            try
            {
                await _emailService.SendPasswordResetEmailAsync(user.Email, user.Username, verificationCode);
                return Ok(new { message = "驗證碼已發送至您的 Email", token = resetToken });
            }
            catch
            {
                return StatusCode(500, "郵件發送失敗，請稍後再試");
            }
        }


        // ------------------------------
        //  重設密碼 - 驗證碼確認
        // ------------------------------
        [HttpPost("reset-password")]
        public async Task<IActionResult> ResetPassword([FromBody] ResetPasswordDto dto)
        {
            // 查找 Token 記錄
            var resetToken = await _db.PasswordResetTokens
                .Include(t => t.User)
                .FirstOrDefaultAsync(t => t.Token == dto.Token);

            if (resetToken == null)
                return BadRequest("無效的重設令牌");

            // 檢查是否已使用
            if (resetToken.IsUsed)
                return BadRequest("此重設令牌已被使用");

            // 檢查是否過期
            if (resetToken.ExpiresAt < DateTime.UtcNow)
                return BadRequest("重設令牌已過期，請重新申請");

            // 驗證驗證碼
            if (resetToken.VerificationCode != dto.VerificationCode)
                return BadRequest("驗證碼錯誤");

            // 更新密碼
            resetToken.User.PasswordHash = BCrypt.Net.BCrypt.HashPassword(dto.NewPassword);
            resetToken.IsUsed = true;

            await _db.SaveChangesAsync();

            return Ok(new { message = "密碼重設成功，請使用新密碼登入" });
        }


        // ------------------------------
        //  判斷是否為 Admin
        // ------------------------------
        private bool IsAdmin()
        {
            var username = User.FindFirstValue(ClaimTypes.NameIdentifier);
            return username == "admin";
        }


        // ------------------------------
        // 取得所有使用者（僅限 admin）
        // ------------------------------
        [Authorize]
        [HttpGet("users")]
        public async Task<IActionResult> GetUsers()
        {
            if (!IsAdmin())
                return Unauthorized("只有管理員能查看使用者列表");

            var users = await _db.Users
                .Select(x => new { x.Id, x.Username, x.Email })
                .ToListAsync();

            return Ok(users);
        }


        // ------------------------------
        // 刪除使用者（僅限 admin）
        // ------------------------------
        [Authorize]
        [HttpDelete("users/{id}")]
        public async Task<IActionResult> DeleteUser(int id)
        {
            if (!IsAdmin())
                return Unauthorized("只有管理員能刪除帳號");

            var user = await _db.Users.FindAsync(id);
            if (user == null)
                return NotFound("使用者不存在");

            if (user.Username == "admin")
                return BadRequest("admin 帳號不可刪除");

            _db.Users.Remove(user);
            await _db.SaveChangesAsync();

            return Ok("刪除成功");
        }


        // ------------------------------
        // JWT Token 產生器
        // ------------------------------
        private string GenerateToken(string username)
        {
            var claims = new[]
            {
                new Claim(ClaimTypes.NameIdentifier, username),
                new Claim(JwtRegisteredClaimNames.Sub, username)
            };

            var key = new SymmetricSecurityKey(
                Encoding.UTF8.GetBytes(_cfg["Jwt:Key"]!)
            );

            var creds = new SigningCredentials(key, SecurityAlgorithms.HmacSha256);

            var token = new JwtSecurityToken(
                issuer: _cfg["Jwt:Issuer"],
                audience: _cfg["Jwt:Audience"],
                claims: claims,
                expires: DateTime.UtcNow.AddHours(12),
                signingCredentials: creds
            );

            return new JwtSecurityTokenHandler().WriteToken(token);
        }
    }


    // ------------------------------
    // DTO：登入 / 註冊共用
    // ------------------------------
    public class UserDto
    {
        public string Username { get; set; } = "";
        public string Password { get; set; } = "";
        public string? Email { get; set; }
    }

    // ------------------------------
    // DTO：忘記密碼請求
    // ------------------------------
    public class ForgotPasswordDto
    {
        public string Email { get; set; } = "";
    }

    // ------------------------------
    // DTO：重設密碼請求
    // ------------------------------
    public class ResetPasswordDto
    {
        public string Token { get; set; } = "";
        public string VerificationCode { get; set; } = "";
        public string NewPassword { get; set; } = "";
    }
}
