
using System.Net.Http;
using System.Net.Http.Json;
using System.Text.Json;

namespace Krikbuzz.API.Services
{
    public class GeminiService
    {
        private readonly HttpClient _httpClient;
        private readonly IConfiguration _configuration;

        public GeminiService(
            HttpClient httpClient,
            IConfiguration configuration)
        {
            _httpClient = httpClient;
            _configuration = configuration;
        }

        // Generate AI commentary or answers
        public async Task<string> GenerateCommentary(string prompt)
        {
            var apiKey = _configuration["Gemini:ApiKey"];

            if (string.IsNullOrWhiteSpace(apiKey) ||
                apiKey == "YOUR_API_KEY")
            {
                throw new InvalidOperationException(
                    "Valid Gemini API key is missing.");
            }

            var url =
                $"https://generativelanguage.googleapis.com/v1beta/models/gemini-3.5-flash-lite:generateContent?key={apiKey}";

            var requestBody = new
            {
                contents = new[]
                {
                    new
                    {
                        parts = new[]
                        {
                            new { text = prompt }
                        }
                    }
                }
            };

            var response = await _httpClient.PostAsJsonAsync(
                url,
                requestBody
            );

            var responseText =
                await response.Content.ReadAsStringAsync();

            if (!response.IsSuccessStatusCode)
            {
                throw new Exception(
                    $"Gemini API error: {responseText}");
            }

            using var document =
                JsonDocument.Parse(responseText);

            return document.RootElement
                .GetProperty("candidates")[0]
                .GetProperty("content")
                .GetProperty("parts")[0]
                .GetProperty("text")
                .GetString() ?? "No commentary generated.";
        }

        // AI-powered chat moderation
        public async Task<bool> IsMessageAllowed(string message)
        {
            var prompt = $@"
You are a chat moderation assistant.

Check the following cricket chat message.

Allow normal conversations, cricket discussions,
friendly jokes and respectful opinions.

Block messages containing:
- Hate speech
- Threats
- Harassment
- Abusive or sexually explicit language

Message: {message}

Reply with only ALLOW or BLOCK.
";

            var result = await GenerateCommentary(prompt);

            return result.Trim().Equals(
                "ALLOW",
                StringComparison.OrdinalIgnoreCase
            );
        }
    }
}
