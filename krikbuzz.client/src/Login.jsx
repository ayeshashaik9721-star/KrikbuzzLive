
import { useState } from 'react';
import axios from 'axios';
import { useNavigate, Link } from 'react-router-dom';
import { Trophy, Mail, Lock, ArrowLeft } from 'lucide-react';
import './Auth.css';

const API_BASE_URL = (
    import.meta.env.VITE_API_URL || 'https://localhost:7222'
).replace(/\/$/, '');

function Login() {
    const navigate = useNavigate();

    const [email, setEmail] = useState('');
    const [password, setPassword] = useState('');
    const [error, setError] = useState('');
    const [loading, setLoading] = useState(false);

    const handleLogin = async (e) => {
        e.preventDefault();

        setError('');
        setLoading(true);

        try {
            const response = await axios.post(
                `${API_BASE_URL}/api/Auth/login`,
                {
                    email: email.trim(),
                    password: password
                }
            );

            const data = response.data;

            if (!data.token) {
                setError('Login token was not received.');
                return;
            }

            sessionStorage.setItem('token', data.token);
            sessionStorage.setItem('user', JSON.stringify(data));

            navigate('/matches');

        } catch (err) {
            console.error('Login error:', err);

            if (err.response) {
                setError(
                    typeof err.response.data === 'string'
                        ? err.response.data
                        : err.response.data?.message ||
                        'Invalid email or password.'
                );
            } else {
                setError(
                    'Unable to connect to the server. Please check whether the API is running.'
                );
            }
        } finally {
            setLoading(false);
        }
    };

    return (
        <div className="auth-page">

            <button
                className="back-home"
                onClick={() => navigate('/')}
            >
                <ArrowLeft size={18} />
                Back to Home
            </button>

            <div className="auth-card">

                <div className="auth-icon">
                    <Trophy size={35} />
                </div>

                <h1>Welcome Back!</h1>

                <p className="auth-subtitle">
                    Login to your Krikbuzz account
                </p>

                <form onSubmit={handleLogin}>

                    <label>Email Address</label>

                    <div className="auth-input">
                        <Mail size={18} />
                        <input
                            type="email"
                            placeholder="Enter your email"
                            value={email}
                            onChange={(e) => setEmail(e.target.value)}
                            required
                        />
                    </div>

                    <label>Password</label>

                    <div className="auth-input">
                        <Lock size={18} />
                        <input
                            type="password"
                            placeholder="Enter your password"
                            value={password}
                            onChange={(e) => setPassword(e.target.value)}
                            required
                        />
                    </div>

                    {error && (
                        <div className="auth-error">
                            {error}
                        </div>
                    )}

                    <button
                        type="submit"
                        className="auth-submit"
                        disabled={loading}
                    >
                        {loading ? 'Logging in...' : 'Login'}
                    </button>

                </form>

                <div className="auth-switch">
                    Don't have an account?
                    <Link to="/signup"> Create Account</Link>
                </div>

            </div>

        </div>
    );
}

export default Login;
