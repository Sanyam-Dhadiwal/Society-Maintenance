import React, { useState } from 'react';
import { useNavigate, Link } from 'react-router-dom';
import { LogIn } from 'lucide-react';
import api from '../api/axios';
import { useAuth } from '../context/AuthContext';

export default function Login() {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [isLoading, setIsLoading] = useState(false);
  const navigate = useNavigate();
  const { login } = useAuth();

  const handleGoogleCallback = async (googleResponse: any) => {
    setError('');
    setIsLoading(true);
    try {
      const res = await api.post('/auth/google', { credential: googleResponse.credential });
      const data = res.data;
      if (data.is_new) {
        // Redirect to register, prefilling Google profile data
        navigate('/register', { 
          state: { 
            email: data.email, 
            firstName: data.first_name, 
            lastName: data.last_name,
            isGoogle: true
          } 
        });
      } else {
        login(data.access_token, data.refresh_token, data.user);
        if (data.user.role === 'admin') {
          navigate('/dashboard');
        } else {
          navigate('/complaints');
        }
      }
    } catch (err: any) {
      setError(err.response?.data?.detail || 'Google authentication failed.');
    } finally {
      setIsLoading(false);
    }
  };

  React.useEffect(() => {
    // Dynamically initialize Google GSI button when google script is loaded
    const initGsi = () => {
      if ((window as any).google) {
        const clientId = (import.meta as any).env.VITE_GOOGLE_CLIENT_ID || '568405808168-8gb2npe20j6g8389lnrmgqhoo81e3r48.apps.googleusercontent.com';
        (window as any).google.accounts.id.initialize({
          client_id: clientId.trim(),
          callback: handleGoogleCallback,
        });
        (window as any).google.accounts.id.renderButton(
          document.getElementById('google-signin-btn'),
          { theme: 'outline', size: 'large', width: 380 }
        );
      }
    };

    // Retry in case script is loading async
    const timer = setTimeout(initGsi, 100);
    return () => clearTimeout(timer);
  }, []);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setIsLoading(true);

    try {
      const formData = new URLSearchParams();
      formData.append('username', email);
      formData.append('password', password);

      const response = await api.post('/auth/login', formData, {
        headers: {
          'Content-Type': 'application/x-www-form-urlencoded',
        },
      });

      const userData = response.data.user;
      login(response.data.access_token, response.data.refresh_token, userData);
      
      if (userData.role === 'admin') {
        navigate('/dashboard');
      } else {
        navigate('/complaints');
      }
    } catch (err: any) {
      setError(err.response?.data?.detail || 'Failed to login');
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <div className="flex min-h-[calc(100vh-4rem)] items-center justify-center p-4">
      <div className="w-full max-w-md rounded-2xl bg-white p-8 shadow-xl ring-1 ring-gray-900/5">
        <div className="mb-8 flex flex-col items-center">
          <div className="flex h-12 w-12 items-center justify-center rounded-full bg-indigo-100 mb-4">
            <LogIn className="h-6 w-6 text-indigo-600" />
          </div>
          <h2 className="text-2xl font-display font-bold text-gray-900">Welcome back</h2>
          <p className="text-sm text-gray-500 mt-2">Sign in to your account</p>
        </div>

        {error && (
          <div className="mb-4 rounded-lg bg-red-50 p-4 text-sm text-red-600">
            {error}
          </div>
        )}

        <form onSubmit={handleSubmit} className="space-y-6">
          <div>
            <label className="block text-sm font-medium text-gray-700" htmlFor="email">
              Email address
            </label>
            <input
              id="email"
              type="email"
              required
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              className="mt-2 block w-full rounded-lg border border-gray-300 px-4 py-2.5 shadow-sm focus:border-indigo-500 focus:ring-2 focus:ring-indigo-500 focus:ring-opacity-50 sm:text-sm"
              placeholder="you@example.com"
            />
          </div>

          <div>
            <label className="block text-sm font-medium text-gray-700" htmlFor="password">
              Password
            </label>
            <input
              id="password"
              type="password"
              required
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              className="mt-2 block w-full rounded-lg border border-gray-300 px-4 py-2.5 shadow-sm focus:border-indigo-500 focus:ring-2 focus:ring-indigo-500 focus:ring-opacity-50 sm:text-sm"
              placeholder="••••••••"
            />
          </div>

          <button
            type="submit"
            disabled={isLoading}
            className="flex w-full justify-center rounded-lg bg-indigo-600 px-4 py-2.5 text-sm font-semibold text-white shadow-sm hover:bg-indigo-500 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-indigo-600 disabled:opacity-50"
          >
            {isLoading ? 'Signing in...' : 'Sign in'}
          </button>
        </form>

        <div className="relative my-6">
          <div className="absolute inset-0 flex items-center" aria-hidden="true">
            <div className="w-full border-t border-gray-200"></div>
          </div>
          <div className="relative flex justify-center text-xs text-gray-500 uppercase">
            <span className="bg-white px-3">or continue with</span>
          </div>
        </div>

        <div className="flex justify-center mb-4">
          <div id="google-signin-btn" className="w-full"></div>
        </div>



        <p className="text-center text-sm text-gray-500 mb-6">
          Not a member?{' '}
          <Link to="/register" className="font-semibold text-indigo-600 hover:text-indigo-500">
            Register now
          </Link>
        </p>


      </div>
    </div>
  );
}
