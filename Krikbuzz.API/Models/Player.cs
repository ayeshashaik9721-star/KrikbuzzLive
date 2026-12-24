
namespace Krikbuzz.API.Models
{
    public class Player
    {
        public int Id { get; set; }

        public string Name { get; set; } = string.Empty;

        public string Team { get; set; } = string.Empty;

        public string Role { get; set; } = "All-rounder";

        public int MatchesPlayed { get; set; }

        public DateTime CreatedAt { get; set; } = DateTime.UtcNow;
    }
}
