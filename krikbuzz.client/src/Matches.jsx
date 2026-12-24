
import { useState, useEffect, useRef } from 'react';
import axios from 'axios';
import { useNavigate } from 'react-router-dom';
import {
    Trophy,
    ArrowLeft,
    LogOut,
    RefreshCw,
    CalendarDays,
    Radio
} from 'lucide-react';
import './Matches.css';

const API_URL = 'https://localhost:7222/api/matches';
const WS_URL = 'wss://localhost:7222/ws';

function Matches() {
    const navigate = useNavigate();

    const [matches, setMatches] = useState([]);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState('');

    const matchesRef = useRef(matches);

    // Keep the latest match data available to WebSocket callbacks.
    matchesRef.current = matches;

    const fetchMatches = async () => {
        try {
            setLoading(true);
            setError('');

            const token = sessionStorage.getItem('token');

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

    // Connect to the WebSocket for every live match.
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
                const token = sessionStorage.getItem('token');

                if (!token || cancelled) return;

                // Load existing balls so replayed messages
                // do not get added to the score twice.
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

                            // Support both current backend formats:
                            // { type: "ball", data: {...} }
                            // and a directly serialized Ball object.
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

                            // Prevent duplicate replay/live messages.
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

                        console.log(
                            `Reconnecting to match ${matchId}...`
                        );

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

            reconnectTimers.forEach(timer => {
                clearTimeout(timer);
            });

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

    const getStatus = (status) => {
        return status || 'Upcoming';
    };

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
                            Follow your favourite cricket matches.
                        </p>
                    </div>

                    <div className="matches-heading-icon">
                        <Trophy size={35} />
                    </div>

                </div>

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

                <div className="matches-section-title">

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

                {!loading && error && (
                    <div className="matches-message matches-error">
                        {error}
                    </div>
                )}

                {!loading && !error && matches.length === 0 && (
                    <div className="matches-message">
                        No matches available.
                    </div>
                )}

                {!loading && !error && (
                    <div className="matches-grid">

                        {matches.map(match => {

                            const isLive =
                                String(match.status).toLowerCase() === 'live';

                            return (
                                <div
                                    className="match-card"
                                    key={match.id}
                                >

                                    <div className="match-card-header">

                                        <span>CRICKET MATCH</span>

                                        <span className="match-status">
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

                                            <div className="team-icon">
                                                🏏
                                            </div>

                                            <h3>{match.teamA}</h3>

                                            <strong>
                                                {match.teamARuns ?? 0}/
                                                {match.teamAWickets ?? 0}
                                            </strong>

                                        </div>

                                        <span className="match-vs">
                                            VS
                                        </span>

                                        <div className="match-team">

                                            <div className="team-icon">
                                                🏏
                                            </div>

                                            <h3>{match.teamB}</h3>

                                            <strong>
                                                {match.teamBRuns ?? 0}/
                                                {match.teamBWickets ?? 0}
                                            </strong>

                                        </div>

                                    </div>

                                    <div className="match-card-footer">

                                        <span>
                                            Match #{match.id}
                                        </span>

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
