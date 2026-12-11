import { useRef, useState } from 'react';
import type { ConfirmationResult } from 'firebase/auth';
import { phoneAuth, RecaptchaVerifier, signInWithPhoneNumber, signOut } from '../lib/phone-auth';

type SessionUser = { uid: string; email: string; displayName: string };
type Props = { onAuthComplete: (user: SessionUser) => void };

export function PhonePinAuth({ onAuthComplete }: Props) {
  const [mode, setMode] = useState<'login' | 'register'>('login');
  const [phone, setPhone] = useState('');
  const [pin, setPin] = useState('');
  const [name, setName] = useState('');
  const [code, setCode] = useState('');
  const [confirmation, setConfirmation] = useState<ConfirmationResult | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const verifier = useRef<RecaptchaVerifier | null>(null);

  const sendCode = async () => {
    setError('');
    setBusy(true);
    try {
      if (!/^\\+[1-9]\\d{7,14}$/.test(phone.trim())) {
        throw new Error('Andika nimero mu buryo mpuzamahanga, urugero +2507XXXXXXXX.');
      }
      verifier.current?.clear();
      verifier.current = new RecaptchaVerifier(phoneAuth, 'phone-recaptcha', { size: 'normal' });
      const result = await signInWithPhoneNumber(phoneAuth, phone.trim(), verifier.current);
      setConfirmation(result);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Ntibyashobotse kohereza OTP.');
      verifier.current?.clear();
      verifier.current = null;
    } finally {
      setBusy(false);
    }
  };

  const verifyAndRegister = async () => {
    setError('');
    setBusy(true);
    try {
      if (!/^\\d{6,8}$/.test(pin)) throw new Error('PIN igomba kuba imibare 6 kugeza kuri 8.');
      if (!/^\\d{6}$/.test(code.trim())) throw new Error('Andika OTP y’imibare 6.');
      if (!confirmation) throw new Error('Banza usabe OTP.');
      const credential = await confirmation.confirm(code.trim());
      const idToken = await credential.user.getIdToken();
      const response = await fetch('/api/auth/phone-pin/register', {
        method: 'POST',
        credentials: 'include',
        headers: {
          Authorization: `Bearer ${idToken}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({ pin, displayName: name }),
      });
      const data = (await response.json()) as { error?: string; user?: SessionUser };
      if (!response.ok || !data.user) throw new Error(data.error || 'Ntibyashobotse kubika konti.');
      await signOut(phoneAuth);
      onAuthComplete(data.user);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Kugenzura OTP byanze.');
    } finally {
      setBusy(false);
    }
  };

  const login = async () => {
    setError('');
    setBusy(true);
    try {
      const response = await fetch('/api/auth/phone-pin/login', {
        method: 'POST',
        credentials: 'include',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ phoneNumber: phone.trim(), pin }),
      });
      const data = (await response.json()) as { error?: string; user?: SessionUser };
      if (!response.ok || !data.user) throw new Error(data.error || 'Nimero cyangwa PIN si byo.');
      onAuthComplete(data.user);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Kwinjira byanze.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <section className="space-y-4 border-t border-slate-100 pt-5">
      <div className="flex items-center justify-between gap-3">
        <h2 className="text-sm font-semibold text-slate-900">Koresha nimero ya telefone</h2>
        <div className="flex rounded-lg bg-slate-100 p-1 text-xs">
          <button type="button" onClick={() => { setMode('login'); setConfirmation(null); setError(''); }} className={`rounded-md px-3 py-1.5 ${mode === 'login' ? 'bg-white shadow-sm text-slate-900' : 'text-slate-500'}`}>Kwinjira</button>
          <button type="button" onClick={() => { setMode('register'); setConfirmation(null); setError(''); }} className={`rounded-md px-3 py-1.5 ${mode === 'register' ? 'bg-white shadow-sm text-slate-900' : 'text-slate-500'}`}>Kwiyandikisha</button>
        </div>
      </div>
      {mode === 'register' && (
        <input value={name} onChange={(e) => setName(e.target.value)} placeholder="Amazina yawe" className="w-full rounded-xl border border-slate-200 px-3 py-3 text-sm outline-none focus:border-slate-400" />
      )}
      <input value={phone} onChange={(e) => setPhone(e.target.value)} placeholder="Nimero, urugero +2507..." inputMode="tel" autoComplete="tel" className="w-full rounded-xl border border-slate-200 px-3 py-3 text-sm outline-none focus:border-slate-400" />
      {mode === 'login' ? (
        <>
          <input value={pin} onChange={(e) => setPin(e.target.value)} placeholder="PIN yawe (imibare 6–8)" type="password" inputMode="numeric" autoComplete="current-password" className="w-full rounded-xl border border-slate-200 px-3 py-3 text-sm outline-none focus:border-slate-400" />
          <button type="button" disabled={busy} onClick={() => void login()} className="w-full rounded-xl bg-slate-900 px-4 py-3 text-sm font-semibold text-white disabled:opacity-50">{busy ? 'Birimo...' : 'Injira ukoresheje PIN'}</button>
        </>
      ) : (
        <>
          {!confirmation ? (
            <button type="button" disabled={busy} onClick={() => void sendCode()} className="w-full rounded-xl bg-slate-900 px-4 py-3 text-sm font-semibold text-white disabled:opacity-50">{busy ? 'Birimo kohereza...' : 'Ohereza OTP kuri SMS'}</button>
          ) : (
            <>
              <input value={code} onChange={(e) => setCode(e.target.value)} placeholder="OTP y’imibare 6" inputMode="numeric" autoComplete="one-time-code" className="w-full rounded-xl border border-slate-200 px-3 py-3 text-sm outline-none focus:border-slate-400" />
              <input value={pin} onChange={(e) => setPin(e.target.value)} placeholder="Hitamo PIN (imibare 6–8)" type="password" inputMode="numeric" autoComplete="new-password" className="w-full rounded-xl border border-slate-200 px-3 py-3 text-sm outline-none focus:border-slate-400" />
              <button type="button" disabled={busy} onClick={() => void verifyAndRegister()} className="w-full rounded-xl bg-slate-900 px-4 py-3 text-sm font-semibold text-white disabled:opacity-50">{busy ? 'Birimo kugenzura...' : 'Emeza nimero kandi ubike PIN'}</button>
            </>
          )}
          <p className="text-xs leading-relaxed text-slate-500">OTP ikoreshwa rimwe gusa mu kwemeza nimero igihe wiyandikisha. Nyuma winjira ukoresheje PIN.</p>
        </>
      )}
      <div id="phone-recaptcha" />
      {error && <p role="alert" className="rounded-lg bg-rose-50 p-3 text-xs text-rose-700">{error}</p>}
    </section>
  );
}
