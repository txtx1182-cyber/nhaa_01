import { useState } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { Lock, LogIn, ShieldCheck, AlertCircle } from 'lucide-react';
import { useAuth } from '../context/AuthContext.jsx';

export function LoginPage() {
  const { login } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const redirectTo = location.state?.from || '/therapist';

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');
    setSubmitting(true);
    try {
      const user = await login(email, password);
      if (user.role === 'admin' && redirectTo === '/therapist') {
        navigate('/admin', { replace: true });
      } else {
        navigate(redirectTo, { replace: true });
      }
    } catch (err) {
      setError(err.message || 'Authentication failed. Check your credentials.');
    } finally {
      setSubmitting(false);
    }
  };

  const fillDemo = (demoEmail, demoPass) => {
    setEmail(demoEmail);
    setPassword(demoPass);
    setError('');
  };

  return (
    <div className="max-w-md mx-auto py-8 space-y-6">
      <div className="nhaa-card p-6 sm:p-8 space-y-6">
        <div className="text-center space-y-2">
          <div className="w-12 h-12 rounded-xl bg-[#EFF6FF] text-[#164B8C] flex items-center justify-center mx-auto">
            <Lock className="w-6 h-6" />
          </div>
          <h1 className="text-xl font-bold text-[#164B8C]">Authorized Personnel Sign In</h1>
          <p className="text-sm text-slate-600">
            Role-based access for NHAA therapists, supervisors, and system administrators.
          </p>
        </div>

        {error && (
          <div
            role="alert"
            className="flex items-start gap-2.5 p-3 rounded-lg bg-rose-50 border border-rose-200 text-rose-800 text-sm"
          >
            <AlertCircle className="w-4 h-4 mt-0.5 shrink-0" />
            <span>{error}</span>
          </div>
        )}

        <form onSubmit={handleSubmit} className="space-y-4">
          <div>
            <label htmlFor="email" className="block text-sm font-medium text-[#1E293B] mb-1">
              Staff Email
            </label>
            <input
              id="email"
              type="email"
              required
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="therapist@nhaa.org"
              className="w-full px-3.5 py-2.5 rounded-lg border border-slate-300 text-sm focus:border-[#164B8C]"
            />
          </div>

          <div>
            <label htmlFor="password" className="block text-sm font-medium text-[#1E293B] mb-1">
              Password
            </label>
            <input
              id="password"
              type="password"
              required
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="••••••••"
              className="w-full px-3.5 py-2.5 rounded-lg border border-slate-300 text-sm focus:border-[#164B8C]"
            />
          </div>

          <button type="submit" disabled={submitting} className="w-full nhaa-btn-primary py-2.5">
            <LogIn className="w-4 h-4" />
            <span>{submitting ? 'Signing In...' : 'Sign In Securely'}</span>
          </button>
        </form>
      </div>

      {/* Synthetic Demo Evaluator Credentials */}
      <div className="nhaa-surface-card p-4 space-y-2.5">
        <div className="flex items-center gap-2 text-xs font-semibold text-[#164B8C]">
          <ShieldCheck className="w-4 h-4" />
          <span>Synthetic Development Demo Accounts</span>
        </div>
        <p className="text-xs text-slate-600">
          Select a seeded synthetic account below to evaluate role-based workflows:
        </p>
        <div className="grid grid-cols-1 gap-2">
          <button
            type="button"
            onClick={() => fillDemo('therapist@nhaa.org', 'Therapist@123')}
            className="text-left px-3 py-2 rounded-lg bg-white border border-blue-200 hover:bg-blue-50 text-xs"
          >
            <span className="font-semibold text-[#164B8C]">Therapist:</span> therapist@nhaa.org / Therapist@123
          </button>
          <button
            type="button"
            onClick={() => fillDemo('supervisor@nhaa.org', 'Supervisor@123')}
            className="text-left px-3 py-2 rounded-lg bg-white border border-blue-200 hover:bg-blue-50 text-xs"
          >
            <span className="font-semibold text-[#164B8C]">Supervisor:</span> supervisor@nhaa.org / Supervisor@123
          </button>
          <button
            type="button"
            onClick={() => fillDemo('admin@nhaa.org', 'Admin@123')}
            className="text-left px-3 py-2 rounded-lg bg-white border border-blue-200 hover:bg-blue-50 text-xs"
          >
            <span className="font-semibold text-[#164B8C]">Admin:</span> admin@nhaa.org / Admin@123
          </button>
        </div>
      </div>
    </div>
  );
}
