
import { useState, useEffect, useRef } from 'react';
import axios from 'axios';
import { useNavigate } from 'react-router-dom';
import {
    Trophy,
    ArrowLeft,
    LogOut,
    RefreshCw,
    CalendarDays,
    Radio,
    PlusCircle,
    Play,
    Loader2
} from 'lucide-react';
import './Matches.css';

const API_BASE_URL = (
    import.meta.env.VITE_API_URL || 'https://localhost:7222'
).replace(/\/$/, '');

const API_URL = `${API_BASE_URL}/api/matches`;

const WS_URL = (
    import.meta.env.VITE_WS_URL || 'wss://localhost:7222/ws'
).replace(/\/$/, '');

function Matches() {
    const navigate = useNavigate();

    const [matches, setMatches] = useState([]);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState('');
    const [actionMessage, setActionMessage] = useState('');

    const [teamA, setTeamA] = useState('');
    const [teamB, setTeamB] = useState('');
    const [creating, setCreating] = useState(false);
    const [startingMatchId, setStartingMatchId] = useState(null);

    const matchesRef = useRef(matches);
    matchesRef.current = matches;

    const getToken = () => sessionStorage.getItem('token');

    const fetchMatches = async () => {
        try {
            setLoading(true);
            setError('');

            const token = getToken();

            if (!token) {
                navigate('/login');
                return;
            }

            const response = await axios.get(API_URL, {
                headers: {
                    Authorization: `Bearer ${token}`
                }
            });

            setMatches(
                Array.isArray(response.data)
                    ? response.data
                    : []
            );

        } catch (err) {
            console.error('Matches error:', err);

            setError(
                err.response?.data?.message ||
                'Unable to load matches. Please try again.'
            );
        } finally {
            setLoading(false);
        }
    };

    useEffect(() => {
        fetchMatches();
    }, []);

    // Create a new match.
    const handleCreateMatch = async (event) => {
        event.preventDefault();

        if (!teamA.trim() || !teamB.trim()) {
            setError('Please enter both team names.');
            return;
        }

        if (teamA.trim().toLowerCase() === teamB.trim().toLowerCase()) {
            setError('Please select two different teams.');
            return;
        }

        try {
            setCreating(true);
            setError('');
            setActionMessage('');

            const token = getToken();

            if (!token) {
                navigate('/login');
                return;
            }

            const newMatch = {
                teamA: teamA.trim(),
                teamB: teamB.trim(),
                teamARuns: 0,
                teamAWickets: 0,
                teamBRuns: 0,
                teamBWickets: 0,
                currentInnings: 1,
                status: 'Upcoming',
                winner: '',
                result: '',
                matchDate: new Date().toISOString()
            };

            const response = await axios.post(
                API_URL,
                newMatch,
                {
                    headers: {
                        Authorization: `Bearer ${token}`
                    }
                }
            );

            setTeamA('');
            setTeamB('');

            setActionMessage(
                response.data?.message ||
                'Match created successfully!'
            );

            await fetchMatches();

        } catch (err) {
            console.error('Create match error:', err);

            setError(
                err.response?.data?.message ||
                'Unable to create match. Please try again.'
            );
        } finally {
            setCreating(false);
        }
    };

    // Start an upcoming match.
    const handleStartMatch = async (match) => {
        if (
            !window.confirm(
                `Start ${match.teamA} vs ${match.teamB}?`
            )
        ) {
            return;
        }

        try {
            setStartingMatchId(match.id);
            setError('');
            setActionMessage('');

            const token = getToken();

            if (!token) {
                navigate('/login');
                return;
            }

            const response = await axios.put(
                `${API_URL}/${match.id}/start`,
                {},
                {
                    headers: {
                        Authorization: `Bearer ${token}`
                    }
                }
            );

            setActionMessage(
                response.data?.message ||
                'Match started successfully!'
            );

            // Refreshing reloads the live match list and
            // activates its WebSocket connection.
            await fetchMatches();

        } catch (err) {
            console.error('Start match error:', err);

            setError(
                err.response?.data?.message ||
                'Unable to start match. Please try again.'
            );
        } finally {
            setStartingMatchId(null);
        }
    };

    // Connect to all live matches.
    useEffect(() => {
        if (loading || matchesRef.current.length === 0) {
            return;
        }

        let cancelled = false;

        const sockets = [];
        const reconnectTimers = [];

        const connectToLiveMatch = async (match) => {
            const matchId = match.id;

            try {
                const token = getToken();

                if (!token || cancelled) return;

                const response = await axios.get(
                    `${API_URL}/${matchId}/balls`,
                    {
                        headers: {
                            Authorization: `Bearer ${token}`
                        }
                    }
                );

                if (cancelled) return;

                const existingBalls = Array.isArray(response.data)
                    ? response.data
                    : response.data?.balls || [];

                const seenBalls = new Set(
                    existingBalls.map(ball => {
                        const innings = ball.innings ?? ball.Innings ?? 1;
                        const sequence =
                            ball.sequenceNumber ?? ball.SequenceNumber;

                        return `${innings}-${sequence}`;
                    })
                );

                const connect = () => {
                    if (cancelled) return;

                    const socket = new WebSocket(
                        `${WS_URL}?matchId=${matchId}&since=0`
                    );

                    sockets.push(socket);

                    socket.onopen = () => {
                        console.log(
                            `Live connection established for match ${matchId}`
                        );
                    };

                    socket.onmessage = (event) => {
                        try {
                            const message = JSON.parse(event.data);

                            if (
                                message.type &&
                                message.type !== 'ball'
                            ) {
                                return;
                            }

                            const ball = message.data || message;

                            const innings =
                                ball.innings ?? ball.Innings ?? 1;

                            const sequence =
                                ball.sequenceNumber ??
                                ball.SequenceNumber;

                            if (sequence == null) return;

                            const ballKey = `${innings}-${sequence}`;

                            if (seenBalls.has(ballKey)) return;

                            seenBalls.add(ballKey);

                            const runs = Number(
                                ball.runs ?? ball.Runs ?? 0
                            );

                            const isWicket =
                                ball.isWicket ?? ball.IsWicket ?? false;

                            setMatches(previousMatches =>
                                previousMatches.map(currentMatch => {
                                    if (
                                        String(currentMatch.id) !==
                                        String(matchId)
                                    ) {
                                        return currentMatch;
                                    }

                                    if (Number(innings) === 1) {
                                        return {
                                            ...currentMatch,
                                            teamARuns:
                                                (currentMatch.teamARuns ?? 0) +
                                                runs,
                                            teamAWickets:
                                                (currentMatch.teamAWickets ?? 0) +
                                                (isWicket ? 1 : 0)
                                        };
                                    }

                                    return {
                                        ...currentMatch,
                                        teamBRuns:
                                            (currentMatch.teamBRuns ?? 0) +
                                            runs,
                                        teamBWickets:
                                            (currentMatch.teamBWickets ?? 0) +
                                            (isWicket ? 1 : 0)
                                    };
                                })
                            );

                        } catch (err) {
                            console.error(
                                'WebSocket message error:',
                                err
                            );
                        }
                    };

                    socket.onerror = (err) => {
                        console.error(
                            `WebSocket error for match ${matchId}:`,
                            err
                        );

                        socket.close();
                    };

                    socket.onclose = () => {
                        if (cancelled) return;

                        const timer = setTimeout(connect, 2000);
                        reconnectTimers.push(timer);
                    };
                };

                connect();

            } catch (err) {
                console.error(
                    `Unable to connect to match ${matchId}:`,
                    err
                );
            }
        };

        const liveMatches = matchesRef.current.filter(
            match =>
                String(match.status).toLowerCase() === 'live'
        );

        liveMatches.forEach(match => {
            connectToLiveMatch(match);
        });

        return () => {
            cancelled = true;

            reconnectTimers.forEach(clearTimeout);

            sockets.forEach(socket => {
                if (
                    socket.readyState === WebSocket.OPEN ||
                    socket.readyState === WebSocket.CONNECTING
                ) {
                    socket.close();
                }
            });
        };

    }, [loading]);

    const handleLogout = () => {
        sessionStorage.removeItem('token');
        sessionStorage.removeItem('user');
        navigate('/login');
    };

    const getStatus = (status) => status || 'Upcoming';

    const upcomingMatches = matches.filter(
        match =>
            String(match.status).toLowerCase() === 'upcoming'
    );

    return (
        <div className="matches-page">

            <nav className="matches-navbar">

                <div className="matches-brand">
                    🏏 KRIK<span>BUZZ</span>
                </div>

                <div className="matches-actions">

                    <button onClick={() => navigate('/')}>
                        <ArrowLeft size={17} />
                        Home
                    </button>

                    <button
                        onClick={fetchMatches}
                        disabled={loading}
                    >
                        <RefreshCw size={17} />
                        Refresh
                    </button>

                    <button onClick={handleLogout}>
                        <LogOut size={17} />
                        Logout
                    </button>

                </div>

            </nav>

            <main className="matches-container">

                <div className="matches-heading">

                    <div>
                        <span>CRICKET CENTER</span>

                        <h1>Cricket Matches</h1>

                        <p>
                            Create matches and follow live cricket action.
                        </p>
                    </div>

                    <div className="matches-heading-icon">
                        <Trophy size={35} />
                    </div>

                </div>

                {/* Statistics */}

                <div className="matches-stats">

                    <div className="matches-stat-card">
                        <span>Total Matches</span>
                        <h2>{matches.length}</h2>
                    </div>

                    <div className="matches-stat-card">
                        <span>Live Matches</span>
                        <h2>
                            {
                                matches.filter(m =>
                                    String(m.status).toLowerCase() === 'live'
                                ).length
                            }
                        </h2>
                    </div>

                    <div className="matches-stat-card">
                        <span>Completed Matches</span>
                        <h2>
                            {
                                matches.filter(m =>
                                    String(m.status).toLowerCase() === 'completed'
                                ).length
                            }
                        </h2>
                    </div>

                </div>

                {/* Create Match */}

                <section className="create-match-section">

                    <div className="create-match-heading">
                        <div>
                            <span>MATCH MANAGEMENT</span>
                            <h2>Create New Match</h2>
                            <p>
                                Add two teams to your cricket center.
                            </p>
                        </div>

                        <div className="create-match-icon">
                            <PlusCircle size={28} />
                        </div>
                    </div>

                    <form
                        className="create-match-form"
                        onSubmit={handleCreateMatch}
                    >

                        <div className="create-match-fields">

                            <div className="create-match-field">
                                <label htmlFor="teamA">Team A</label>

                                <input
                                    id="teamA"
                                    type="text"
                                    placeholder="Enter first team name"
                                    value={teamA}
                                    onChange={e => setTeamA(e.target.value)}
                                    maxLength={100}
                                    required
                                />
                            </div>

                            <div className="create-match-vs">
                                VS
                            </div>

                            <div className="create-match-field">
                                <label htmlFor="teamB">Team B</label>

                                <input
                                    id="teamB"
                                    type="text"
                                    placeholder="Enter second team name"
                                    value={teamB}
                                    onChange={e => setTeamB(e.target.value)}
                                    maxLength={100}
                                    required
                                />
                            </div>

                        </div>

                        <div className="create-match-bottom">
                            <p>
                                <CalendarDays size={15} />
                                New matches start as Upcoming.
                                Simulator currently supports 20 overs per innings.
                            </p>

                            <button
                                type="submit"
                                disabled={creating}
                            >
                                {creating ? (
                                    <>
                                        <Loader2 size={17} className="spin" />
                                        Creating...
                                    </>
                                ) : (
                                    <>
                                        <PlusCircle size={17} />
                                        Create Match
                                    </>
                                )}
                            </button>
                        </div>

                    </form>

                </section>

                {actionMessage && (
                    <div className="matches-success">
                        {actionMessage}
                    </div>
                )}

                {error && (
                    <div className="matches-message matches-error">
                        {error}
                    </div>
                )}

                {/* Upcoming Matches */}

                <div className="matches-section-title">
                    <h2>Upcoming Matches</h2>
                    <span>
                        <CalendarDays size={16} />
                        {upcomingMatches.length} upcoming
                    </span>
                </div>

                {!loading && upcomingMatches.length === 0 && (
                    <div className="matches-message">
                        No upcoming matches. Create a new match above.
                    </div>
                )}

                <div className="matches-grid">

                    {upcomingMatches.map(match => (
                        <div className="match-card" key={match.id}>

                            <div className="match-card-header">
                                <span>CRICKET MATCH</span>
                                <span className="match-status upcoming-status">
                                    Upcoming
                                </span>
                            </div>

                            <div className="match-teams">

                                <div className="match-team">
                                    <div className="team-icon">🏏</div>
                                    <h3>{match.teamA}</h3>
                                    <strong>0/0</strong>
                                </div>

                                <span className="match-vs">VS</span>

                                <div className="match-team">
                                    <div className="team-icon">🏏</div>
                                    <h3>{match.teamB}</h3>
                                    <strong>0/0</strong>
                                </div>

                            </div>

                            <div className="match-management-actions">

                                <span>Match #{match.id}</span>

                                <button
                                    onClick={() => handleStartMatch(match)}
                                    disabled={startingMatchId === match.id}
                                >
                                    {startingMatchId === match.id ? (
                                        <>
                                            <Loader2 size={16} className="spin" />
                                            Starting...
                                        </>
                                    ) : (
                                        <>
                                            <Play size={16} />
                                            Start Match
                                        </>
                                    )}
                                </button>

                            </div>

                        </div>
                    ))}

                </div>

                {/* All Other Matches */}

                <div className="matches-section-title all-matches-title">
                    <h2>All Matches</h2>
                    <span>
                        <CalendarDays size={16} />
                        Match Center
                    </span>
                </div>

                {loading && (
                    <div className="matches-message">
                        Loading matches...
                    </div>
                )}

                {!loading && !error && matches.length === 0 && (
                    <div className="matches-message">
                        No matches available.
                    </div>
                )}

                {!loading && (
                    <div className="matches-grid">

                        {matches
                            .filter(match =>
                                String(match.status).toLowerCase() !== 'upcoming'
                            )
                            .map(match => {

                                const isLive =
                                    String(match.status).toLowerCase() === 'live';

                                return (
                                    <div
                                        className="match-card"
                                        key={match.id}
                                    >

                                        <div className="match-card-header">
                                            <span>CRICKET MATCH</span>

                                            <span className={`match-status ${isLive ? 'live-status' : 'completed-status'
                                                }`}>
                                                {isLive && (
                                                    <Radio
                                                        size={14}
                                                        style={{
                                                            marginRight: 5,
                                                            verticalAlign: 'middle'
                                                        }}
                                                    />
                                                )}
                                                {getStatus(match.status)}
                                            </span>
                                        </div>

                                        <div className="match-teams">

                                            <div className="match-team">
                                                <div className="team-icon">🏏</div>
                                                <h3>{match.teamA}</h3>
                                                <strong>
                                                    {match.teamARuns ?? 0}/
                                                    {match.teamAWickets ?? 0}
                                                </strong>
                                            </div>

                                            <span className="match-vs">VS</span>

                                            <div className="match-team">
                                                <div className="team-icon">🏏</div>
                                                <h3>{match.teamB}</h3>
                                                <strong>
                                                    {match.teamBRuns ?? 0}/
                                                    {match.teamBWickets ?? 0}
                                                </strong>
                                            </div>

                                        </div>

                                        <div className="match-card-footer">
                                            <span>Match #{match.id}</span>

                                            <button
                                                onClick={() =>
                                                    navigate(`/matches/${match.id}`)
                                                }
                                            >
                                                View Details →
                                            </button>
                                        </div>

                                    </div>
                                );
                            })}

                    </div>
                )}

            </main>

        </div>
    );
}

export default Matches;
