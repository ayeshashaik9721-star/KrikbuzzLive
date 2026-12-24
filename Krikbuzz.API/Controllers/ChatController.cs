
using System.Collections.Concurrent;
using System.Security.Claims;
using System.Text.Json;
using Krikbuzz.API.Data;
using Krikbuzz.API.Models;
using Krikbuzz.API.Services;
using Krikbuzz.API.WebSockets;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;

namespace Krikbuzz.API.Controllers
{
    [ApiController]
    [Authorize]
    [Route("api/matches/{matchId}/chat")]
    public class ChatController : ControllerBase
    {
        private readonly ApplicationDbContext _context;
        private readonly GeminiService _geminiService;
        private readonly MatchWebSocketHandler _webSocketHandler;

        private static readonly ConcurrentDictionary<int, Queue<DateTime>>
            UserMessages = new();

        public ChatController(
            ApplicationDbContext context,
            GeminiService geminiService,
            MatchWebSocketHandler webSocketHandler)
        {
            _context = context;
            _geminiService = geminiService;
            _webSocketHandler = webSocketHandler;
        }

        public class SendChatRequest
        {
            public string Text { get; set; } = string.Empty;
        }

        [HttpPost]
        public async Task<IActionResult> SendMessage(
            int matchId,
            [FromBody] SendChatRequest request)
        {
            var userIdClaim = User.FindFirst(
                ClaimTypes.NameIdentifier)?.Value;

            if (!int.TryParse(userIdClaim, out int userId))
            {
                return Unauthorized(new
                {
                    message = "Invalid user authentication."
                });
            }

            var match = await _context.Matches.FindAsync(matchId);

            if (match == null)
            {
                return NotFound(new
                {
                    message = "Match not found."
                });
            }

            var user = await _context.Users.FindAsync(userId);

            if (user == null)
            {
                return Unauthorized(new
                {
                    message = "User not found."
                });
            }

            if (string.IsNullOrWhiteSpace(request.Text))
            {
                return BadRequest(new
                {
                    message = "Message cannot be empty."
                });
            }

            if (request.Text.Length > 500)
            {
                return BadRequest(new
                {
                    message = "Message cannot exceed 500 characters."
                });
            }

            // Rate limit: maximum 5 messages per 10 seconds per user.
            var messageQueue = UserMessages.GetOrAdd(
                userId,
                _ => new Queue<DateTime>()
            );

            lock (messageQueue)
            {
                var now = DateTime.UtcNow;

                while (messageQueue.Count > 0 &&
                       (now - messageQueue.Peek()).TotalSeconds >= 10)
                {
                    messageQueue.Dequeue();
                }

                if (messageQueue.Count >= 5)
                {
                    return StatusCode(429, new
                    {
                        message = "Message limit reached. Try again after 10 seconds."
                    });
                }

                messageQueue.Enqueue(now);
            }

            // AI moderation.
            try
            {
                bool isAllowed =
                    await _geminiService.IsMessageAllowed(request.Text);

                if (!isAllowed)
                {
                    return StatusCode(422, new
                    {
                        message = "Your message was blocked by AI moderation."
                    });
                }
            }
            catch
            {
                return StatusCode(503, new
                {
                    message = "Chat moderation is temporarily unavailable. Please try again."
                });
            }

            // Save approved message.
            var chatMessage = new ChatMessage
            {
                UserId = userId,
                MatchId = matchId,
                Username = user.Username,
                Message = request.Text.Trim(),
                CreatedAt = DateTime.UtcNow
            };

            _context.ChatMessages.Add(chatMessage);

            await _context.SaveChangesAsync();

            // Broadcast the saved message to connected fans.
            var chatEvent = new
            {
                type = "chat",
                data = new
                {
                    id = chatMessage.Id,
                    userId = chatMessage.UserId,
                    matchId = chatMessage.MatchId,
                    username = chatMessage.Username,
                    message = chatMessage.Message,
                    createdAt = chatMessage.CreatedAt
                }
            };

            var json = JsonSerializer.Serialize(chatEvent);

            await _webSocketHandler.BroadcastMessage(matchId, json);

            return Ok(new
            {
                message = "Chat message sent successfully!",
                chatId = chatMessage.Id,
                username = chatMessage.Username,
                sentMessage = chatMessage.Message
            });
        }

        [HttpGet]
        public async Task<IActionResult> GetMessages(int matchId)
        {
            var matchExists = await _context.Matches
                .AnyAsync(m => m.Id == matchId);

            if (!matchExists)
            {
                return NotFound(new
                {
                    message = "Match not found."
                });
            }

            var messages = await _context.ChatMessages
                .Where(c => c.MatchId == matchId)
                .OrderBy(c => c.CreatedAt)
                .ToListAsync();

            return Ok(messages);
        }
    }
}
