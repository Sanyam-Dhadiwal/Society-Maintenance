import React, { useState } from 'react';
import { useNavigate, Link, useLocation } from 'react-router-dom';
import { UserPlus, Building, ShieldCheck, Mail, ArrowRight } from 'lucide-react';
import api from '../api/axios';
import { UserRole } from '../types';
import { useAuth } from '../context/AuthContext';

export default function Register() {
  const location = useLocation();
  const prefilled = location.state || {};
  const { login } = useAuth();

  const [formData, setFormData] = useState({
    firstName: prefilled.firstName || '',
    lastName: prefilled.lastName || '',
    email: prefilled.email || '',
    password: '',
    role: UserRole.RESIDENT,
    buildingName: '',
    flatNumber: '',
  });
  const [error, setError] = useState('');
  const [isLoading, setIsLoading] = useState(false);
  const navigate = useNavigate();

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setIsLoading(true);

    try {
      const response = await api.post('/auth/register', {
        email: formData.email,
        password: prefilled.isGoogle ? undefined : formData.password,
        first_name: formData.firstName,
        last_name: formData.lastName,
        role: formData.role,
        building_name: formData.role === UserRole.RESIDENT ? formData.buildingName : undefined,
        flat_number: formData.role === UserRole.RESIDENT ? formData.flatNumber : undefined,
        is_google: prefilled.isGoogle ? true : undefined,
      });

      if (prefilled.isGoogle && response.data.access_token) {
        // Log in immediately and navigate
        login(response.data.access_token, response.data.refresh_token, response.data.user);
        if (response.data.user.role === 'admin') {
          navigate('/dashboard');
        } else {
          navigate('/complaints');
        }
      } else {
        // Standard registration
        navigate('/login', { state: { registered: true } });
      }
    } catch (err: any) {
      setError(err.response?.data?.detail || 'Failed to register');
    } finally {
      setIsLoading(false);
    }
  };

  const handleChange = (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement>) => {
    setFormData((prev) => ({
      ...prev,
      [e.target.name]: e.target.value,
    }));
  };

  return (
    <div className="flex min-h-[calc(100vh-4rem)] items-center justify-center p-4">
      <div className="w-full max-w-md rounded-2xl bg-white p-8 shadow-xl ring-1 ring-gray-900/5">
        <div className="mb-8 flex flex-col items-center">
          <div className="flex h-12 w-12 items-center justify-center rounded-full bg-indigo-100 mb-4">
            <UserPlus className="h-6 w-6 text-indigo-600" />
          </div>
          <h2 className="text-2xl font-display font-bold text-gray-900">
            {prefilled.isGoogle ? 'Complete Profile' : 'Create account'}
          </h2>
          <p className="text-sm text-gray-500 mt-2 text-center">
            {prefilled.isGoogle 
              ? 'Complete your profile details to access the portal'
              : 'Join the society portal'
            }
          </p>
        </div>

        {prefilled.isGoogle && (
          <div className="mb-6 rounded-xl border border-emerald-100 bg-emerald-50/50 p-4">
            <div className="flex items-start">
              <ShieldCheck className="h-5 w-5 text-emerald-600 mr-3 mt-0.5 shrink-0" />
              <div>
                <h4 className="text-sm font-semibold text-emerald-900">Google Account Connected</h4>
                <p className="text-xs text-emerald-700 mt-1">
                  Signed in as <span className="font-semibold">{prefilled.firstName} {prefilled.lastName}</span>
                </p>
                <div className="mt-2 flex items-center text-xs text-emerald-800 bg-white/60 rounded px-2.5 py-1 w-fit border border-emerald-100 font-mono">
                  <Mail className="h-3.5 w-3.5 mr-1 text-emerald-600" />
                  {prefilled.email}
                </div>
              </div>
            </div>
          </div>
        )}

        {error && (
          <div className="mb-4 rounded-lg bg-red-50 p-4 text-sm text-red-600">
            {error}
          </div>
        )}

        <form onSubmit={handleSubmit} className="space-y-4">
          {!prefilled.isGoogle && (
            <>
              <div className="grid grid-cols-2 gap-4">
                <div>
                  <label className="block text-sm font-medium text-gray-700" htmlFor="firstName">
                    First name
                  </label>
                  <input
                    id="firstName"
                    name="firstName"
                    type="text"
                    required
                    value={formData.firstName}
                    onChange={handleChange}
                    className="mt-2 block w-full rounded-lg border border-gray-300 px-4 py-2.5 shadow-sm focus:border-indigo-500 focus:ring-2 focus:ring-indigo-500 focus:ring-opacity-50 sm:text-sm"
                  />
                </div>
                <div>
                  <label className="block text-sm font-medium text-gray-700" htmlFor="lastName">
                    Last name
                  </label>
                  <input
                    id="lastName"
                    name="lastName"
                    type="text"
                    required
                    value={formData.lastName}
                    onChange={handleChange}
                    className="mt-2 block w-full rounded-lg border border-gray-300 px-4 py-2.5 shadow-sm focus:border-indigo-500 focus:ring-2 focus:ring-indigo-500 focus:ring-opacity-50 sm:text-sm"
                  />
                </div>
              </div>

              <div>
                <label className="block text-sm font-medium text-gray-700" htmlFor="email">
                  Email address
                </label>
                <input
                  id="email"
                  name="email"
                  type="email"
                  required
                  value={formData.email}
                  onChange={handleChange}
                  className="mt-2 block w-full rounded-lg border border-gray-300 px-4 py-2.5 shadow-sm focus:border-indigo-500 focus:ring-2 focus:ring-indigo-500 focus:ring-opacity-50 sm:text-sm"
                />
              </div>

              <div>
                <label className="block text-sm font-medium text-gray-700" htmlFor="password">
                  Password
                </label>
                <input
                  id="password"
                  name="password"
                  type="password"
                  required
                  value={formData.password}
                  onChange={handleChange}
                  className="mt-2 block w-full rounded-lg border border-gray-300 px-4 py-2.5 shadow-sm focus:border-indigo-500 focus:ring-2 focus:ring-indigo-500 focus:ring-opacity-50 sm:text-sm"
                />
              </div>
            </>
          )}

          <div>
            <div className="flex items-center space-x-1.5 text-sm font-medium text-gray-950 mb-3">
              <Building className="h-4.5 w-4.5 text-indigo-600" />
              <span>Society Flat Verification</span>
            </div>
            
            <div className="grid grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-semibold text-gray-500 uppercase tracking-wider" htmlFor="buildingName">
                  Building / Wing
                </label>
                <input
                  id="buildingName"
                  name="buildingName"
                  type="text"
                  required
                  value={formData.buildingName}
                  onChange={handleChange}
                  className="mt-1.5 block w-full rounded-lg border border-gray-300 px-4 py-2.5 shadow-sm focus:border-indigo-500 focus:ring-2 focus:ring-indigo-500 focus:ring-opacity-50 sm:text-sm"
                  placeholder="e.g. Wing A"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-gray-500 uppercase tracking-wider" htmlFor="flatNumber">
                  Flat / Room No.
                </label>
                <input
                  id="flatNumber"
                  name="flatNumber"
                  type="text"
                  required
                  value={formData.flatNumber}
                  onChange={handleChange}
                  className="mt-1.5 block w-full rounded-lg border border-gray-300 px-4 py-2.5 shadow-sm focus:border-indigo-500 focus:ring-2 focus:ring-indigo-500 focus:ring-opacity-50 sm:text-sm"
                  placeholder="e.g. 101"
                />
              </div>
            </div>
          </div>

          <button
            type="submit"
            disabled={isLoading}
            className="mt-6 flex w-full items-center justify-center rounded-lg bg-indigo-600 px-4 py-2.5 text-sm font-semibold text-white shadow-sm hover:bg-indigo-500 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-indigo-600 disabled:opacity-50 transition"
          >
            {isLoading ? (
              'Processing...'
            ) : prefilled.isGoogle ? (
              <>
                Complete Registration
                <ArrowRight className="h-4 w-4 ml-2" />
              </>
            ) : (
              'Create account'
            )}
          </button>
        </form>

        <p className="mt-8 text-center text-sm text-gray-500">
          Already have an account?{' '}
          <Link to="/login" className="font-semibold text-indigo-600 hover:text-indigo-500">
            Sign in
          </Link>
        </p>
      </div>
    </div>
  );
}
