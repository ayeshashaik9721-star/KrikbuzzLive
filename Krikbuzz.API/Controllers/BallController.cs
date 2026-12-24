
using Krikbuzz.API.Data;
using Krikbuzz.API.Models;
using Krikbuzz.API.WebSockets;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;
using System.Text.Json;

namespace Krikbuzz.API.Controllers
{
    [ApiController]
    [Authorize]
    [Route("api/matches/{matchId}/balls")]
    public class BallController : ControllerBase
    {
        private readonly ApplicationDbContext _context;
        private readonly MatchWebSocketHandler _webSocketHandler;

        public BallController(
            ApplicationDbContext context,
            MatchWebSocketHandler webSocketHandler)
        {
            _context = context;
            _webSocketHandler = webSocketHandler;
        }

        [HttpPost]
        public async Task<IActionResult> AddBall(
            int matchId,
            Ball ball)
        {
            var match = await _context.Matches.FindAsync(matchId);

            if (match == null)
            {
                return NotFound("Match not found.");
            }

            ball.MatchId = matchId;
            ball.CreatedAt = DateTime.UtcNow;

            _context.Balls.Add(ball);
            await _context.SaveChangesAsync();

            // Send the new ball to connected WebSocket clients.
            var message = JsonSerializer.Serialize(ball);

            await _webSocketHandler.BroadcastMessage(
                matchId,
                message
            );

            return Ok(new
            {
                message = "Ball recorded successfully!",
                ballId = ball.Id,
                sequenceNumber = ball.SequenceNumber
            });
        }
    }
}
