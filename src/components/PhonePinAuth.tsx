import { useRef, useState } from 'react';
import type { ConfirmationResult } from 'firebase/auth';
import { auth, authFetch, RecaptchaVerifier, signInWithCustomToken, signInWithPhoneNumber, signInWithPhonePin } from '../lib/firebase';

type Props = { onRegistrationStart: () => void; onRegistrationComplete: () => void };

export function PhonePinAuth({ onRegistrationStart, onRegistrationComplete }: Props) {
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
      if (!/^\+[1-9]\d{7,14}$/.test(phone.trim())) {
        throw new Error('Koresha nimero mpuzamahanga, urugero: +2507XXXXXXXX.');
      }
      verifier.current?.clear();
      verifier.current = new RecaptchaVerifier(auth, 'phone-recaptcha', { size: 'normal' });
      const result = await signInWithPhoneNumber(auth, phone.trim(), verifier.current);
      setConfirmation(result);
      onRegistrationStart();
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
      if (!/^\d{6,8}$/.test(pin)) throw new Error('PIN igomba kuba imibare 6 kugeza kuri 8.');
      if (!/^\d{6}$/.test(code.trim())) throw new Error('Andika OTP y’imibare 6.');
      if (!confirmation) throw new Error('Banza usabe OTP.');
      await confirmation.confirm(code.trim());
      const response = await authFetch('/api/auth/phone-pin/set', {
        method: 'POST',
        body: JSON.stringify({ pin, displayName: name }),
      });
      const data = (await response.json()) as { error?: string; token?: string };
      if (!response.ok || !data.token) throw new Error(data.error || 'Ntibyashobotse kubika PIN.');
      await signInWithCustomToken(auth, data.token);
      onRegistrationComplete();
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
      await signInWithPhonePin(phone.trim(), pin);
      onRegistrationComplete();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Kwinjira byanze.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <section className="space-y-4 border-t border-slate-100 pt-5">
      <div className="flex items-center justify-between gap-3">
        <h2 className="text-sm font-semibold text-slate-900">Kwinjira ukoresheje telefone</h2>
        <div className="flex rounded-lg bg-slate-100 p-1 text-xs">
          <button type="button" onClick={() => { setMode('login'); setConfirmation(null); setError(''); }} className={`rounded-md px-3 py-1.5 ${mode === 'login' ? 'bg-white shadow-sm text-slate-900' : 'text-slate-500'}`}>Kwinjira</button>
          <button type="button" onClick={() => { setMode('register'); setConfirmation(null); setError(''); }} className={`rounded-md px-3 py-1.5 ${mode === 'register' ? 'bg-white shadow-sm text-slate-900' : 'text-slate-500'}`}>Kwiyandikisha</button>
        </div>
      </div>

      {mode === 'register' && (
        <input value={name} onChange={(e) => setName(e.target.value)} placeholder="Amazina yawe" className="w-full rounded-xl border border-slate-200 px-3 py-3 text-sm outline-none focus:border-slate-400" />
      )}
      <input value={phone} onChange={(e) => setPhone(e.target.value)} placeholder="Nimero ya telefone, urugero +2507..." inputMode="tel" autoComplete="tel" className="w-full rounded-xl border border-slate-200 px-3 py-3 text-sm outline-none focus:border-slate-400" />

      {mode === 'login' ? (
        <>
          <input value={pin} onChange={(e) => setPin(e.target.value)} placeholder="PIN yawe" type="password" inputMode="numeric" autoComplete="current-password" className="w-full rounded-xl border border-slate-200 px-3 py-3 text-sm outline-none focus:border-slate-400" />
          <button type="button" disabled={busy} onClick={() => void login()} className="w-full rounded-xl bg-slate-900 px-4 py-3 text-sm font-semibold text-white disabled:opacity-50">{busy ? 'Birimo...' : 'Komeza ukoresheje PIN'}</button>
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
