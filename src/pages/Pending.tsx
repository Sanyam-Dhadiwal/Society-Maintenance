import React from 'react';
import { useAuth } from '../context/AuthContext';
import { Clock } from 'lucide-react';

export default function Pending() {
  const { logout } = useAuth();
  return (
    <div className="min-h-screen flex items-center justify-center bg-gray-50 p-4">
      <div className="max-w-md w-full bg-white rounded-xl shadow-sm border border-gray-100 p-8 text-center space-y-6">
        <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-full bg-yellow-100">
          <Clock className="h-6 w-6 text-yellow-600" />
        </div>
        <div>
          <h2 className="text-xl font-bold text-gray-900 mb-2">Account Pending Approval</h2>
          <p className="text-sm text-gray-500">
            Your account is currently under review by the building administration. 
            You will gain access to the society portal once your resident status is verified.
          </p>
        </div>
        <button
          onClick={() => logout()}
          className="w-full inline-flex justify-center rounded-lg bg-indigo-600 px-4 py-2.5 text-sm font-semibold text-white hover:bg-indigo-700"
        >
          Sign out
        </button>
      </div>
    </div>
  );
}
