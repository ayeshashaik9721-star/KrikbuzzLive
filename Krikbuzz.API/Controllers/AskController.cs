
using System.Text.Json;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;
using Krikbuzz.API.Data;
using Krikbuzz.API.Services;

namespace Krikbuzz.API.Controllers
{
    [ApiController]
    [Authorize]
    [Route("api/matches/{matchId}/ask")]
    public class AskController : ControllerBase
    {
        private readonly ApplicationDbContext _context;
        private readonly GeminiService _geminiService;

        public AskController(
            ApplicationDbContext context,
            GeminiService geminiService)
        {
            _context = context;
            _geminiService = geminiService;
        }

        [HttpPost]
        public async Task<IActionResult> AskQuestion(
            int matchId,
            [FromBody] AskRequest request)
        {
            if (request == null ||
                string.IsNullOrWhiteSpace(request.Question))
            {
                return BadRequest("Question cannot be empty.");
            }

            var match = await _context.Matches
                .AsNoTracking()
                .FirstOrDefaultAsync(m => m.Id == matchId);

            if (match == null)
            {
                return NotFound("Match not found.");
            }

            var balls = await _context.Balls
                .AsNoTracking()
                .Where(b => b.MatchId == matchId)
                .OrderBy(b => b.Innings)
                .ThenBy(b => b.SequenceNumber)
                .ToListAsync();

            // Calculate batting statistics.
            var battingStatistics = balls
                .GroupBy(b => b.Batsman)
                .Select(g => new
                {
                    Player = g.Key,
                    RunsScored = g.Sum(b => b.Runs),
                    BallsFaced = g.Count(),
                    Fours = g.Count(b => b.Runs == 4),
                    Sixes = g.Count(b => b.Runs == 6),
                    WicketsLost = g.Count(b => b.IsWicket)
                })
                .OrderByDescending(x => x.RunsScored)
                .ToList();

            // Calculate bowling statistics.
            var bowlingStatistics = balls
                .GroupBy(b => b.Bowler)
                .Select(g => new
                {
                    Player = g.Key,
                    RunsConceded = g.Sum(b => b.Runs),
                    BallsBowled = g.Count(),
                    WicketsTaken = g.Count(b => b.IsWicket),
                    FoursConceded = g.Count(b => b.Runs == 4),
                    SixesConceded = g.Count(b => b.Runs == 6)
                })
                .OrderByDescending(x => x.WicketsTaken)
                .ToList();

            // Latest 30 deliveries.
            var recentBalls = balls
                .OrderBy(b => b.SequenceNumber)
                .TakeLast(30)
                .Select(b => new
                {
                    b.Innings,
                    b.SequenceNumber,
                    b.Batsman,
                    b.Bowler,
                    b.Runs,
                    b.IsWicket
                })
                .ToList();

            string normalizedQuestion = request.Question
                .Trim()
                .ToLowerInvariant();

            // Detect highest run scorer questions.
            bool asksTopScorer =
                normalizedQuestion.Contains("most runs") ||
                normalizedQuestion.Contains("highest run") ||
                normalizedQuestion.Contains("top scorer") ||
                normalizedQuestion.Contains("top-scoring") ||
                normalizedQuestion.Contains("scored the most") ||
                normalizedQuestion.Contains("scored maximum");

            // Detect highest wicket-taker questions.
            bool asksTopWicketTaker =
                normalizedQuestion.Contains("most wickets") ||
                normalizedQuestion.Contains("highest wickets") ||
                normalizedQuestion.Contains("most wicket") ||
                normalizedQuestion.Contains("top wicket") ||
                normalizedQuestion.Contains("best bowler") ||
                normalizedQuestion.Contains("bowling figures") ||
                normalizedQuestion.Contains("took maximum wickets");

            // Answer highest run scorer directly.
            if (asksTopScorer && battingStatistics.Count > 0)
            {
                var highestScore = battingStatistics.Max(
                    p => p.RunsScored);

                var topScorers = battingStatistics
                    .Where(p => p.RunsScored == highestScore)
                    .ToList();

                string answer;

                if (topScorers.Count == 1)
                {
                    var player = topScorers[0];

                    answer =
                        $"{player.Player} scored the most runs with " +
                        $"{player.RunsScored} runs from " +
                        $"{player.BallsFaced} balls. " +
                        $"They hit {player.Fours} fours and " +
                        $"{player.Sixes} sixes.";
                }
                else
                {
                    answer =
                        "The highest scorer is shared by: " +
                        string.Join(
                            ", ",
                            topScorers.Select(p =>
                                $"{p.Player} ({p.RunsScored} runs)"));
                }

                return Ok(new
                {
                    matchId = match.Id,
                    question = request.Question,
                    answer = answer
                });
            }

            // Answer highest wicket-taker directly.
            if (asksTopWicketTaker && bowlingStatistics.Count > 0)
            {
                var highestWickets = bowlingStatistics.Max(
                    p => p.WicketsTaken);

                var topBowlers = bowlingStatistics
                    .Where(p => p.WicketsTaken == highestWickets)
                    .ToList();

                string answer;

                if (highestWickets == 0)
                {
                    answer = "No wickets were recorded in the bowling statistics.";
                }
                else if (topBowlers.Count == 1)
                {
                    var player = topBowlers[0];

                    answer =
                        $"{player.Player} took the most wickets with " +
                        $"{player.WicketsTaken} wickets. " +
                        $"They bowled {player.BallsBowled} balls " +
                        $"and conceded {player.RunsConceded} runs.";
                }
                else
                {
                    answer =
                        "The highest wicket-taker position is shared by: " +
                        string.Join(
                            ", ",
                            topBowlers.Select(p =>
                                $"{p.Player} ({p.WicketsTaken} wickets)"));
                }

                return Ok(new
                {
                    matchId = match.Id,
                    question = request.Question,
                    answer = answer
                });
            }

            string currentBattingTeam =
                match.CurrentInnings == 1
                    ? match.TeamA
                    : match.TeamB;

            string currentBowlingTeam =
                match.CurrentInnings == 1
                    ? match.TeamB
                    : match.TeamA;

            var battingData = JsonSerializer.Serialize(
                battingStatistics,
                new JsonSerializerOptions
                {
                    WriteIndented = true
                });

            var bowlingData = JsonSerializer.Serialize(
                bowlingStatistics,
                new JsonSerializerOptions
                {
                    WriteIndented = true
                });

            var ballData = JsonSerializer.Serialize(
                recentBalls,
                new JsonSerializerOptions
                {
                    WriteIndented = true
                });

            var prompt = $@"
You are Krikbuzz AI, an expert cricket match assistant.

Answer the user's question using ONLY the match information below.

IMPORTANT RULES:
- Team A is {match.TeamA}.
- Team B is {match.TeamB}.
- Never confuse the team names.
- Current innings: {match.CurrentInnings}.
- Current batting team: {currentBattingTeam}.
- Current bowling team: {currentBowlingTeam}.
- Match status: {match.Status}.
- If the match is completed, nobody is currently batting or bowling.
- Use batting statistics for batsman-related questions.
- Use bowling statistics for bowler-related questions.
- Use ball-by-ball details for delivery-related questions.
- Do not invent player names, scores, wickets, or match events.
- If information is genuinely missing, say so honestly.
- Explain answers in simple language.

MATCH DETAILS:

Team A: {match.TeamA}
Team A Score: {match.TeamARuns}/{match.TeamAWickets}

Team B: {match.TeamB}
Team B Score: {match.TeamBRuns}/{match.TeamBWickets}

Match Status: {match.Status}
Current Innings: {match.CurrentInnings}

Winner: {match.Winner}
Result: {match.Result}

BATTING STATISTICS:
{battingData}

BOWLING STATISTICS:
{bowlingData}

RECENT BALL-BY-BALL DETAILS:
{ballData}

USER QUESTION:
{request.Question}

Give a clear and accurate answer based on the supplied data.
";

            try
            {
                var answer =
                    await _geminiService.GenerateCommentary(prompt);

                return Ok(new
                {
                    matchId = match.Id,
                    question = request.Question,
                    answer = answer
                });
            }
            catch (Exception)
            {
                return StatusCode(502, new
                {
                    message = "Unable to get an answer from Gemini."
                });
            }
        }
    }

    public class AskRequest
    {
        public string Question { get; set; } = string.Empty;
    }
}
