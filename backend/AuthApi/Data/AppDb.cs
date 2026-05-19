using Microsoft.EntityFrameworkCore;
using AuthApi.Models;
using BCrypt.Net;

namespace AuthApi.Data
{
    public class AppDb : DbContext
    {
        public DbSet<User> Users => Set<User>();
        public DbSet<PasswordResetToken> PasswordResetTokens => Set<PasswordResetToken>();

        public AppDb(DbContextOptions<AppDb> options) : base(options) { }

        // --------------------------
        // 自動建立 Admin:__CHANGE_ME_ON_FIRST_RUN__
        // --------------------------
        public void SeedAdmin()
        {
            if (!Users.Any(u => u.Username == "admin"))
            {
                var admin = new User
                {
                    Username = "admin",
                    PasswordHash = BCrypt.Net.BCrypt.HashPassword("__CHANGE_ME_ON_FIRST_RUN__"),
                    Email = "admin@system.local"
                };

                Users.Add(admin);
                SaveChanges();
            }
        }
    }
}
