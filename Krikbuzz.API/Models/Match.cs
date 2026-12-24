
namespace Krikbuzz.API.Models
{
    public class Match
    {
        public int Id { get; set; }

        public string TeamA { get; set; } = string.Empty;

        public string TeamB { get; set; } = string.Empty;

        public int TeamARuns { get; set; }

        public int TeamAWickets { get; set; }

        public int TeamBRuns { get; set; }

        public int TeamBWickets { get; set; }

        public int CurrentInnings { get; set; } = 1;

        public string Status { get; set; } = "Upcoming";

        public string Winner { get; set; } = string.Empty;

        public string Result { get; set; } = string.Empty;

        public DateTime MatchDate { get; set; }
    }
}
