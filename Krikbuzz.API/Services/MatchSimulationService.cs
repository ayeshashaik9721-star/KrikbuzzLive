
using Krikbuzz.API.Data;
using Krikbuzz.API.Models;
using Krikbuzz.API.WebSockets;
using Microsoft.EntityFrameworkCore;
using System.Text.Json;

namespace Krikbuzz.API.Services
{
    public class MatchSimulationService : BackgroundService
    {
        private readonly IServiceScopeFactory _scopeFactory;
        private readonly MatchWebSocketHandler _webSocketHandler;

        // Fans get 15 seconds to predict the next over.
        private const int PredictionWindowSeconds = 15;

        public MatchSimulationService(
            IServiceScopeFactory scopeFactory,
            MatchWebSocketHandler webSocketHandler)
        {
            _scopeFactory = scopeFactory;
            _webSocketHandler = webSocketHandler;
        }

        protected override async Task ExecuteAsync(
            CancellationToken stoppingToken)
        {
            while (!stoppingToken.IsCancellationRequested)
            {
                try
                {
                    using var scope = _scopeFactory.CreateScope();

                    var context = scope.ServiceProvider
                        .GetRequiredService<ApplicationDbContext>();

                    var matches = await context.Matches
                        .Where(m => m.Status == "Live")
                        .ToListAsync(stoppingToken);

                    foreach (var match in matches)
                    {
                        await SimulateBall(
                            context, match, stoppingToken);
                    }
                }
                catch (OperationCanceledException)
                    when (stoppingToken.IsCancellationRequested)
                {
                    break;
                }
                catch (Exception ex)
                {
                    Console.WriteLine(
                        $"Match simulation error: {ex.Message}");
                }

                await Task.Delay(3000, stoppingToken);
            }
        }

        private async Task SimulateBall(
            ApplicationDbContext context,
            Match match,
            CancellationToken cancellationToken)
        {
            int innings = match.CurrentInnings;

            var lastBall = await context.Balls
                .Where(b => b.MatchId == match.Id &&
                            b.Innings == innings)
                .OrderByDescending(b => b.SequenceNumber)
                .FirstOrDefaultAsync(cancellationToken);

            int lastSequence = lastBall?.SequenceNumber ?? 0;

            int currentWickets = innings == 1
                ? match.TeamAWickets
                : match.TeamBWickets;

            // Switch innings or finish the match.
            if (lastSequence >= 120 || currentWickets >= 10)
            {
                if (innings == 1)
                {
                    match.CurrentInnings = 2;
                }
                else
                {
                    FinishMatch(match);
                }

                await context.SaveChangesAsync(cancellationToken);
                return;
            }

            // Give fans time to predict the next over.
            // Ball.OverNumber is zero-based.
            if (lastSequence > 0 && lastSequence % 6 == 0)
            {
                var secondsSinceLastBall =
                    (DateTime.UtcNow - lastBall!.CreatedAt).TotalSeconds;

                if (secondsSinceLastBall < PredictionWindowSeconds)
                {
                    return;
                }
            }

            string battingTeam = innings == 1
                ? match.TeamA
                : match.TeamB;

            string bowlingTeam = innings == 1
                ? match.TeamB
                : match.TeamA;

            var batsmen = await context.Players
                .Where(p => p.Team == battingTeam &&
                            p.Role != "Bowler")
                .ToListAsync(cancellationToken);

            var bowlers = await context.Players
                .Where(p => p.Team == bowlingTeam &&
                            p.Role != "Batsman")
                .ToListAsync(cancellationToken);

            string batsman = batsmen.Count > 0
                ? batsmen[Random.Shared.Next(batsmen.Count)].Name
                : $"{battingTeam} Batsman";

            string bowler = bowlers.Count > 0
                ? bowlers[Random.Shared.Next(bowlers.Count)].Name
                : $"{bowlingTeam} Bowler";

            int sequenceNumber = lastSequence + 1;
            int overNumber = lastSequence / 6;
            int ballNumber = (lastSequence % 6) + 1;

            int runs = Random.Shared.Next(0, 7);
            bool isWicket = Random.Shared.Next(1, 11) == 1;

            if (isWicket)
                runs = 0;

            var ball = new Ball
            {
                MatchId = match.Id,
                SequenceNumber = sequenceNumber,
                Innings = innings,
                OverNumber = overNumber,
                BallNumber = ballNumber,
                Batsman = batsman,
                Bowler = bowler,
                Runs = runs,
                IsWicket = isWicket,
                Commentary = isWicket
                    ? $"WICKET! {batsman} is out!"
                    : $"{batsman} scored {runs} run(s) against {bowler}.",
                CreatedAt = DateTime.UtcNow
            };

            context.Balls.Add(ball);

            if (innings == 1)
            {
                match.TeamARuns += runs;

                if (isWicket)
                    match.TeamAWickets++;
            }
            else
            {
                match.TeamBRuns += runs;

                if (isWicket)
                    match.TeamBWickets++;
            }

            await context.SaveChangesAsync(cancellationToken);

            // Broadcast the ball immediately.
            var ballMessage = JsonSerializer.Serialize(new
            {
                type = "ball",
                data = ball
            });

            await _webSocketHandler.BroadcastMessage(
                match.Id, ballMessage);

            // Score predictions after six legal deliveries.
            if (ballNumber == 6)
            {
                await ScorePredictions(
                    context,
                    match.Id,
                    innings,
                    overNumber + 1,
                    overNumber,
                    cancellationToken);
            }

            // Check innings and match completion.
            if (innings == 1)
            {
                if (match.TeamAWickets >= 10 ||
                    sequenceNumber >= 120)
                {
                    match.CurrentInnings = 2;
                }
            }
            else
            {
                if (match.TeamBRuns > match.TeamARuns)
                {
                    match.Status = "Completed";
                    match.Winner = match.TeamB;

                    int wicketsRemaining =
                        10 - match.TeamBWickets;

                    match.Result =
                        $"{match.TeamB} won by {wicketsRemaining} wickets.";
                }
                else if (match.TeamBWickets >= 10 ||
                         sequenceNumber >= 120)
                {
                    FinishMatch(match);
                }
            }

            await context.SaveChangesAsync(cancellationToken);
        }

        private async Task ScorePredictions(
            ApplicationDbContext context,
            int matchId,
            int innings,
            int predictionOverNumber,
            int ballOverNumber,
            CancellationToken cancellationToken)
        {
            int actualRuns = await context.Balls
                .Where(b => b.MatchId == matchId &&
                            b.Innings == innings &&
                            b.OverNumber == ballOverNumber)
                .SumAsync(b => b.Runs, cancellationToken);

            string actualBucket = GetBucket(actualRuns);

            var predictions = await context.Predictions
                .Where(p => p.MatchId == matchId &&
                            p.Innings == innings &&
                            p.OverNumber == predictionOverNumber)
                .ToListAsync(cancellationToken);

            foreach (var prediction in predictions)
            {
                prediction.ActualRuns = actualRuns;

                int predictedIndex = GetBucketIndex(prediction.Bucket);
                int actualIndex = GetBucketIndex(actualBucket);

                if (predictedIndex == actualIndex)
                {
                    prediction.Points = 10;
                }
                else if (Math.Abs(predictedIndex - actualIndex) == 1)
                {
                    prediction.Points = 3;
                }
                else
                {
                    prediction.Points = 0;
                }
            }

            await context.SaveChangesAsync(cancellationToken);

            // Build leaderboard for this match only.
            var leaderboard = await context.Predictions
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
                .ToListAsync(cancellationToken);

            var leaderboardMessage =
                JsonSerializer.Serialize(new
                {
                    type = "leaderboard",
                    data = leaderboard
                });

            await _webSocketHandler.BroadcastMessage(
                matchId, leaderboardMessage);

            Console.WriteLine(
                $"Match {matchId}, innings {innings}, over {predictionOverNumber}: " +
                $"{actualRuns} runs ({actualBucket}). Predictions scored.");
        }

        private string GetBucket(int runs)
        {
            if (runs <= 5)
                return "0-5";

            if (runs <= 10)
                return "6-10";

            return "11+";
        }

        private int GetBucketIndex(string bucket)
        {
            return bucket switch
            {
                "0-5" => 0,
                "6-10" => 1,
                "11+" => 2,
                _ => -1
            };
        }

        private void FinishMatch(Match match)
        {
            match.Status = "Completed";

            if (match.TeamARuns > match.TeamBRuns)
            {
                match.Winner = match.TeamA;

                int difference =
                    match.TeamARuns - match.TeamBRuns;

                match.Result =
                    $"{match.TeamA} won by {difference} runs.";
            }
            else if (match.TeamBRuns > match.TeamARuns)
            {
                match.Winner = match.TeamB;

                int wicketsRemaining =
                    10 - match.TeamBWickets;

                match.Result =
                    $"{match.TeamB} won by {wicketsRemaining} wickets.";
            }
            else
            {
                match.Winner = "Tie";
                match.Result = "The match ended in a tie.";
            }
        }
    }
}
