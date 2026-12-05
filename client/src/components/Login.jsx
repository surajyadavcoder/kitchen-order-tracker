import { useState } from 'react';
import { api } from '../api.js';

export default function Login({ onLogin }) {
  const [mode, setMode] = useState('login');
  const [form, setForm] = useState({ name: '', email: '', password: '' });
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const set = (k) => (e) => setForm({ ...form, [k]: e.target.value });

  async function submit(e) {
    e.preventDefault();
    setError('');
    setBusy(true);
    try {
      const path = mode === 'login' ? '/auth/login' : '/auth/register';
      const body = mode === 'login' ? { email: form.email, password: form.password } : form;
      onLogin(await api(path, { method: 'POST', body }));
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <form className="login card" onSubmit={submit}>
      <h1>Kitchen Order Tracker</h1>
      <p className="muted">
        {mode === 'login' ? 'Log in to your restaurant account.' : 'Set up the first (admin) account for your restaurant.'}
      </p>
      {mode === 'register' && (
        <input placeholder="Your name" value={form.name} onChange={set('name')} required minLength={2} />
      )}
      <input type="email" placeholder="Email" value={form.email} onChange={set('email')} required autoComplete="username" />
      <input type="password" placeholder="Password (8+ characters)" value={form.password} onChange={set('password')} required minLength={8} autoComplete={mode === 'login' ? 'current-password' : 'new-password'} />
      {error && <div className="error" role="alert">{error}</div>}
      <button className="primary" disabled={busy}>{mode === 'login' ? 'Log in' : 'Create admin account'}</button>
      <button type="button" className="link" onClick={() => { setMode(mode === 'login' ? 'register' : 'login'); setError(''); }}>
        {mode === 'login' ? 'First time? Create the admin account' : 'Back to log in'}
      </button>
    </form>
  );
}
