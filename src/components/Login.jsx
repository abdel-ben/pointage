import { useState } from 'react';
import { sb } from '../lib/supabase.js';

export default function Login({ error, onLoggedIn }) {
  const [email, setEmail] = useState(''), [password, setPassword] = useState(''), [message, setMessage] = useState('');
  async function submit(e) {
    e.preventDefault(); setMessage('');
    if (!sb) return setMessage(error);
    const { error: signInError } = await sb.auth.signInWithPassword({ email: email.trim(), password });
    if (signInError) return setMessage('E-mail ou mot de passe incorrect.');
    setPassword(''); onLoggedIn();
  }
  return <form id="login" onSubmit={submit}>
    <h1>Pointage chantier</h1>
    <input type="email" placeholder="E-mail" autoComplete="username" autoCapitalize="none" required
           value={email} onChange={e => setEmail(e.target.value)} />
    <input type="password" placeholder="Mot de passe" autoComplete="current-password" required
           value={password} onChange={e => setPassword(e.target.value)} />
    <button className="primary" type="submit">Se connecter</button>
    <p className="err">{message || error}</p>
  </form>;
}
