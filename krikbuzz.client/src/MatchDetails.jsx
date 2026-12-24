
import { useEffect, useState, useRef, useCallback } from 'react';
import axios from 'axios';
import { useNavigate, useParams } from 'react-router-dom';
import {
    ArrowLeft, LogOut, RefreshCw, Trophy, Activity, Target,
    Users, Bot, Send, MessageCircle, Radio
} from 'lucide-react';
import './MatchDetails.css';

const API_BASE_URL = (
    import.meta.env.VITE_API_URL || 'https://localhost:7222'
).replace(/\/$/, '');

const API_URL = `${API_BASE_URL}/api/matches`;

const WS_URL = (
    import.meta.env.VITE_WS_URL || 'wss://localhost:7222/ws'
).replace(/\/$/, '');

function MatchDetails() {
    const { id } = useParams();
    const navigate = useNavigate();

    const [match, setMatch] = useState(null);
    const [statistics, setStatistics] = useState(null);
    const [playerStats, setPlayerStats] = useState(null);
    const [balls, setBalls] = useState([]);

    const [loading, setLoading] = useState(true);
    const [error, setError] = useState('');
    const [liveConnected, setLiveConnected] = useState(false);

    const seenBallsRef = useRef(new Set());
    const seenChatIdsRef = useRef(new Set());
    const fanChatEndRef = useRef(null);

    // Gemini assistant state
    const [question, setQuestion] = useState('');
    const [chatMessages, setChatMessages] = useState([]);
    const [asking, setAsking] = useState(false);

    // Fan chat state
    const [fanMessages, setFanMessages] = useState([]);
    const [fanMessage, setFanMessage] = useState('');
    const [sendingFanMessage, setSendingFanMessage] = useState(false);
    const [fanChatError, setFanChatError] = useState('');

    const getAuthConfig = () => {
        const token = sessionStorage.getItem('token');

        return {
            headers: {
                Authorization: `Bearer ${token}`
            }
        };
    };

    const fetchDetails = async () => {
        const token = sessionStorage.getItem('token');

        if (!token) {
            navigate('/login');
            return;
        }

        try {
            setLoading(true);
            setError('');

            const config = getAuthConfig();

            const [
                matchResponse,
                statsResponse,
                playersResponse,
                ballsResponse
            ] = await Promise.all([
                axios.get(`${API_URL}/${id}`, config),
                axios.get(`${API_URL}/${id}/statistics`, config),
                axios.get(`${API_URL}/${id}/player-statistics`, config),
                axios.get(`${API_URL}/${id}/balls`, config)
            ]);

            const loadedBalls = Array.isArray(ballsResponse.data)
                ? ballsResponse.data
                : ballsResponse.data?.balls || [];

            setMatch(matchResponse.data);
            setStatistics(statsResponse.data);
            setPlayerStats(playersResponse.data);
            setBalls(loadedBalls);

            seenBallsRef.current = new Set(
                loadedBalls.map(ball => {
                    const innings = ball.innings ?? ball.Innings ?? 1;
                    const sequence =
                        ball.sequenceNumber ?? ball.SequenceNumber;

                    return `${innings}-${sequence}`;
                })
            );
        } catch (err) {
            console.error('Match details error:', err);

            setError(
                typeof err.response?.data === 'string'
                    ? err.response.data
                    : err.response?.data?.message ||
                    'Unable to load match details.'
            );
        } finally {
            setLoading(false);
        }
    };

    // Load saved fan chat messages.
    const fetchFanMessages = useCallback(async () => {
        const token = sessionStorage.getItem('token');

        if (!token) {
            navigate('/login');
            return;
        }

        try {
            const response = await axios.get(
                `${API_URL}/${id}/chat`,
                getAuthConfig()
            );

            const messages = Array.isArray(response.data)
                ? response.data
                : [];

            seenChatIdsRef.current = new Set(
                messages.map(message => Number(message.id ?? message.Id))
            );

            setFanMessages(messages);
            setFanChatError('');
        } catch (err) {
            console.error('Fan chat loading error:', err);
            setFanChatError(
                err.response?.data?.message ||
                'Unable to load chat messages.'
            );
        }
    }, [id]);

    useEffect(() => {
        fetchDetails();
        fetchFanMessages();
    }, [id]);

    // Add an incoming chat message only once.
    const addFanMessage = useCallback((rawMessage) => {
        const message = {
            id: rawMessage.id ?? rawMessage.Id,
            userId: rawMessage.userId ?? rawMessage.UserId,
            matchId: rawMessage.matchId ?? rawMessage.MatchId,
            username: rawMessage.username ?? rawMessage.Username ?? 'Fan',
            message: rawMessage.message ?? rawMessage.Message ?? '',
            createdAt: rawMessage.createdAt ?? rawMessage.CreatedAt
        };

        if (message.id == null || !message.message) return;

        const messageId = Number(message.id);

        if (seenChatIdsRef.current.has(messageId)) return;

        seenChatIdsRef.current.add(messageId);

        setFanMessages(previous => [...previous, message]);
    }, []);

    // Process new balls received through WebSocket.
    const processLiveBall = useCallback((rawBall) => {
        const ball = {
            id: rawBall.id ?? rawBall.Id,
            matchId: rawBall.matchId ?? rawBall.MatchId,
            sequenceNumber:
                rawBall.sequenceNumber ?? rawBall.SequenceNumber,
            innings: rawBall.innings ?? rawBall.Innings ?? 1,
            overNumber: rawBall.overNumber ?? rawBall.OverNumber ?? 0,
            ballNumber: rawBall.ballNumber ?? rawBall.BallNumber ?? 0,
            batsman: rawBall.batsman ?? rawBall.Batsman ?? 'Unknown',
            bowler: rawBall.bowler ?? rawBall.Bowler ?? 'Unknown',
            runs: Number(rawBall.runs ?? rawBall.Runs ?? 0),
            isWicket: rawBall.isWicket ?? rawBall.IsWicket ?? false,
            commentary: rawBall.commentary ?? rawBall.Commentary ?? ''
        };

        if (ball.sequenceNumber == null) return;

        const ballKey = `${ball.innings}-${ball.sequenceNumber}`;

        if (seenBallsRef.current.has(ballKey)) return;

        seenBallsRef.current.add(ballKey);

        setBalls(previous => {
            const updated = [...previous, ball];

            return updated.sort((a, b) => {
                const inningsA = a.innings ?? a.Innings ?? 1;
                const inningsB = b.innings ?? b.Innings ?? 1;

                if (inningsA !== inningsB) {
                    return inningsA - inningsB;
                }

                const sequenceA =
                    a.sequenceNumber ?? a.SequenceNumber ?? 0;
                const sequenceB =
                    b.sequenceNumber ?? b.SequenceNumber ?? 0;

                return sequenceA - sequenceB;
            });
        });

        setMatch(previous => {
            if (!previous) return previous;

            if (Number(ball.innings) === 1) {
                return {
                    ...previous,
                    teamARuns: (previous.teamARuns ?? 0) + ball.runs,
                    teamAWickets:
                        (previous.teamAWickets ?? 0) +
                        (ball.isWicket ? 1 : 0)
                };
            }

            return {
                ...previous,
                teamBRuns: (previous.teamBRuns ?? 0) + ball.runs,
                teamBWickets:
                    (previous.teamBWickets ?? 0) +
                    (ball.isWicket ? 1 : 0)
            };
        });

        setStatistics(previous => {
            if (!previous) return previous;

            const updated = {
                ...previous,
                totalRuns: (previous.totalRuns ?? 0) + ball.runs,
                totalWickets:
                    (previous.totalWickets ?? 0) +
                    (ball.isWicket ? 1 : 0),
                totalBalls: (previous.totalBalls ?? 0) + 1,
                totalFours:
                    (previous.totalFours ?? 0) +
                    (ball.runs === 4 ? 1 : 0),
                totalSixes:
                    (previous.totalSixes ?? 0) +
                    (ball.runs === 6 ? 1 : 0)
            };

            const breakdown = [...(previous.inningsBreakdown || [])];

            const index = breakdown.findIndex(
                item => Number(item.innings) === Number(ball.innings)
            );

            if (index >= 0) {
                const current = breakdown[index];

                breakdown[index] = {
                    ...current,
                    totalRuns: (current.totalRuns ?? 0) + ball.runs,
                    totalWickets:
                        (current.totalWickets ?? 0) +
                        (ball.isWicket ? 1 : 0),
                    totalBalls: (current.totalBalls ?? 0) + 1,
                    fours: (current.fours ?? 0) +
                        (ball.runs === 4 ? 1 : 0),
                    sixes: (current.sixes ?? 0) +
                        (ball.runs === 6 ? 1 : 0)
                };
            } else {
                breakdown.push({
                    innings: ball.innings,
                    totalRuns: ball.runs,
                    totalWickets: ball.isWicket ? 1 : 0,
                    totalBalls: 1,
                    fours: ball.runs === 4 ? 1 : 0,
                    sixes: ball.runs === 6 ? 1 : 0
                });
            }

            updated.inningsBreakdown = breakdown;
            return updated;
        });

        setPlayerStats(previous => {
            if (!previous) return previous;

            const batting = [...(previous.battingStatistics || [])];

            const battingIndex = batting.findIndex(
                player =>
                    String(player.player).toLowerCase() ===
                    String(ball.batsman).toLowerCase()
            );

            if (battingIndex >= 0) {
                const player = batting[battingIndex];

                batting[battingIndex] = {
                    ...player,
                    runsScored: (player.runsScored ?? 0) + ball.runs,
                    ballsFaced: (player.ballsFaced ?? 0) + 1,
                    fours: (player.fours ?? 0) +
                        (ball.runs === 4 ? 1 : 0),
                    sixes: (player.sixes ?? 0) +
                        (ball.runs === 6 ? 1 : 0)
                };
            } else {
                batting.push({
                    player: ball.batsman,
                    runsScored: ball.runs,
                    ballsFaced: 1,
                    fours: ball.runs === 4 ? 1 : 0,
                    sixes: ball.runs === 6 ? 1 : 0
                });
            }

            const bowling = [...(previous.bowlingStatistics || [])];

            const bowlingIndex = bowling.findIndex(
                player =>
                    String(player.player).toLowerCase() ===
                    String(ball.bowler).toLowerCase()
            );

            if (bowlingIndex >= 0) {
                const player = bowling[bowlingIndex];

                bowling[bowlingIndex] = {
                    ...player,
                    runsConceded: (player.runsConceded ?? 0) + ball.runs,
                    ballsBowled: (player.ballsBowled ?? 0) + 1,
                    wicketsTaken: (player.wicketsTaken ?? 0) +
                        (ball.isWicket ? 1 : 0)
                };
            } else {
                bowling.push({
                    player: ball.bowler,
                    runsConceded: ball.runs,
                    ballsBowled: 1,
                    wicketsTaken: ball.isWicket ? 1 : 0
                });
            }

            return {
                ...previous,
                battingStatistics: batting,
                bowlingStatistics: bowling
            };
        });
    }, []);

    // WebSocket: receive balls and fan chat messages.
    // Chat remains connected for Upcoming, Live and Completed matches.
    useEffect(() => {
        if (loading || !match || error) return;

        let cancelled = false;
        let socket = null;
        let reconnectTimer = null;

        const connect = () => {
            if (cancelled) return;

            socket = new WebSocket(
                `${WS_URL}?matchId=${id}&since=0`
            );

            socket.onopen = () => {
                if (cancelled) return;

                setLiveConnected(true);
                console.log(`WebSocket connected for match ${id}`);
            };

            socket.onmessage = event => {
                try {
                    const message = JSON.parse(event.data);

                    if (message.type === 'chat') {
                        addFanMessage(message.data || message);
                        return;
                    }

                    if (message.type === 'ball') {
                        processLiveBall(message.data || message);
                        return;
                    }

                    // Support older backend messages containing raw Ball JSON.
                    if (!message.type) {
                        processLiveBall(message.data || message);
                    }
                } catch (err) {
                    console.error('WebSocket message error:', err);
                }
            };

            socket.onerror = err => {
                console.error('WebSocket error:', err);
            };

            socket.onclose = () => {
                if (cancelled) return;

                setLiveConnected(false);

                reconnectTimer = setTimeout(connect, 2000);
            };
        };

        connect();

        return () => {
            cancelled = true;
            setLiveConnected(false);

            if (reconnectTimer) {
                clearTimeout(reconnectTimer);
            }

            if (socket &&
                (socket.readyState === WebSocket.OPEN ||
                    socket.readyState === WebSocket.CONNECTING)) {
                socket.close();
            }
        };
    }, [id, loading, Boolean(match), error, addFanMessage, processLiveBall]);

    // Scroll fan chat to the newest message.
    useEffect(() => {
        fanChatEndRef.current?.scrollIntoView({
            behavior: 'smooth',
            block: 'end'
        });
    }, [fanMessages]);

    const handleLogout = () => {
        sessionStorage.removeItem('token');
        sessionStorage.removeItem('user');
        navigate('/login');
    };

    // Send a fan chat message.
    const handleFanChatSubmit = async event => {
        event.preventDefault();

        const text = fanMessage.trim();

        if (!text || sendingFanMessage) return;

        const token = sessionStorage.getItem('token');

        if (!token) {
            navigate('/login');
            return;
        }

        setSendingFanMessage(true);
        setFanChatError('');

        try {
            const response = await axios.post(
                `${API_URL}/${id}/chat`,
                { text },
                getAuthConfig()
            );

            // WebSocket may arrive before or after this response.
            // Fetch the saved ID from the response and deduplicate.
            if (response.data?.chatId) {
                addFanMessage({
                    id: response.data.chatId,
                    username: response.data.username,
                    message: response.data.sentMessage,
                    matchId: Number(id),
                    createdAt: new Date().toISOString()
                });
            }

            setFanMessage('');
        } catch (err) {
            console.error('Fan chat send error:', err);

            const status = err.response?.status;
            let message =
                err.response?.data?.message ||
                (typeof err.response?.data === 'string'
                    ? err.response.data
                    : 'Unable to send your message.');

            if (status === 422) {
                message = 'Your message was blocked by AI moderation.';
            } else if (status === 429) {
                message = 'Message limit reached. Please wait 10 seconds.';
            } else if (status === 503) {
                message = 'Chat moderation is temporarily unavailable.';
            }

            setFanChatError(message);
        } finally {
            setSendingFanMessage(false);
        }
    };

    // Ask Gemini AI about the match.
    const handleAskQuestion = async selectedQuestion => {
        const questionToAsk = (selectedQuestion ?? question).trim();

        if (!questionToAsk || asking) return;

        const token = sessionStorage.getItem('token');

        if (!token) {
            navigate('/login');
            return;
        }

        setChatMessages(previous => [
            ...previous,
            { role: 'user', text: questionToAsk }
        ]);

        setQuestion('');
        setAsking(true);

        try {
            const response = await axios.post(
                `${API_URL}/${id}/ask`,
                { question: questionToAsk },
                getAuthConfig()
            );

            setChatMessages(previous => [
                ...previous,
                {
                    role: 'assistant',
                    text: response.data.answer || 'No answer received.'
                }
            ]);
        } catch (err) {
            const errorMessage =
                typeof err.response?.data === 'string'
                    ? err.response.data
                    : err.response?.data?.message ||
                    'Unable to get an answer. Please try again.';

            setChatMessages(previous => [
                ...previous,
                {
                    role: 'assistant',
                    text: errorMessage,
                    isError: true
                }
            ]);
        } finally {
            setAsking(false);
        }
    };

    const handleAskSubmit = event => {
        event.preventDefault();
        handleAskQuestion();
    };

    const suggestedQuestions = [
        'Who is currently batting?',
        'Which team has scored more runs?',
        'Who won the match?',
        'Summarize the match performance.'
    ];

    const formatChatTime = date => {
        if (!date) return '';

        const parsedDate = new Date(date);

        if (Number.isNaN(parsedDate.getTime())) return '';

        return parsedDate.toLocaleTimeString([], {
            hour: '2-digit',
            minute: '2-digit'
        });
    };

    if (loading) {
        return (
            <div className="details-message">
                Loading match details...
            </div>
        );
    }

    if (error || !match) {
        return (
            <div className="details-message details-error">
                <p>{error || 'Match not found.'}</p>
                <button onClick={() => navigate('/matches')}>
                    Back to Matches
                </button>
            </div>
        );
    }

    return (
        <div className="details-page">
            <nav className="details-navbar">
                <div className="details-brand">
                    🏏 KRIK<span>BUZZ</span>
                </div>

                <div className="details-actions">
                    <button onClick={() => navigate('/matches')}>
                        <ArrowLeft size={17} /> Matches
                    </button>

                    <button onClick={() => {
                        fetchDetails();
                        fetchFanMessages();
                    }}>
                        <RefreshCw size={17} /> Refresh
                    </button>

                    <button onClick={handleLogout}>
                        <LogOut size={17} /> Logout
                    </button>
                </div>
            </nav>

            <main className="details-container">
                <div className="details-heading">
                    <span>MATCH CENTER</span>
                    <h1>Match Details</h1>
                    <p>Complete match information and statistics.</p>
                </div>

                {/* SCOREBOARD */}
                <section className="scoreboard">
                    <div className="scoreboard-top">
                        <span>CRICKET MATCH</span>

                        <span className="details-status">
                            {match.status || 'Upcoming'}

                            {String(match.status).toLowerCase() === 'live' && (
                                <span className="live-status-indicator">
                                    <Radio size={14} />
                                    {liveConnected ? 'Live Connected' : 'Connecting...'}
                                </span>
                            )}
                        </span>
                    </div>

                    <div className="scoreboard-teams">
                        <div className="scoreboard-team">
                            <div className="details-team-icon">🏏</div>
                            <h2>{match.teamA}</h2>
                            <strong>
                                {match.teamARuns ?? 0}/{match.teamAWickets ?? 0}
                            </strong>
                        </div>

                        <div className="scoreboard-vs">VS</div>

                        <div className="scoreboard-team">
                            <div className="details-team-icon">🏏</div>
                            <h2>{match.teamB}</h2>
                            <strong>
                                {match.teamBRuns ?? 0}/{match.teamBWickets ?? 0}
                            </strong>
                        </div>
                    </div>

                    {match.result && (
                        <div className="match-result">{match.result}</div>
                    )}

                    {match.winner && (
                        <div className="match-winner">
                            <Trophy size={19} />
                            Winner: {match.winner}
                        </div>
                    )}
                </section>

                {/* MATCH STATISTICS */}
                <section className="details-section">
                    <div className="details-section-title">
                        <Activity size={21} />
                        <h2>Match Statistics</h2>
                    </div>

                    <div className="statistics-grid">
                        {[
                            ['Total Runs', statistics?.totalRuns ?? 0],
                            ['Total Wickets', statistics?.totalWickets ?? 0],
                            ['Total Balls', statistics?.totalBalls ?? 0],
                            ['Fours', statistics?.totalFours ?? 0],
                            ['Sixes', statistics?.totalSixes ?? 0]
                        ].map(([label, value]) => (
                            <div className="statistics-card" key={label}>
                                <span>{label}</span>
                                <h3>{value}</h3>
                            </div>
                        ))}
                    </div>
                </section>

                {/* INNINGS BREAKDOWN */}
                <section className="details-section">
                    <div className="details-section-title">
                        <Target size={21} />
                        <h2>Innings Breakdown</h2>
                    </div>

                    {statistics?.inningsBreakdown?.length > 0 ? (
                        <div className="details-table-wrapper">
                            <table className="details-table">
                                <thead>
                                    <tr>
                                        <th>Innings</th>
                                        <th>Runs</th>
                                        <th>Wickets</th>
                                        <th>Balls</th>
                                        <th>Fours</th>
                                        <th>Sixes</th>
                                    </tr>
                                </thead>
                                <tbody>
                                    {statistics.inningsBreakdown.map(innings => (
                                        <tr key={innings.innings}>
                                            <td>{innings.innings}</td>
                                            <td>{innings.totalRuns}</td>
                                            <td>{innings.totalWickets}</td>
                                            <td>{innings.totalBalls}</td>
                                            <td>{innings.fours}</td>
                                            <td>{innings.sixes}</td>
                                        </tr>
                                    ))}
                                </tbody>
                            </table>
                        </div>
                    ) : (
                        <p className="details-empty">
                            No innings statistics available.
                        </p>
                    )}
                </section>

                {/* PLAYER STATISTICS */}
                <section className="details-section">
                    <div className="details-section-title">
                        <Users size={21} />
                        <h2>Player Statistics</h2>
                    </div>

                    <h3 className="details-subheading">Batting Statistics</h3>

                    {playerStats?.battingStatistics?.length > 0 ? (
                        <div className="details-table-wrapper">
                            <table className="details-table">
                                <thead>
                                    <tr>
                                        <th>Player</th>
                                        <th>Runs</th>
                                        <th>Balls</th>
                                        <th>Fours</th>
                                        <th>Sixes</th>
                                    </tr>
                                </thead>
                                <tbody>
                                    {playerStats.battingStatistics.map((player, index) => (
                                        <tr key={index}>
                                            <td>{player.player || 'Unknown'}</td>
                                            <td>{player.runsScored}</td>
                                            <td>{player.ballsFaced}</td>
                                            <td>{player.fours}</td>
                                            <td>{player.sixes}</td>
                                        </tr>
                                    ))}
                                </tbody>
                            </table>
                        </div>
                    ) : (
                        <p className="details-empty">
                            No batting statistics available.
                        </p>
                    )}

                    <h3 className="details-subheading">Bowling Statistics</h3>

                    {playerStats?.bowlingStatistics?.length > 0 ? (
                        <div className="details-table-wrapper">
                            <table className="details-table">
                                <thead>
                                    <tr>
                                        <th>Player</th>
                                        <th>Runs Conceded</th>
                                        <th>Balls</th>
                                        <th>Wickets</th>
                                    </tr>
                                </thead>
                                <tbody>
                                    {playerStats.bowlingStatistics.map((player, index) => (
                                        <tr key={index}>
                                            <td>{player.player || 'Unknown'}</td>
                                            <td>{player.runsConceded}</td>
                                            <td>{player.ballsBowled}</td>
                                            <td>{player.wicketsTaken}</td>
                                        </tr>
                                    ))}
                                </tbody>
                            </table>
                        </div>
                    ) : (
                        <p className="details-empty">
                            No bowling statistics available.
                        </p>
                    )}
                </section>

                {/* BALL-BY-BALL COMMENTARY */}
                <section className="details-section">
                    <div className="details-section-title">
                        <Activity size={21} />
                        <h2>Ball-by-Ball Commentary</h2>
                    </div>

                    {balls.length > 0 ? (
                        <div className="details-table-wrapper">
                            <table className="details-table">
                                <thead>
                                    <tr>
                                        <th>Innings</th>
                                        <th>Sequence</th>
                                        <th>Batsman</th>
                                        <th>Bowler</th>
                                        <th>Runs</th>
                                        <th>Event</th>
                                    </tr>
                                </thead>
                                <tbody>
                                    {balls.map(ball => {
                                        const innings = ball.innings ?? ball.Innings;
                                        const sequence =
                                            ball.sequenceNumber ?? ball.SequenceNumber;
                                        const runs = ball.runs ?? ball.Runs ?? 0;
                                        const isWicket =
                                            ball.isWicket ?? ball.IsWicket ?? false;

                                        return (
                                            <tr key={`${innings}-${sequence}`}>
                                                <td>{innings}</td>
                                                <td>{sequence}</td>
                                                <td>{ball.batsman ?? ball.Batsman}</td>
                                                <td>{ball.bowler ?? ball.Bowler}</td>
                                                <td>{runs}</td>
                                                <td>
                                                    {isWicket ? (
                                                        <span className="wicket-label">WICKET</span>
                                                    ) : runs === 4 ? (
                                                        <span className="four-label">FOUR</span>
                                                    ) : runs === 6 ? (
                                                        <span className="six-label">SIX</span>
                                                    ) : (
                                                        <span className="normal-label">
                                                            {runs === 0 ? 'DOT BALL' : 'RUNS'}
                                                        </span>
                                                    )}
                                                </td>
                                            </tr>
                                        );
                                    })}
                                </tbody>
                            </table>
                        </div>
                    ) : (
                        <p className="details-empty">
                            No ball-by-ball commentary available.
                        </p>
                    )}
                </section>

                {/* FAN CHAT */}
                <section className="details-section fan-chat-section">
                    <div className="details-section-title">
                        <MessageCircle size={22} />
                        <h2>Live Fan Chat</h2>
                        <span className={`fan-chat-connection ${liveConnected ? 'connected' : ''}`}>
                            {liveConnected ? 'Connected' : 'Connecting'}
                        </span>
                    </div>

                    <p className="fan-chat-description">
                        Share your thoughts and discuss the match with other cricket fans.
                    </p>

                    <div className="fan-chat-container">
                        <div className="fan-chat-header">
                            <div className="fan-chat-header-icon">
                                <Users size={21} />
                            </div>
                            <div>
                                <h3>Match Fans</h3>
                                <span>Messages appear live for everyone connected.</span>
                            </div>
                        </div>

                        <div className="fan-chat-messages" aria-live="polite">
                            {fanMessages.length === 0 ? (
                                <div className="fan-chat-empty">
                                    <MessageCircle size={30} />
                                    <h3>Start the conversation!</h3>
                                    <p>Be the first to share your thoughts about this match.</p>
                                </div>
                            ) : (
                                fanMessages.map((message, index) => {
                                    const currentUser =
                                        sessionStorage.getItem('user');

                                    let currentUsername = '';

                                    try {
                                        currentUsername = currentUser
                                            ? JSON.parse(currentUser).username ||
                                            JSON.parse(currentUser).Username ||
                                            ''
                                            : '';
                                    } catch {
                                        currentUsername = '';
                                    }

                                    const isMine =
                                        String(message.username).toLowerCase() ===
                                        String(currentUsername).toLowerCase();

                                    return (
                                        <div
                                            key={message.id ?? index}
                                            className={`fan-message-row ${isMine ? 'fan-message-mine' : ''}`}
                                        >
                                            <div className="fan-message-bubble">
                                                <div className="fan-message-meta">
                                                    <strong>{message.username || 'Fan'}</strong>
                                                    <span>{formatChatTime(message.createdAt)}</span>
                                                </div>
                                                <p>{message.message}</p>
                                            </div>
                                        </div>
                                    );
                                })
                            )}
                            <div ref={fanChatEndRef} />
                        </div>

                        {fanChatError && (
                            <div className="fan-chat-error" role="alert">
                                {fanChatError}
                            </div>
                        )}

                        <form
                            className="fan-chat-input-area"
                            onSubmit={handleFanChatSubmit}
                        >
                            <input
                                type="text"
                                value={fanMessage}
                                onChange={event => setFanMessage(event.target.value)}
                                placeholder="Write a message..."
                                maxLength={500}
                                disabled={sendingFanMessage}
                                aria-label="Fan chat message"
                            />

                            <button
                                type="submit"
                                disabled={sendingFanMessage || !fanMessage.trim()}
                                aria-label="Send chat message"
                            >
                                <Send size={19} />
                            </button>
                        </form>

                        <div className="fan-chat-footer">
                            <span>Maximum 500 characters</span>
                            <span>5 messages per 10 seconds</span>
                        </div>
                    </div>
                </section>

                {/* AI CRICKET MATCH ASSISTANT */}
                <section className="details-section ai-assistant-section">
                    <div className="details-section-title">
                        <Bot size={23} />
                        <h2>AI Cricket Match Assistant</h2>
                    </div>

                    <p className="ai-assistant-description">
                        Ask questions about this match and get answers powered by Gemini AI.
                    </p>

                    <div className="ai-chat-container">
                        <div className="ai-chat-header">
                            <div className="ai-chat-avatar">
                                <Bot size={22} />
                            </div>
                            <div>
                                <h3>Krikbuzz AI</h3>
                                <span>Your cricket match assistant</span>
                            </div>
                            <span className="ai-online-indicator">Online</span>
                        </div>

                        <div className="ai-chat-messages">
                            {chatMessages.length === 0 && (
                                <div className="ai-welcome-message">
                                    <div className="ai-welcome-icon">
                                        <MessageCircle size={28} />
                                    </div>
                                    <h3>Hello, cricket fan!</h3>
                                    <p>
                                        Ask me anything about this match.
                                        I will use the available match data to answer your questions.
                                    </p>
                                    <div className="ai-suggestions">
                                        <span>Try asking:</span>
                                        {suggestedQuestions.map((item, index) => (
                                            <button
                                                key={index}
                                                type="button"
                                                disabled={asking}
                                                onClick={() => handleAskQuestion(item)}
                                            >
                                                {item}
                                            </button>
                                        ))}
                                    </div>
                                </div>
                            )}

                            {chatMessages.map((message, index) => (
                                <div
                                    key={index}
                                    className={`ai-message-row ${message.role === 'user' ? 'ai-user-row' : 'ai-bot-row'}`}
                                >
                                    {message.role === 'assistant' && (
                                        <div className="ai-message-avatar">
                                            <Bot size={18} />
                                        </div>
                                    )}
                                    <div
                                        className={`ai-message ${message.role === 'user' ? 'ai-user-message' : 'ai-bot-message'} ${message.isError ? 'ai-error-message' : ''}`}
                                    >
                                        {message.text}
                                    </div>
                                </div>
                            ))}

                            {asking && (
                                <div className="ai-message-row ai-bot-row">
                                    <div className="ai-message-avatar">
                                        <Bot size={18} />
                                    </div>
                                    <div className="ai-message ai-bot-message ai-typing">
                                        <span></span>
                                        <span></span>
                                        <span></span>
                                        <small>Gemini is thinking...</small>
                                    </div>
                                </div>
                            )}
                        </div>

                        <form
                            className="ai-chat-input-area"
                            onSubmit={handleAskSubmit}
                        >
                            <input
                                type="text"
                                value={question}
                                onChange={event => setQuestion(event.target.value)}
                                placeholder="Ask something about this match..."
                                disabled={asking}
                            />
                            <button
                                type="submit"
                                disabled={asking || !question.trim()}
                                aria-label="Send question"
                            >
                                <Send size={19} />
                            </button>
                        </form>

                        <div className="ai-chat-footer">
                            <span>
                                <Bot size={14} />
                                Powered by Gemini AI
                            </span>
                            <span>Answers are based on available match data.</span>
                        </div>
                    </div>
                </section>
            </main>
        </div>
    );
}

export default MatchDetails;
