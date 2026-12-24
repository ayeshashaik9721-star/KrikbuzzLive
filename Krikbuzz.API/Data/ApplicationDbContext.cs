
using Microsoft.EntityFrameworkCore;
using Krikbuzz.API.Models;

namespace Krikbuzz.API.Data
{
    public class ApplicationDbContext : DbContext
    {
        public ApplicationDbContext(
            DbContextOptions<ApplicationDbContext> options)
            : base(options)
        {
        }

        // Database tables
        public DbSet<User> Users { get; set; }

        public DbSet<Match> Matches { get; set; }

        public DbSet<Ball> Balls { get; set; }

        public DbSet<Prediction> Predictions { get; set; }

        public DbSet<ChatMessage> ChatMessages { get; set; }
        public DbSet<Player> Players { get; set; }


        // Configure database relationships
        protected override void OnModelCreating(ModelBuilder modelBuilder)
        {
            base.OnModelCreating(modelBuilder);

            // Prediction and User relationship
            modelBuilder.Entity<Prediction>()
                .HasOne(p => p.User)
                .WithMany()
                .HasForeignKey(p => p.UserId);
        }
    }
}
