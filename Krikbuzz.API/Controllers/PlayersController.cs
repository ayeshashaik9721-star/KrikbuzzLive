
using Krikbuzz.API.Data;
using Krikbuzz.API.Models;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;

namespace Krikbuzz.API.Controllers
{
    [ApiController]
    [Authorize]
    [Route("api/players")]
    public class PlayersController : ControllerBase
    {
        private readonly ApplicationDbContext _context;

        public PlayersController(ApplicationDbContext context)
        {
            _context = context;
        }

        // GET: api/players
        [HttpGet]
        public async Task<IActionResult> GetAllPlayers()
        {
            var players = await _context.Players
                .OrderBy(p => p.Team)
                .ThenBy(p => p.Name)
                .ToListAsync();

            return Ok(players);
        }

        // GET: api/players/1
        [HttpGet("{id:int}")]
        public async Task<IActionResult> GetPlayerById(int id)
        {
            var player = await _context.Players.FindAsync(id);

            if (player == null)
                return NotFound("Player not found.");

            return Ok(player);
        }

        // POST: api/players
        [HttpPost]
        public async Task<IActionResult> AddPlayer(Player player)
        {
            if (string.IsNullOrWhiteSpace(player.Name) ||
                string.IsNullOrWhiteSpace(player.Team))
            {
                return BadRequest(
                    "Player name and team are required.");
            }

            player.Id = 0;
            player.CreatedAt = DateTime.UtcNow;

            _context.Players.Add(player);
            await _context.SaveChangesAsync();

            return Ok(new
            {
                message = "Player added successfully!",
                playerId = player.Id
            });
        }

        // DELETE: api/players/1
        [HttpDelete("{id:int}")]
        public async Task<IActionResult> DeletePlayer(int id)
        {
            var player = await _context.Players.FindAsync(id);

            if (player == null)
                return NotFound("Player not found.");

            _context.Players.Remove(player);
            await _context.SaveChangesAsync();

            return Ok(new
            {
                message = "Player deleted successfully!"
            });
        }
    }
}
