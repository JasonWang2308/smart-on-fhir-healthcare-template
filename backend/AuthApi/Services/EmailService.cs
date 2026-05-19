using MailKit.Net.Smtp;
using MailKit.Security;
using MimeKit;

namespace AuthApi.Services
{
    public class EmailService : IEmailService
    {
        private readonly IConfiguration _config;
        private readonly ILogger<EmailService> _logger;

        public EmailService(IConfiguration config, ILogger<EmailService> logger)
        {
            _config = config;
            _logger = logger;
        }

        public async Task SendPasswordResetEmailAsync(string toEmail, string userName, string verificationCode)
        {
            try
            {
                // 讀取 SMTP 配置
                var smtpHost = _config["Email:SmtpHost"];
                var smtpPort = int.Parse(_config["Email:SmtpPort"] ?? "587");
                var smtpUsername = _config["Email:Username"];
                var smtpPassword = _config["Email:Password"];
                var fromAddress = _config["Email:FromAddress"];

                // 建立郵件訊息
                var message = new MimeMessage();
                message.From.Add(new MailboxAddress("上肢復健訓練APP", fromAddress));
                message.To.Add(new MailboxAddress(userName, toEmail));
                message.Subject = "【上肢復健訓練APP】密碼重設驗證碼";

                // 郵件內容（HTML 格式）
                var bodyBuilder = new BodyBuilder
                {
                    HtmlBody = $@"
                        <div style='font-family: Arial, sans-serif; max-width: 600px; margin: 0 auto;'>
                            <h2 style='color: #2563eb;'>密碼重設請求</h2>
                            <p>您好 <strong>{userName}</strong>，</p>
                            <p>我們收到了您的密碼重設請求。請使用以下驗證碼完成密碼重設：</p>
                            <div style='background-color: #f3f4f6; padding: 20px; text-align: center; margin: 20px 0;'>
                                <h1 style='color: #1e40af; letter-spacing: 8px; margin: 0;'>{verificationCode}</h1>
                            </div>
                            <p><strong>此驗證碼將在 15 分鐘後失效。</strong></p>
                            <p>如果這不是您的操作，請忽略此郵件，您的帳戶仍然安全。</p>
                            <hr style='border: none; border-top: 1px solid #e5e7eb; margin: 30px 0;'>
                            <p style='color: #6b7280; font-size: 12px;'>
                                上肢復健訓練APP 團隊<br>
                                此郵件為系統自動發送，請勿直接回覆
                            </p>
                        </div>
                    ",
                    TextBody = $@"
                        【上肢復健訓練APP】密碼重設驗證碼

                        您好 {userName}，

                        我們收到了您的密碼重設請求。請使用以下驗證碼完成密碼重設：

                        驗證碼：{verificationCode}

                        此驗證碼將在 15 分鐘後失效。

                        如果這不是您的操作，請忽略此郵件，您的帳戶仍然安全。

                        ---
                        上肢復健訓練APP 團隊
                        此郵件為系統自動發送，請勿直接回覆
                    "
                };

                message.Body = bodyBuilder.ToMessageBody();

                // 使用 SMTP 發送郵件
                using var client = new SmtpClient();
                await client.ConnectAsync(smtpHost, smtpPort, SecureSocketOptions.StartTls);
                await client.AuthenticateAsync(smtpUsername, smtpPassword);
                await client.SendAsync(message);
                await client.DisconnectAsync(true);

                _logger.LogInformation($"密碼重設郵件已成功發送至: {toEmail}");
            }
            catch (Exception ex)
            {
                _logger.LogError(ex, $"發送密碼重設郵件失敗: {toEmail}");
                throw new InvalidOperationException("郵件發送失敗，請稍後再試", ex);
            }
        }
    }
}
