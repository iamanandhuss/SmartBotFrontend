import { useState, useEffect } from 'react';
import { useNavigate, Link } from 'react-router-dom';
import toast from 'react-hot-toast';
import { useAuthStore } from '../../store/auth.store';
import { apiGet, apiPost } from '../../services/api.client';
import { TelegramEmployee } from '../../types';
import { Send, KeyRound, ExternalLink, ArrowRight, CheckCircle2, Clock } from 'lucide-react';

export default function LoginPage() {
  const [authMethod, setAuthMethod] = useState<'telegram' | 'email'>('telegram');

  // Email state
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');

  // Telegram Code state
  const [telegramIdentifier, setTelegramIdentifier] = useState('');
  const [otpCode, setOtpCode] = useState('');
  const [codeSent, setCodeSent] = useState(false);
  const [targetTgId, setTargetTgId] = useState('');
  const [maskedId, setMaskedId] = useState('');
  const [isSendingCode, setIsSendingCode] = useState(false);

  // Linked Employees for Quick 1-Click Login
  const [linkedEmployees, setLinkedEmployees] = useState<TelegramEmployee[]>([]);

  const {
    login,
    quickLoginTelegram,
    loginWithTelegramCode,
    loginWithTelegramWidget,
    isLoading,
  } = useAuthStore();
  const navigate = useNavigate();

  // Load linked Telegram employees on mount
  useEffect(() => {
    async function loadEmployees() {
      try {
        const res = await apiGet<TelegramEmployee[]>('/auth/telegram/employees');
        setLinkedEmployees(res ?? []);
      } catch {
        // Non-blocking
      }
    }
    loadEmployees();
  }, []);

  // Mount Telegram Login Widget
  useEffect(() => {
    if (authMethod !== 'telegram') return;

    (window as any).onTelegramAuth = async (user: any) => {
      try {
        await loginWithTelegramWidget(user);
        toast.success(`Welcome, ${user.first_name}!`);
        navigate('/attendance');
      } catch (err: any) {
        toast.error(err?.response?.data?.error?.message ?? 'Telegram login failed');
      }
    };

    const container = document.getElementById('telegram-widget-container');
    if (container && !container.hasChildNodes()) {
      const script = document.createElement('script');
      script.async = true;
      script.src = 'https://telegram.org/js/telegram-widget.js?22';
      script.setAttribute('data-telegram-login', 'Chammandhibot');
      script.setAttribute('data-size', 'large');
      script.setAttribute('data-radius', '8');
      script.setAttribute('data-onauth', 'onTelegramAuth(user)');
      script.setAttribute('data-request-access', 'write');
      container.appendChild(script);
    }
  }, [authMethod, loginWithTelegramWidget, navigate]);

  // Handle traditional Email login
  const handleEmailSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await login(email, password);
      toast.success('Signed in successfully');
      navigate('/');
    } catch (err: any) {
      const msg = err?.response?.data?.error?.message ?? 'Login failed';
      toast.error(msg);
    }
  };

  // Handle Telegram 1-Click Quick Login
  const handleQuickLogin = async (employee: TelegramEmployee) => {
    if (!employee.telegramId) return;
    try {
      await quickLoginTelegram(employee.telegramId);
      toast.success(`Signed in as ${employee.name}`);
      navigate('/attendance');
    } catch (err: any) {
      toast.error(err?.response?.data?.error?.message ?? 'Quick login failed');
    }
  };

  // Step 1: Request 6-digit Code via Telegram Bot
  const handleSendCode = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!telegramIdentifier.trim()) {
      toast.error('Please enter your Telegram User ID or Username');
      return;
    }

    setIsSendingCode(true);
    try {
      const res = await apiPost<{
        success: boolean;
        message: string;
        telegramId: string;
        maskedId: string;
        debugCode?: string;
      }>('/auth/telegram/send-code', { identifier: telegramIdentifier.trim() });

      setTargetTgId(res.telegramId);
      setMaskedId(res.maskedId);
      setCodeSent(true);

      if (res.debugCode) {
        setOtpCode(res.debugCode);
        toast.success(`Code sent! (Dev code auto-filled: ${res.debugCode})`);
      } else {
        toast.success(res.message);
      }
    } catch (err: any) {
      toast.error(err?.response?.data?.error?.message ?? 'Failed to send login code');
    } finally {
      setIsSendingCode(false);
    }
  };

  // Step 2: Verify 6-digit code and sign in
  const handleVerifyCode = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!otpCode.trim() || otpCode.trim().length !== 6) {
      toast.error('Please enter the 6-digit code');
      return;
    }

    try {
      await loginWithTelegramCode(targetTgId, otpCode.trim());
      toast.success('Telegram authenticated successfully!');
      navigate('/attendance');
    } catch (err: any) {
      toast.error(err?.response?.data?.error?.message ?? 'Invalid or expired code');
    }
  };

  return (
    <div className="min-h-screen bg-gradient-to-br from-brand-900 via-brand-800 to-slate-900 flex items-center justify-center p-4">
      <div className="bg-white rounded-2xl shadow-2xl w-full max-w-lg overflow-hidden border border-gray-100">
        {/* Header */}
        <div className="bg-gradient-to-r from-brand-700 to-brand-800 p-6 text-white text-center relative">
          <div className="inline-flex items-center justify-center w-14 h-14 bg-white/10 backdrop-blur rounded-2xl mb-3 border border-white/20">
            <Clock className="w-8 h-8 text-white" />
          </div>
          <h1 className="text-2xl font-bold tracking-tight">AttendanceAI Portal</h1>
          <p className="text-sm text-brand-100 mt-1">
            Sign in to access your personal timesheet or management dashboard
          </p>

          {/* Tab Selector */}
          <div className="flex bg-brand-950/40 p-1 rounded-xl mt-6 border border-white/10 max-w-xs mx-auto">
            <button
              type="button"
              onClick={() => setAuthMethod('telegram')}
              className={`flex-1 py-2 px-3 text-xs font-semibold rounded-lg transition-all flex items-center justify-center gap-1.5 ${
                authMethod === 'telegram'
                  ? 'bg-white text-brand-900 shadow-md'
                  : 'text-brand-100 hover:text-white'
              }`}
            >
              <Send size={14} className="text-sky-500" />
              Telegram Login
            </button>
            <button
              type="button"
              onClick={() => setAuthMethod('email')}
              className={`flex-1 py-2 px-3 text-xs font-semibold rounded-lg transition-all flex items-center justify-center gap-1.5 ${
                authMethod === 'email'
                  ? 'bg-white text-brand-900 shadow-md'
                  : 'text-brand-100 hover:text-white'
              }`}
            >
              <KeyRound size={14} />
              Admin Email
            </button>
          </div>
        </div>

        <div className="p-4 sm:p-6 md:p-8">
          {authMethod === 'telegram' ? (
            <div className="space-y-5 sm:space-y-6">
              {/* Option 1: 1-Click Login for Linked Employees */}
              {linkedEmployees.length > 0 && (
                <div>
                  <div className="flex items-center justify-between mb-2">
                    <span className="text-[11px] sm:text-xs font-bold uppercase tracking-wider text-gray-500">
                      ⚡ Quick 1-Click Login
                    </span>
                    <span className="text-[11px] text-brand-600 bg-brand-50 font-medium px-2 py-0.5 rounded-full">
                      User-Wise
                    </span>
                  </div>
                  <div className="grid grid-cols-1 gap-2">
                    {linkedEmployees.map((emp) => (
                      <button
                        key={emp.id}
                        type="button"
                        onClick={() => handleQuickLogin(emp)}
                        disabled={isLoading}
                        className="flex items-center justify-between gap-2 p-3 rounded-xl border border-sky-100 bg-gradient-to-r from-sky-50/70 to-indigo-50/50 hover:from-sky-100 hover:to-indigo-100 transition-all text-left group"
                      >
                        <div className="flex items-center gap-3 min-w-0">
                          <div className="w-9 h-9 rounded-full bg-sky-600 text-white flex items-center justify-center font-bold text-sm shadow-sm shrink-0">
                            {emp.name.charAt(0).toUpperCase()}
                          </div>
                          <div className="min-w-0">
                            <p className="text-sm font-semibold text-gray-900 group-hover:text-brand-700 truncate">
                              {emp.name}
                            </p>
                            <p className="text-xs text-gray-500 truncate">
                              {emp.employeeCode} {emp.telegramUsername ? `• @${emp.telegramUsername}` : ''} • ID: {emp.telegramId}
                            </p>
                          </div>
                        </div>
                        <div className="flex items-center gap-1 text-xs font-medium text-sky-700 shrink-0 group-hover:translate-x-0.5 transition-transform">
                          <span>Log in</span>
                          <ArrowRight size={14} />
                        </div>
                      </button>
                    ))}
                  </div>
                </div>
              )}

              {/* Divider */}
              <div className="relative">
                <div className="absolute inset-0 flex items-center">
                  <div className="w-full border-t border-gray-200" />
                </div>
                <div className="relative flex justify-center text-xs">
                  <span className="bg-white px-3 text-gray-400 font-medium">
                    Or Sign In with Telegram Bot Code
                  </span>
                </div>
              </div>

              {/* Option 2: 6-Digit Telegram Bot Code */}
              {!codeSent ? (
                <form onSubmit={handleSendCode} className="space-y-4">
                  <div>
                    <label className="block text-xs font-semibold text-gray-700 mb-1.5">
                      Telegram Username or Telegram User ID
                    </label>
                    <div className="relative">
                      <div className="absolute inset-y-0 left-0 pl-3 flex items-center pointer-events-none text-gray-400">
                        <Send size={16} />
                      </div>
                      <input
                        type="text"
                        className="input pl-9 text-sm"
                        placeholder="e.g. 7990298975 or @username"
                        value={telegramIdentifier}
                        onChange={(e) => setTelegramIdentifier(e.target.value)}
                        required
                      />
                    </div>
                    <p className="text-[11px] text-gray-500 mt-1 flex items-center gap-1">
                      <span>Don't know your ID? Open</span>
                      <a
                        href="https://t.me/Chammandhibot"
                        target="_blank"
                        rel="noreferrer"
                        className="text-sky-600 font-semibold hover:underline inline-flex items-center gap-0.5"
                      >
                        @Chammandhibot <ExternalLink size={10} />
                      </a>
                      <span>and type <code>/login</code></span>
                    </p>
                  </div>

                  <button
                    type="submit"
                    className="btn-primary w-full py-2.5 text-sm bg-sky-600 hover:bg-sky-700 flex items-center justify-center gap-2"
                    disabled={isSendingCode || isLoading}
                  >
                    <Send size={16} />
                    {isSendingCode ? 'Sending Code to Telegram...' : 'Send 6-Digit Login Code'}
                  </button>
                </form>
              ) : (
                <form onSubmit={handleVerifyCode} className="space-y-4">
                  <div className="p-3 bg-sky-50 border border-sky-200 rounded-xl flex items-start gap-3">
                    <CheckCircle2 size={18} className="text-sky-600 shrink-0 mt-0.5" />
                    <div className="text-xs text-sky-800">
                      <p className="font-semibold">Code sent to Telegram ({maskedId})</p>
                      <p className="text-sky-700 mt-0.5">
                        Open your chat with <strong>@Chammandhibot</strong> to get your 6-digit code.
                      </p>
                    </div>
                  </div>

                  <div>
                    <label className="block text-xs font-semibold text-gray-700 mb-1.5">
                      Enter 6-Digit Code
                    </label>
                    <input
                      type="text"
                      className="input text-center text-xl tracking-[0.4em] font-mono font-bold"
                      placeholder="••••••"
                      maxLength={6}
                      value={otpCode}
                      onChange={(e) => setOtpCode(e.target.value.replace(/\D/g, ''))}
                      required
                      autoFocus
                    />
                  </div>

                  <div className="flex gap-2">
                    <button
                      type="button"
                      onClick={() => setCodeSent(false)}
                      className="btn-secondary flex-1 py-2 text-xs"
                    >
                      Back
                    </button>
                    <button
                      type="submit"
                      className="btn-primary flex-[2] py-2.5 text-sm bg-sky-600 hover:bg-sky-700"
                      disabled={isLoading || otpCode.length !== 6}
                    >
                      {isLoading ? 'Verifying...' : 'Verify & Log In'}
                    </button>
                  </div>
                </form>
              )}

              {/* Option 3: Official Telegram Login Widget Container */}
              <div className="pt-2 text-center">
                <div id="telegram-widget-container" className="inline-block" />
              </div>
            </div>
          ) : (
            /* Traditional Admin Email Login */
            <form onSubmit={handleEmailSubmit} className="space-y-4">
              <div>
                <label className="block text-xs font-semibold text-gray-700 mb-1.5">
                  Admin Email
                </label>
                <input
                  type="email"
                  className="input text-sm"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="admin@attendance.com"
                  required
                  autoComplete="email"
                />
              </div>

              <div>
                <div className="flex items-center justify-between mb-1.5">
                  <label className="block text-xs font-semibold text-gray-700">Password</label>
                </div>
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

              <div className="bg-gray-50 border border-gray-200 rounded-lg p-2.5 text-xs text-gray-600">
                <p className="font-medium text-gray-700">Administrator Access</p>
                <p className="mt-0.5">Sign in with your administrator email and password configured in the portal.</p>
              </div>

              <button
                type="submit"
                className="btn-primary w-full py-2.5 text-sm"
                disabled={isLoading}
              >
                {isLoading ? 'Signing in...' : 'Sign in as Administrator'}
              </button>

              <p className="text-center text-xs text-gray-500 pt-2">
                Need an account?{' '}
                <Link to="/register" className="font-semibold text-brand-600 hover:text-brand-700">
                  Register new user
                </Link>
              </p>
            </form>
          )}
        </div>
      </div>
    </div>
  );
}
