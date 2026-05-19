using System.ComponentModel.DataAnnotations;

namespace AuthApi.Models
{
    public class PasswordResetToken
    {
        [Key]
        public int Id { get; set; }

        // 關聯的用戶 ID
        public int UserId { get; set; }

        // 唯一重設令牌（GUID）
        [Required]
        public string Token { get; set; } = string.Empty;

        // 6 位數驗證碼
        [Required]
        [StringLength(6, MinimumLength = 6)]
        public string VerificationCode { get; set; } = string.Empty;

        // Token 過期時間（建議 15 分鐘）
        public DateTime ExpiresAt { get; set; }

        // 是否已使用
        public bool IsUsed { get; set; } = false;

        // 建立時間
        public DateTime CreatedAt { get; set; } = DateTime.UtcNow;

        // 導航屬性：關聯到 User
        public User User { get; set; } = null!;
    }
}
