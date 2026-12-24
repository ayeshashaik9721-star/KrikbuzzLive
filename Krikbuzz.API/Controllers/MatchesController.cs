
using Krikbuzz.API.Data;
using Krikbuzz.API.Models;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;

namespace Krikbuzz.API.Controllers
{
    [ApiController]
    [Authorize]
    [Route("api/matches")]
    public class MatchesController : ControllerBase
    {
        private readonly ApplicationDbContext _context;

        public MatchesController(ApplicationDbContext context)
        {
            _context = context;
        }

        // GET: api/matches
        [HttpGet]
        public async Task<IActionResult> GetAllMatches()
        {
            var matches = await _context.Matches
                .OrderByDescending(m => m.MatchDate)
                .ToListAsync();

            return Ok(matches);
        }

        // GET: api/matches/completed
        [HttpGet("completed")]
        public async Task<IActionResult> GetCompletedMatches()
        {
            var matches = await _context.Matches
                .Where(m => m.Status == "Completed")
                .OrderByDescending(m => m.MatchDate)
                .ToListAsync();

            return Ok(matches);
        }

        // GET: api/matches/{id}/statistics
        [HttpGet("{id:int}/statistics")]
        public async Task<IActionResult> GetMatchStatistics(int id)
        {
            var match = await _context.Matches.FindAsync(id);

            if (match == null)
                return NotFound("Match not found.");

            var balls = await _context.Balls
                .Where(b => b.MatchId == id)
                .OrderBy(b => b.Innings)
                .ThenBy(b => b.SequenceNumber)
                .ToListAsync();

            var inningsStatistics = balls
                .GroupBy(b => b.Innings)
                .Select(g => new
                {
                    Innings = g.Key,
                    TotalRuns = g.Sum(b => b.Runs),
                    TotalWickets = g.Count(b => b.IsWicket),
                    TotalBalls = g.Count(),
                    Fours = g.Count(b => b.Runs == 4),
                    Sixes = g.Count(b => b.Runs == 6)
                })
                .OrderBy(x => x.Innings)
                .ToList();

            var highestScoringInnings = inningsStatistics
                .OrderByDescending(x => x.TotalRuns)
                .FirstOrDefault();

            return Ok(new
            {
                matchId = match.Id,
                teamA = match.TeamA,
                teamB = match.TeamB,

                teamARuns = match.TeamARuns,
                teamAWickets = match.TeamAWickets,

                teamBRuns = match.TeamBRuns,
                teamBWickets = match.TeamBWickets,

                totalRuns = match.TeamARuns + match.TeamBRuns,
                totalWickets = match.TeamAWickets + match.TeamBWickets,

                totalBalls = balls.Count,
                totalFours = balls.Count(b => b.Runs == 4),
                totalSixes = balls.Count(b => b.Runs == 6),

                highestScoringInnings = highestScoringInnings,
                inningsBreakdown = inningsStatistics,

                winner = match.Winner,
                result = match.Result,
                status = match.Status
            });
        }


        // GET: api/matches/{id}/player-statistics
        [HttpGet("{id:int}/player-statistics")]
        public async Task<IActionResult> GetPlayerStatistics(int id)
        {
            var match = await _context.Matches.FindAsync(id);

            if (match == null)
                return NotFound("Match not found.");

            var balls = await _context.Balls
                .Where(b => b.MatchId == id)
                .ToListAsync();

            // Batting statistics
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

            // Bowling statistics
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

            return Ok(new
            {
                matchId = match.Id,
                teamA = match.TeamA,
                teamB = match.TeamB,
                battingStatistics,
                bowlingStatistics
            });
        }


        // GET: api/matches/{id}
        [HttpGet("{id:int}")]
        public async Task<IActionResult> GetMatchById(int id)
        {
            var match = await _context.Matches.FindAsync(id);

            if (match == null)
                return NotFound("Match not found.");

            return Ok(match);
        }

        // POST: api/matches
        [HttpPost]
        public async Task<IActionResult> CreateMatch(Match match)
        {
            _context.Matches.Add(match);
            await _context.SaveChangesAsync();

            return Ok(new
            {
                message = "Match created successfully!",
                matchId = match.Id
            });
        }

        // GET: api/matches/{id}/balls
        [HttpGet("{id:int}/balls")]
        public async Task<IActionResult> GetMatchBalls(
            int id,
            [FromQuery] int since = 0)
        {
            var match = await _context.Matches.FindAsync(id);

            if (match == null)
                return NotFound("Match not found.");

            if (since < 0)
                return BadRequest(
                    "Sequence number cannot be negative.");

            var balls = await _context.Balls
                .Where(b => b.MatchId == id &&
                            b.SequenceNumber > since)
                .OrderBy(b => b.SequenceNumber)
                .ToListAsync();

            return Ok(balls);
        }

        // PUT: api/matches/{id}/start
        [HttpPut("{id:int}/start")]
        public async Task<IActionResult> StartMatch(int id)
        {
            var match = await _context.Matches.FindAsync(id);

            if (match == null)
                return NotFound("Match not found.");

            if (match.Status == "Live")
                return BadRequest("Match is already live.");

            match.Status = "Live";

            await _context.SaveChangesAsync();

            return Ok(new
            {
                message = "Match started successfully!",
                matchId = match.Id,
                status = match.Status
            });
        }

        // GET: api/matches/{id}/score
        [HttpGet("{id:int}/score")]
        public async Task<IActionResult> GetLiveScore(int id)
        {
            var match = await _context.Matches.FindAsync(id);

            if (match == null)
                return NotFound("Match not found.");

            return Ok(new
            {
                matchId = match.Id,
                teamA = match.TeamA,
                teamB = match.TeamB,
                teamARuns = match.TeamARuns,
                teamAWickets = match.TeamAWickets,
                teamBRuns = match.TeamBRuns,
                teamBWickets = match.TeamBWickets,
                currentInnings = match.CurrentInnings,
                status = match.Status,
                winner = match.Winner,
                result = match.Result
            });
        }
    }
}
