# Krikbuzz Live 🏏

Krikbuzz Live is a real-time cricket match centre with AI-powered features, built using React and ASP.NET Core.

## Features

- User registration and login with JWT authentication.
- Live cricket match scoreboard.
- Real-time ball-by-ball updates using WebSockets.
- Ball-by-ball match feed.
- Over-based run predictions.
- Fan leaderboard and points system.
- Live fan chat.
- AI-powered match assistant using Gemini.
- Automated cricket match simulation.
- Persistent data storage using SQLite and Entity Framework Core.

## Technology Stack

**Frontend**
- React
- JavaScript
- HTML
- CSS
- Axios
- Vite

**Backend**
- ASP.NET Core Web API
- C#
- Entity Framework Core
- SQLite
- JWT Authentication
- WebSockets

**AI**
- Google Gemini API

## Project Structure

- `Krikbuzz.API` – Backend Web API and business logic.
- `krikbuzz.client` – React frontend application.
- `KrikbuzzLive.slnx` – Visual Studio solution.

## Running Locally

### Backend

1. Open `KrikbuzzLive.slnx` in Visual Studio.
2. Configure the required JWT and Gemini API settings.
3. Run the `Krikbuzz.API` project.

### Frontend

1. Open a terminal inside `krikbuzz.client`.
2. Install dependencies:

   `npm install`

3. Start the frontend:

   `npm run dev`

## Configuration

Configure sensitive values such as the JWT signing key and Gemini API key using environment variables or local configuration. Do not commit secrets to GitHub.

## Author

Developed as a Full Stack Developer hackathon project.