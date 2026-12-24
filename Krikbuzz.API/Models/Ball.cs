
namespace Krikbuzz.API.Models
{
    public class Ball
    {
        public int Id { get; set; }

        public int MatchId { get; set; }

        public int SequenceNumber { get; set; }

        public int Innings { get; set; }

        public int OverNumber { get; set; }

        public int BallNumber { get; set; }

        public string Batsman { get; set; } = string.Empty;

        public string Bowler { get; set; } = string.Empty;

        public int Runs { get; set; }

        public bool IsWicket { get; set; }

        public string Commentary { get; set; } = string.Empty;

        public DateTime CreatedAt { get; set; } = DateTime.UtcNow;
    }
}
