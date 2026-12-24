\# Krikbuzz Live – System Architecture



\## 1. Overview



Krikbuzz Live is a full-stack cricket match centre that provides live match updates, ball-by-ball information, predictions, fan chat, leaderboards, and AI-powered match assistance.



The application uses a React frontend, an ASP.NET Core Web API backend, SQLite for persistent storage, and WebSockets for real-time communication.



\## 2. Architecture Components



\### Frontend – React



The frontend is developed using React and JavaScript.



Responsibilities:

\- User registration and login.

\- Displaying available cricket matches.

\- Showing live scores and ball-by-ball updates.

\- Submitting match predictions.

\- Displaying leaderboard information.

\- Supporting fan chat.

\- Providing an AI match assistant interface.



\### Backend – ASP.NET Core Web API



The backend handles application logic and exposes REST API endpoints.



Main responsibilities:

\- User authentication using JWT.

\- Match and ball data management.

\- Prediction processing and scoring.

\- Fan chat management.

\- Leaderboard data.

\- AI-powered question answering.

\- Match simulation.



\### Database – SQLite



SQLite is used with Entity Framework Core.



The database stores:

\- Users

\- Matches

\- Ball records

\- Predictions

\- Chat messages

\- Player information



\### Real-Time Communication – WebSockets



WebSockets provide a persistent connection between the backend and frontend.



The backend broadcasts live match updates to connected clients when new ball information becomes available.



\### AI Integration – Google Gemini



The Gemini API is integrated through a backend service.



It supports AI-powered match assistance and responses to user questions.



\## 3. Match Simulation



A background match simulation service generates match events for the demo experience.



The generated ball information is processed by the backend and made available to connected clients through WebSocket communication.



\## 4. Application Flow



1\. A user opens the React application.

2\. The user registers or logs in.

3\. The frontend communicates with the ASP.NET Core API.

4\. The backend validates requests and accesses the database.

5\. Match information is returned to the frontend.

6\. WebSockets deliver live match updates.

7\. Users can submit predictions and chat messages.

8\. The AI service handles match-related questions.



\## 5. Technology Stack



| Layer | Technology |

|---|---|

| Frontend | React, JavaScript, HTML, CSS |

| Backend | ASP.NET Core Web API, C# |

| Database | SQLite |

| ORM | Entity Framework Core |

| Authentication | JWT |

| Real-time communication | WebSockets |

| AI | Google Gemini API |



\## 6. Project Structure



\- `Krikbuzz.API/` – Backend application.

\- `krikbuzz.client/` – React frontend.

\- `KrikbuzzLive.slnx` – Visual Studio solution.

\- `README.md` – Project documentation.



\## 7. Security and Configuration



Sensitive configuration values, including JWT signing keys and Gemini API keys, should be provided through environment variables or secure deployment configuration.



Secrets and local database files should not be committed to the public repository.

