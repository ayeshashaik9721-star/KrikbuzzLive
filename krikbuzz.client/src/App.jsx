
import { useNavigate, Routes, Route } from 'react-router-dom';

import Login from './Login';
import Signup from './Signup';
import Matches from './Matches';
import MatchDetails from './MatchDetails';

import './App.css';

function HomePage() {
    const navigate = useNavigate();

    return (
        <div className="app">

            <nav className="navbar">

                <div className="brand">
                    🏏 KRIK<span>BUZZ</span>
                </div>

                <div className="nav-links">
                    <a href="#home">Home</a>
                    <a href="#matches">Matches</a>
                    <a href="#features">Features</a>
                    <a href="#about">About</a>
                </div>

                <button
                    className="login-button"
                    onClick={() => navigate('/login')}
                >
                    Login
                </button>

            </nav>

            <section className="hero" id="home">

                <div className="hero-content">

                    <span className="hero-label">
                        WELCOME TO KRIKBUZZ LIVE
                    </span>

                    <h1>
                        Every Ball.
                        <br />
                        Every Run.
                        <br />
                        <span>Every Moment.</span>
                    </h1>

                    <p>
                        Experience cricket like never before.
                        Follow live scores, match updates,
                        player statistics and exciting cricket moments.
                    </p>

                    <div className="hero-buttons">

                        <a href="#matches" className="primary-button">
                            Explore Matches →
                        </a>

                        <a href="#features" className="secondary-button">
                            Discover More
                        </a>

                    </div>

                </div>

                <div className="hero-visual">

                    <div className="hero-circle">
                        🏏
                    </div>

                    <div className="floating-card">
                        <span>🏆</span>

                        <div>
                            <strong>Cricket Live</strong>
                            <p>Every moment matters</p>
                        </div>
                    </div>

                </div>

            </section>

            <section className="features" id="features">

                <div className="section-heading">
                    <span>OUR FEATURES</span>
                    <h2>Everything Cricket in One Place</h2>
                    <p>
                        Your complete destination for cricket action.
                    </p>
                </div>

                <div className="feature-grid">

                    <div className="feature-card">
                        <div className="feature-icon">📡</div>
                        <h3>Live Scores</h3>
                        <p>Follow match scores and live cricket updates.</p>
                    </div>

                    <div className="feature-card">
                        <div className="feature-icon">🏆</div>
                        <h3>Match Results</h3>
                        <p>Explore completed matches and scorecards.</p>
                    </div>

                    <div className="feature-card">
                        <div className="feature-icon">👤</div>
                        <h3>Player Statistics</h3>
                        <p>Discover player performances and statistics.</p>
                    </div>

                    <div className="feature-card">
                        <div className="feature-icon">💬</div>
                        <h3>Fan Community</h3>
                        <p>Share your thoughts about every match.</p>
                    </div>

                </div>

            </section>

            <section className="matches-preview" id="matches">

                <div className="section-heading">
                    <span>CRICKET CENTER</span>
                    <h2>Featured Matches</h2>
                    <p>Stay connected with your favourite teams.</p>
                </div>

                <div className="preview-card">

                    <div className="preview-header">
                        <span>INTERNATIONAL CRICKET</span>
                        <span className="completed-badge">COMPLETED</span>
                    </div>

                    <div className="preview-teams">
                        <div>
                            <h3>🇮🇳 India</h3>
                            <strong>209/10</strong>
                        </div>

                        <span className="versus">VS</span>

                        <div>
                            <h3>🇦🇺 Australia</h3>
                            <strong>210/9</strong>
                        </div>
                    </div>

                    <p className="preview-result">
                        Australia won by 1 wicket
                    </p>

                </div>

                <div className="explore-matches">
                    <button onClick={() => navigate('/matches')}>
                        View All Matches →
                    </button>
                </div>

            </section>

            <footer id="about">
                <div className="brand">
                    🏏 KRIK<span>BUZZ</span>
                </div>

                <p>Experience cricket like never before.</p>

                <span>© 2026 Krikbuzz Live. All rights reserved.</span>
            </footer>

        </div>
    );
}

function App() {
    return (
        <Routes>

            <Route path="/" element={<HomePage />} />

            <Route path="/login" element={<Login />} />

            <Route path="/signup" element={<Signup />} />

            <Route path="/matches" element={<Matches />} />

            <Route
                path="/matches/:id"
                element={<MatchDetails />}
            />

        </Routes>
    );
}

export default App;
