import { useState, useEffect } from 'react';
import { useNavigate, Link } from 'react-router-dom';
import { useQueryClient } from '@tanstack/react-query';
import toast from 'react-hot-toast';
import { useAuthStore } from '../../store/auth.store';
import { apiGet } from '../../services/api.client';
import { KeyRound, ShieldCheck, Clock, UserCheck, Eye, EyeOff, AlertCircle } from 'lucide-react';

export default function LoginPage() {
  const [authMethod, setAuthMethod] = useState<'passkey' | 'email'>('passkey');
  const [hasAdmin, setHasAdmin] = useState(true);

  // Staff Code + Passkey state
  const [employeeCode, setEmployeeCode] = useState('');
  const [passkey, setPasskey] = useState('');
  const [showPasskey, setShowPasskey] = useState(false);

  // Admin Email state
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');

  const [formError, setFormError] = useState<string | null>(null);

  const { login, loginWithPasskey, isLoading } = useAuthStore();
  const queryClient = useQueryClient();
  const navigate = useNavigate();

  useEffect(() => {
    let active = true;
    apiGet<{ hasAdmin: boolean }>('/auth/setup-status')
      .then((res) => {
        if (active && res) setHasAdmin(res.hasAdmin);
      })
      .catch(() => {
        // Non-blocking
      });
    return () => {
      active = false;
    };
  }, []);

  const handlePasskeySubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleanCode = employeeCode.trim();
    const cleanKey = passkey.trim();
    if (!cleanCode || !cleanKey) {
      setFormError('Please enter both your Employee Code and Passkey.');
      return;
    }

    setFormError(null);
    try {
      await loginWithPasskey(cleanCode, cleanKey);
      queryClient.clear();
      toast.success('Signed in successfully');
      navigate('/attendance');
    } catch (err: any) {
      const msg =
        err?.response?.data?.error?.message ??
        (err?.code === 'ECONNABORTED'
          ? 'Server is waking up — please wait a few seconds and try again.'
          : 'Invalid Employee Code or Passkey');
      setFormError(msg);
      toast.error(msg);
    }
  };

  const handleEmailSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError(null);
    try {
      await login(email.trim(), password);
      queryClient.clear();
      toast.success('Signed in as Administrator');
      navigate('/');
    } catch (err: any) {
      const msg =
        err?.response?.data?.error?.message ??
        (err?.code === 'ECONNABORTED'
          ? 'Server is waking up — please wait a few seconds and try again.'
          : 'Login failed');
      setFormError(msg);
      toast.error(msg);
    }
  };

  return (
    <div className="min-h-screen bg-gradient-to-br from-brand-900 via-brand-800 to-slate-900 flex items-center justify-center p-4">
      <div className="bg-white rounded-2xl shadow-2xl w-full max-w-md overflow-hidden border border-gray-100">
        {/* Header */}
        <div className="bg-gradient-to-r from-brand-700 to-brand-800 p-6 text-white text-center relative">
          <div className="inline-flex items-center justify-center w-14 h-14 bg-white/10 backdrop-blur rounded-2xl mb-3 border border-white/20">
            <Clock className="w-8 h-8 text-white" />
          </div>
          <h1 className="text-2xl font-bold tracking-tight">AttendanceAI Portal</h1>
          <p className="text-sm text-brand-100 mt-1">
            Sign in with your Employee Code &amp; Passkey or Admin credentials
          </p>

          {/* Tab Selector */}
          <div className="flex bg-brand-950/40 p-1 rounded-xl mt-6 border border-white/10 max-w-xs mx-auto">
            <button
              type="button"
              onClick={() => {
                setAuthMethod('passkey');
                setFormError(null);
              }}
              className={`flex-1 py-2 px-3 text-xs font-semibold rounded-lg transition-all flex items-center justify-center gap-1.5 ${
                authMethod === 'passkey'
                  ? 'bg-white text-brand-900 shadow-md'
                  : 'text-brand-100 hover:text-white'
              }`}
            >
              <UserCheck size={14} className="text-brand-600" />
              Staff Code
            </button>
            <button
              type="button"
              onClick={() => {
                setAuthMethod('email');
                setFormError(null);
              }}
              className={`flex-1 py-2 px-3 text-xs font-semibold rounded-lg transition-all flex items-center justify-center gap-1.5 ${
                authMethod === 'email'
                  ? 'bg-white text-brand-900 shadow-md'
                  : 'text-brand-100 hover:text-white'
              }`}
            >
              <ShieldCheck size={14} />
              Admin Login
            </button>
          </div>
        </div>

        <div className="p-5 sm:p-7 space-y-5">
          {formError && (
            <div className="p-3 bg-rose-50 border border-rose-200 rounded-xl flex items-start gap-2.5 text-xs text-rose-800">
              <AlertCircle size={16} className="text-rose-600 shrink-0 mt-0.5" />
              <p className="font-medium leading-relaxed">{formError}</p>
            </div>
          )}

          {authMethod === 'passkey' ? (
            <form onSubmit={handlePasskeySubmit} className="space-y-4">
              <div className="p-3.5 rounded-xl bg-brand-50/70 border border-brand-100 text-xs text-brand-900">
                <p className="font-semibold">Team Member Sign-In</p>
                <p className="text-brand-700 mt-0.5 leading-relaxed">
                  Enter the <strong>Employee Code</strong> and short <strong>Passkey</strong> created by your Administrator.
                </p>
              </div>

              <div>
                <label className="block text-xs font-semibold text-gray-700 mb-1.5">
                  Employee Code
                </label>
                <input
                  type="text"
                  className="input text-sm font-mono tracking-wider"
                  value={employeeCode}
                  onChange={(e) => setEmployeeCode(e.target.value)}
                  placeholder="e.g. EMP001"
                  required
                  autoComplete="username"
                  autoFocus
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-gray-700 mb-1.5">
                  Short Passkey
                </label>
                <div className="relative">
                  <div className="absolute inset-y-0 left-0 pl-3 flex items-center pointer-events-none text-gray-400">
                    <KeyRound size={15} />
                  </div>
                  <input
                    type={showPasskey ? 'text' : 'password'}
                    className="input pl-9 pr-10 text-sm font-mono tracking-widest"
                    value={passkey}
                    onChange={(e) => setPasskey(e.target.value)}
                    placeholder="••••"
                    required
                    minLength={4}
                    autoComplete="current-password"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPasskey((v) => !v)}
                    aria-label={showPasskey ? 'Hide passkey' : 'Show passkey'}
                    className="absolute inset-y-0 right-0 pr-3 flex items-center text-gray-400 hover:text-gray-600"
                  >
                    {showPasskey ? <EyeOff size={16} /> : <Eye size={16} />}
                  </button>
                </div>
              </div>

              <button
                type="submit"
                className="btn-primary w-full py-2.5 text-sm font-semibold"
                disabled={isLoading}
              >
                {isLoading ? 'Signing in...' : 'Sign In with Code & Passkey'}
              </button>
            </form>
          ) : (
            <form onSubmit={handleEmailSubmit} className="space-y-4">
              <div className="bg-slate-50 border border-slate-200 rounded-xl p-3 text-xs text-slate-700">
                <p className="font-semibold text-slate-900">Single Administrator Access</p>
                <p className="mt-0.5 leading-relaxed">
                  Manage staff groups, Employee Codes, short Passkeys, schedules, and all time-in/out logs.
                </p>
              </div>

              <div>
                <label className="block text-xs font-semibold text-gray-700 mb-1.5">
                  Administrator Email
                </label>
                <input
                  type="email"
                  className="input text-sm"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="admin@company.com"
                  required
                  autoComplete="email"
                  autoFocus
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-gray-700 mb-1.5">
                  Password
                </label>
                <input
                  type="password"
                  className="input text-sm"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="••••••••"
                  required
                  autoComplete="current-password"
                />
              </div>

              <button
                type="submit"
                className="btn-primary w-full py-2.5 text-sm font-semibold"
                disabled={isLoading}
              >
                {isLoading ? 'Signing in...' : 'Sign In as Administrator'}
              </button>

              {!hasAdmin && (
                <p className="text-center text-xs text-gray-500 pt-1">
                  First time setting up?{' '}
                  <Link to="/register" className="font-semibold text-brand-600 hover:text-brand-700">
                    Create Administrator account
                  </Link>
                </p>
              )}
            </form>
          )}
        </div>
      </div>
    </div>
  );
}
