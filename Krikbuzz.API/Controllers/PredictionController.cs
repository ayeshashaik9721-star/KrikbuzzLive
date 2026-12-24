
using Microsoft.AspNetCore.Authorization;
using Krikbuzz.API.Data;
using Krikbuzz.API.Models;
using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;
using System.Security.Claims;

namespace Krikbuzz.API.Controllers
{
    [ApiController]
    [Authorize]
    [Route("api/matches/{matchId}/predictions")]
    public class PredictionController : ControllerBase
    {
        private readonly ApplicationDbContext _context;

        public PredictionController(ApplicationDbContext context)
        {
            _context = context;
        }

        public class PredictionRequest
        {
            public int Innings { get; set; }
            public int Over { get; set; }
            public string Bucket { get; set; } = string.Empty;
        }

        [HttpPost]
        public async Task<IActionResult> AddPrediction(
            int matchId,
            [FromBody] PredictionRequest request)
        {
            var match = await _context.Matches.FindAsync(matchId);

            if (match == null)
                return NotFound("Match not found.");

            var userIdValue = User.FindFirstValue(
                ClaimTypes.NameIdentifier);

            if (!int.TryParse(userIdValue, out int userId))
                return Unauthorized("Invalid user authentication.");

            var user = await _context.Users.FindAsync(userId);

            if (user == null)
                return NotFound("User not found.");

            string bucket = request.Bucket.Trim();

            if (request.Innings < 1 || request.Innings > 2)
                return BadRequest("Innings must be 1 or 2.");

            if (request.Over < 1)
                return BadRequest("Over must be at least 1.");

            if (bucket != "0-5" && bucket != "6-10" && bucket != "11+")
                return BadRequest("Invalid prediction bucket.");

            bool isUpcoming = string.Equals(
                match.Status, "Upcoming",
                StringComparison.OrdinalIgnoreCase);

            bool isLive = string.Equals(
                match.Status, "Live",
                StringComparison.OrdinalIgnoreCase);

            if (!isUpcoming && !isLive)
                return BadRequest("Predictions are unavailable for this match.");

            if (request.Innings != match.CurrentInnings)
                return BadRequest("You can only predict for the current innings.");

            // For an upcoming match, only the first over of the first
            // innings can be predicted.
            if (isUpcoming &&
                (request.Innings != 1 || request.Over != 1))
            {
                return BadRequest(
                    "Before the match starts, you can only predict the first over.");
            }

            // Ball.OverNumber is zero-based.
            int storedOverNumber = request.Over - 1;

            // Reject predictions if the requested over has started.
            bool overAlreadyStarted = await _context.Balls.AnyAsync(b =>
                b.MatchId == matchId &&
                b.Innings == request.Innings &&
                b.OverNumber == storedOverNumber);

            if (overAlreadyStarted)
            {
                return BadRequest(
                    "Predictions are locked because this over has already started.");
            }

            // For live matches, allow only the next over.
            if (isLive)
            {
                int lastBallSequence = await _context.Balls
                    .Where(b => b.MatchId == matchId &&
                                b.Innings == request.Innings)
                    .Select(b => (int?)b.SequenceNumber)
                    .MaxAsync() ?? 0;

                int expectedOver = (lastBallSequence / 6) + 1;

                if (request.Over != expectedOver)
                {
                    return BadRequest(
                        $"You can currently predict over {expectedOver}.");
                }
            }

            bool alreadyPredicted = await _context.Predictions.AnyAsync(p =>
                p.MatchId == matchId &&
                p.UserId == userId &&
                p.Innings == request.Innings &&
                p.OverNumber == request.Over);

            if (alreadyPredicted)
            {
                return BadRequest(
                    "You have already submitted a prediction for this over.");
            }

            int predictedRuns = bucket switch
            {
                "0-5" => 3,
                "6-10" => 8,
                "11+" => 11,
                _ => 0
            };

            var prediction = new Prediction
            {
                UserId = userId,
                MatchId = matchId,
                Innings = request.Innings,
                OverNumber = request.Over,
                Bucket = bucket,
                PredictedRuns = predictedRuns,
                ActualRuns = 0,
                Points = 0,
                CreatedAt = DateTime.UtcNow
            };

            _context.Predictions.Add(prediction);

            await _context.SaveChangesAsync();

            return Ok(new
            {
                message = "Prediction submitted successfully!",
                predictionId = prediction.Id,
                username = user.Username,
                innings = prediction.Innings,
                over = prediction.OverNumber,
                bucket = prediction.Bucket
            });
        }

        [HttpGet("/api/matches/{matchId}/leaderboard")]
        public async Task<IActionResult> GetLeaderboard(int matchId)
        {
            var match = await _context.Matches.FindAsync(matchId);

            if (match == null)
                return NotFound("Match not found.");

            var leaderboard = await _context.Predictions
                .Where(p => p.MatchId == matchId)
                .GroupBy(p => new
                {
                    p.UserId,
                    p.User!.Username
                })
                .Select(g => new
                {
                    UserId = g.Key.UserId,
                    Username = g.Key.Username,
                    TotalPoints = g.Sum(p => p.Points)
                })
                .OrderByDescending(x => x.TotalPoints)
                .ToListAsync();

            return Ok(leaderboard);
        }
    }
}
