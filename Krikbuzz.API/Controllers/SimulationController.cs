
using Krikbuzz.API.Data;
using Krikbuzz.API.Models;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;
using Krikbuzz.API.WebSockets;
using System.Security.Claims;

namespace Krikbuzz.API.Controllers
{
    [ApiController]
    [Authorize]
    [Route("api/matches/{matchId}/simulate")]
    public class SimulationController : ControllerBase
    {
        private readonly ApplicationDbContext _context;
        private readonly MatchWebSocketHandler _webSocketHandler;

        public SimulationController(
            ApplicationDbContext context,
            MatchWebSocketHandler webSocketHandler)
        {
            _context = context;
            _webSocketHandler = webSocketHandler;
        }

        [HttpPost]
        public async Task<IActionResult> SimulateBall(int matchId)
        {
            var match = await _context.Matches.FindAsync(matchId);

            if (match == null)
                return NotFound("Match not found.");

            if (match.Status != "Live")
                return BadRequest("Match is not live.");

            var lastSequence = await _context.Balls
                .Where(b => b.MatchId == matchId)
                .Select(b => (int?)b.SequenceNumber)
                .MaxAsync() ?? 0;

            var random = new Random();

            int runs = random.Next(0, 7);
            bool wicket = random.Next(1, 11) == 1;

            var ball = new Ball
            {
                MatchId = matchId,
                SequenceNumber = lastSequence + 1,
                Innings = match.CurrentInnings,
                OverNumber = lastSequence / 6,
                BallNumber = (lastSequence % 6) + 1,
                Batsman = "Batsman",
                Bowler = "Bowler",
                Runs = wicket ? 0 : runs,
                IsWicket = wicket,
                Commentary = wicket
                    ? "What a delivery! Wicket!"
                    : $"The batsman scores {runs} run(s)!",
                CreatedAt = DateTime.UtcNow
            };

            _context.Balls.Add(ball);

            if (match.CurrentInnings == 1)
            {
                match.TeamARuns += ball.Runs;
                if (wicket) match.TeamAWickets++;
            }
            else
            {
                match.TeamBRuns += ball.Runs;
                if (wicket) match.TeamBWickets++;
            }

            await _context.SaveChangesAsync();

            await _webSocketHandler.BroadcastMessage(
                matchId,
                System.Text.Json.JsonSerializer.Serialize(ball)
            );

            return Ok(ball);
        }
    }
}
