import { useState, useEffect, useRef } from 'react';
import { useNavigate, Link, useSearchParams } from 'react-router-dom';
import toast from 'react-hot-toast';
import { useAuthStore } from '../../store/auth.store';
import { apiPost } from '../../services/api.client';
import { Send, KeyRound, ExternalLink, CheckCircle2, Clock, AlertCircle, Bot } from 'lucide-react';

const BOT_USERNAME = 'Chammandhibot';
const BOT_LOGIN_DEEP_LINK = `https://t.me/${BOT_USERNAME}?start=login`;

export default function LoginPage() {
  const [authMethod, setAuthMethod] = useState<'telegram' | 'email'>('telegram');
  const [searchParams, setSearchParams] = useSearchParams();
  const autoVerifyHandledRef = useRef(false);

  // Email state
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');

  // Telegram Code state
  const [telegramIdentifier, setTelegramIdentifier] = useState('');
  const [otpCode, setOtpCode] = useState('');
  const [telegramStep, setTelegramStep] = useState<'choose' | 'verify'>('choose');
  const [targetTgId, setTargetTgId] = useState('');
  const [maskedId, setMaskedId] = useState('');
  const [isSendingCode, setIsSendingCode] = useState(false);
  const [sendError, setSendError] = useState<string | null>(null);

  const {
    login,
    loginWithTelegramCode,
    loginWithTelegramWidget,
    isLoading,
  } = useAuthStore();
  const navigate = useNavigate();

  // Auto-verify 1-tap login link opened from Telegram (?tgId=...&code=...)
  useEffect(() => {
    const urlCode = searchParams.get('code')?.trim() || '';
    const urlTgId = searchParams.get('tgId')?.trim() || '';
    if (!/^\d{6}$/.test(urlCode) || autoVerifyHandledRef.current) return;

    autoVerifyHandledRef.current = true;
    setAuthMethod('telegram');
    setTargetTgId(urlTgId);
    setOtpCode(urlCode);
    setTelegramStep('verify');
    setSendError(null);
    setSearchParams({}, { replace: true });

    (async () => {
      try {
        await loginWithTelegramCode({
          code: urlCode,
          ...(urlTgId ? { telegramId: urlTgId } : {}),
        });
        toast.success('Signed in via Telegram!');
        navigate('/attendance', { replace: true });
      } catch (err: any) {
        const msg =
          err?.response?.data?.error?.message ??
          'Login link expired or already used. Please request a fresh code.';
        setSendError(msg);
        toast.error(msg);
      }
    })();
  }, [searchParams, setSearchParams, loginWithTelegramCode, navigate]);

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
      script.setAttribute('data-telegram-login', BOT_USERNAME);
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

  // Request 6-digit Code via Telegram Bot
  const handleSendCode = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleaned = telegramIdentifier.trim();
    if (!cleaned) {
      toast.error('Please enter your Telegram User ID, @username, or linked phone number');
      return;
    }

    setSendError(null);
    setIsSendingCode(true);
    try {
      const res = await apiPost<{
        success: boolean;
        delivered: boolean;
        message: string;
        telegramId: string;
        maskedId: string;
      }>('/auth/telegram/send-code', { identifier: cleaned });

      if (!res.delivered) {
        throw new Error(res.message || 'Could not deliver code on Telegram.');
      }

      setTargetTgId(res.telegramId);
      setMaskedId(res.maskedId);
      setOtpCode('');
      setTelegramStep('verify');
      toast.success(res.message);
    } catch (err: any) {
      const msg =
        err?.response?.data?.error?.message ??
        err?.message ??
        'Could not send login code to Telegram';
      setSendError(msg);
      toast.error(msg);
    } finally {
      setIsSendingCode(false);
    }
  };

  // Verify 6-digit code and sign in
  const handleVerifyCode = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleanCode = otpCode.trim();
    if (!/^\d{6}$/.test(cleanCode)) {
      toast.error('Please enter a valid 6-digit code');
      return;
    }

    setSendError(null);
    try {
      await loginWithTelegramCode({
        code: cleanCode,
        ...(targetTgId ? { telegramId: targetTgId } : {}),
      });
      toast.success('Telegram authenticated successfully!');
      navigate('/attendance');
    } catch (err: any) {
      const msg = err?.response?.data?.error?.message ?? 'Invalid or expired code';
      setSendError(msg);
      toast.error(msg);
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
              {/* Primary Recommended Flow: Open Bot Directly (No ID Required) */}
              <div className="rounded-xl border border-sky-200 bg-gradient-to-br from-sky-50 to-indigo-50/70 p-4 space-y-3">
                <div className="flex items-start gap-3">
                  <div className="w-9 h-9 rounded-xl bg-sky-600 text-white flex items-center justify-center shrink-0 shadow-sm">
                    <Bot size={18} />
                  </div>
                  <div className="min-w-0">
                    <p className="text-xs sm:text-sm font-bold text-gray-900">
                      Sign In with @{BOT_USERNAME}
                    </p>
                    <p className="text-[11px] sm:text-xs text-gray-600 mt-0.5 leading-relaxed">
                      Tap below to open our Telegram bot, press <strong>Start</strong> (or send <code>/login</code>), and get a 1-tap sign-in link or 6-digit code.
                    </p>
                  </div>
                </div>

                <div className="flex flex-col sm:flex-row gap-2">
                  <a
                    href={BOT_LOGIN_DEEP_LINK}
                    target="_blank"
                    rel="noreferrer"
                    onClick={() => {
                      setSendError(null);
                      setTargetTgId('');
                      setMaskedId('');
                      setTelegramStep('verify');
                    }}
                    className="btn-primary flex-1 py-2.5 text-xs sm:text-sm bg-sky-600 hover:bg-sky-700 inline-flex items-center justify-center gap-1.5"
                  >
                    <Send size={15} />
                    <span>Open @{BOT_USERNAME} &amp; Get Code</span>
                    <ExternalLink size={13} />
                  </a>
                  {telegramStep === 'choose' && (
                    <button
                      type="button"
                      onClick={() => {
                        setSendError(null);
                        setTargetTgId('');
                        setMaskedId('');
                        setTelegramStep('verify');
                      }}
                      className="btn-secondary py-2.5 px-3 text-xs font-semibold shrink-0"
                    >
                      I Already Have a Code
                    </button>
                  )}
                </div>
              </div>

              {sendError && (
                <div className="p-3 bg-rose-50 border border-rose-200 rounded-xl flex items-start gap-2.5 text-xs text-rose-800">
                  <AlertCircle size={16} className="text-rose-600 shrink-0 mt-0.5" />
                  <div className="space-y-1.5">
                    <p className="font-medium leading-relaxed">{sendError}</p>
                    <a
                      href={BOT_LOGIN_DEEP_LINK}
                      target="_blank"
                      rel="noreferrer"
                      className="inline-flex items-center gap-1 text-rose-700 font-bold hover:underline"
                    >
                      Open @{BOT_USERNAME} in Telegram <ExternalLink size={11} />
                    </a>
                  </div>
                </div>
              )}

              {/* Option 2: Request Code to Linked Account OR Enter 6-Digit Code */}
              {telegramStep === 'choose' ? (
                <>
                  <div className="relative">
                    <div className="absolute inset-0 flex items-center">
                      <div className="w-full border-t border-gray-200" />
                    </div>
                    <div className="relative flex justify-center text-xs">
                      <span className="bg-white px-3 text-gray-400 font-medium">
                        Or Request Code to Linked Account
                      </span>
                    </div>
                  </div>

                  <form onSubmit={handleSendCode} className="space-y-3.5">
                    <div>
                      <label className="block text-xs font-semibold text-gray-700 mb-1.5">
                        Telegram @username, User ID, or Linked Phone
                      </label>
                      <div className="relative">
                        <div className="absolute inset-y-0 left-0 pl-3 flex items-center pointer-events-none text-gray-400">
                          <Send size={16} />
                        </div>
                        <input
                          type="text"
                          className="input pl-9 text-sm"
                          placeholder="e.g. @username, 7990298975, or linked phone"
                          value={telegramIdentifier}
                          onChange={(e) => setTelegramIdentifier(e.target.value)}
                          required
                        />
                      </div>
                      <p className="text-[11px] text-gray-500 mt-1.5 leading-relaxed">
                        Telegram bots can only message accounts that already pressed <strong>Start</strong> on <strong>@{BOT_USERNAME}</strong> (and tapped <em>📱 Link Phone Number</em> if logging in by phone).
                      </p>
                    </div>

                    <button
                      type="submit"
                      className="btn-secondary w-full py-2.5 text-sm font-semibold flex items-center justify-center gap-2 border-sky-200 text-sky-700 hover:bg-sky-50"
                      disabled={isSendingCode || isLoading}
                    >
                      <Send size={15} />
                      {isSendingCode ? 'Sending Code to Telegram...' : 'Send 6-Digit Code'}
                    </button>
                  </form>
                </>
              ) : (
                <form onSubmit={handleVerifyCode} className="space-y-4">
                  <div className="p-3 bg-sky-50 border border-sky-200 rounded-xl flex items-start gap-3">
                    <CheckCircle2 size={18} className="text-sky-600 shrink-0 mt-0.5" />
                    <div className="text-xs text-sky-800">
                      <p className="font-semibold">
                        {maskedId
                          ? `Code sent to Telegram (${maskedId})`
                          : `Enter your 6-digit code from @${BOT_USERNAME}`}
                      </p>
                      <p className="text-sky-700 mt-0.5">
                        {maskedId
                          ? `Check your Telegram chat with @${BOT_USERNAME} for your 6-digit verification code.`
                          : `In Telegram, tap Start or send /login to @${BOT_USERNAME}, then paste the 6-digit code below.`}
                      </p>
                    </div>
                  </div>

                  <div>
                    <label className="block text-xs font-semibold text-gray-700 mb-1.5">
                      6-Digit Verification Code
                    </label>
                    <input
                      type="text"
                      inputMode="numeric"
                      autoComplete="one-time-code"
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
                      onClick={() => {
                        setTelegramStep('choose');
                        setTargetTgId('');
                        setMaskedId('');
                        setOtpCode('');
                        setSendError(null);
                      }}
                      className="btn-secondary flex-1 py-2.5 text-xs"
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
