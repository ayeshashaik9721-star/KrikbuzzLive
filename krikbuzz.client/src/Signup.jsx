
import { useState } from 'react';
import axios from 'axios';
import { useNavigate, Link } from 'react-router-dom';
import {
    Trophy,
    User,
    Mail,
    Lock,
    ArrowLeft
} from 'lucide-react';

import './Auth.css';

const API_BASE_URL = (
    import.meta.env.VITE_API_URL || 'https://localhost:7222'
).replace(/\/$/, '');

function Signup() {
    const navigate = useNavigate();

    const [username, setUsername] = useState('');
    const [email, setEmail] = useState('');
    const [password, setPassword] = useState('');
    const [confirmPassword, setConfirmPassword] = useState('');

    const [error, setError] = useState('');
    const [success, setSuccess] = useState('');
    const [loading, setLoading] = useState(false);

    const handleSignup = async (e) => {
        e.preventDefault();

        setError('');
        setSuccess('');

        if (password !== confirmPassword) {
            setError('Passwords do not match.');
            return;
        }

        if (password.length < 8) {
            setError('Password must contain at least 8 characters.');
            return;
        }

        setLoading(true);

        try {
            const response = await axios.post(
                `${API_BASE_URL}/api/Auth/signup`,
                {
                    username: username.trim(),
                    email: email.trim(),
                    password: password
                }
            );

            setSuccess(
                response.data?.message || 'Registration successful!'
            );

            setTimeout(() => {
                navigate('/login');
            }, 1500);

        } catch (err) {
            console.error('Signup error:', err);

            if (err.response) {
                const serverError = err.response.data;

                setError(
                    typeof serverError === 'string'
                        ? serverError
                        : serverError?.message ||
                        'Registration failed. Please try again.'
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

                <h1>Create Account</h1>

                <p className="auth-subtitle">
                    Join the Krikbuzz cricket community
                </p>

                <form onSubmit={handleSignup}>

                    <label>Username</label>

                    <div className="auth-input">
                        <User size={18} />

                        <input
                            type="text"
                            placeholder="Enter your username"
                            value={username}
                            onChange={(e) => setUsername(e.target.value)}
                            required
                        />
                    </div>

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
                            placeholder="Create a password"
                            value={password}
                            onChange={(e) => setPassword(e.target.value)}
                            minLength={8}
                            required
                        />
                    </div>

                    <label>Confirm Password</label>

                    <div className="auth-input">
                        <Lock size={18} />

                        <input
                            type="password"
                            placeholder="Confirm your password"
                            value={confirmPassword}
                            onChange={(e) => setConfirmPassword(e.target.value)}
                            minLength={8}
                            required
                        />
                    </div>

                    {error && (
                        <div className="auth-error">
                            {error}
                        </div>
                    )}

                    {success && (
                        <div className="auth-success">
                            {success} Redirecting to Login...
                        </div>
                    )}

                    <button
                        type="submit"
                        className="auth-submit"
                        disabled={loading}
                    >
                        {loading ? 'Creating Account...' : 'Create Account'}
                    </button>

                </form>

                <div className="auth-switch">
                    Already have an account?
                    <Link to="/login"> Login</Link>
                </div>

            </div>

        </div>
    );
}

export default Signup;
