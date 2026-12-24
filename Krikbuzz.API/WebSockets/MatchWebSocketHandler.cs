
using System.Collections.Concurrent;
using System.Net.WebSockets;
using System.Text;
using System.Text.Json;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.DependencyInjection;
using Krikbuzz.API.Data;

namespace Krikbuzz.API.WebSockets
{
    public class MatchWebSocketHandler
    {
        private readonly ConcurrentDictionary<int, List<WebSocket>>
            _connections = new();

        private readonly ConcurrentDictionary<WebSocket, SemaphoreSlim>
            _sendLocks = new();

        private readonly IServiceScopeFactory _scopeFactory;

        public MatchWebSocketHandler(IServiceScopeFactory scopeFactory)
        {
            _scopeFactory = scopeFactory;
        }

        public async Task HandleConnection(
            WebSocket socket,
            int matchId,
            int since)
        {
            var matchConnections = _connections.GetOrAdd(
                matchId,
                _ => new List<WebSocket>()
            );

            _sendLocks.TryAdd(socket, new SemaphoreSlim(1, 1));

            lock (matchConnections)
            {
                matchConnections.Add(socket);
            }

            try
            {
                // Send missed balls from the database.
                using (var scope = _scopeFactory.CreateScope())
                {
                    var context = scope.ServiceProvider
                        .GetRequiredService<ApplicationDbContext>();

                    var missedBalls = await context.Balls
                        .Where(b => b.MatchId == matchId &&
                                    b.SequenceNumber > since)
                        .OrderBy(b => b.SequenceNumber)
                        .ToListAsync();

                    foreach (var ball in missedBalls)
                    {
                        var eventData = new
                        {
                            type = "ball",
                            data = ball
                        };

                        var json = JsonSerializer.Serialize(eventData);

                        await SendToSocket(socket, json);
                    }
                }

                // Keep the connection open.
                var buffer = new byte[4096];

                while (socket.State == WebSocketState.Open)
                {
                    var result = await socket.ReceiveAsync(
                        new ArraySegment<byte>(buffer),
                        CancellationToken.None
                    );

                    if (result.MessageType == WebSocketMessageType.Close)
                    {
                        break;
                    }
                }
            }
            catch (WebSocketException)
            {
                // Client disconnected.
            }
            finally
            {
                lock (matchConnections)
                {
                    matchConnections.Remove(socket);
                }

                if (socket.State == WebSocketState.Open ||
                    socket.State == WebSocketState.CloseReceived)
                {
                    try
                    {
                        await socket.CloseAsync(
                            WebSocketCloseStatus.NormalClosure,
                            "Connection closed",
                            CancellationToken.None
                        );
                    }
                    catch
                    {
                        // Ignore disconnect errors.
                    }
                }

                if (_sendLocks.TryRemove(socket, out var sendLock))
                {
                    sendLock.Dispose();
                }
            }
        }

        public async Task BroadcastMessage(
            int matchId,
            string message)
        {
            if (!_connections.TryGetValue(
                matchId, out var matchConnections))
            {
                return;
            }

            List<WebSocket> sockets;

            lock (matchConnections)
            {
                sockets = matchConnections.ToList();
            }

            foreach (var socket in sockets)
            {
                if (socket.State != WebSocketState.Open)
                    continue;

                try
                {
                    await SendToSocket(socket, message);
                }
                catch
                {
                    // Ignore clients that disconnect during broadcasting.
                }
            }
        }

        private async Task SendToSocket(
            WebSocket socket,
            string message)
        {
            if (socket.State != WebSocketState.Open)
                return;

            var sendLock = _sendLocks.GetOrAdd(
                socket,
                _ => new SemaphoreSlim(1, 1)
            );

            await sendLock.WaitAsync();

            try
            {
                if (socket.State != WebSocketState.Open)
                    return;

                var bytes = Encoding.UTF8.GetBytes(message);

                await socket.SendAsync(
                    new ArraySegment<byte>(bytes),
                    WebSocketMessageType.Text,
                    true,
                    CancellationToken.None
                );
            }
            finally
            {
                sendLock.Release();
            }
        }
    }
}
