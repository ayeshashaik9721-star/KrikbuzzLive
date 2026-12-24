
namespace Krikbuzz.API.Models
{
    public class Prediction
    {
        public int Id { get; set; }

        public int UserId { get; set; }
        public User? User { get; set; }

        public int MatchId { get; set; }

        // Retained for compatibility with existing records.
        public int PredictedRuns { get; set; }

        // New fields required for over predictions.
        public int Innings { get; set; }
        public string Bucket { get; set; } = string.Empty;

        public int ActualRuns { get; set; }
        public int Points { get; set; }

        // Over is stored as 1-based: 1, 2, 3...
        public int OverNumber { get; set; }

        public DateTime CreatedAt { get; set; } = DateTime.UtcNow;
    }
}
