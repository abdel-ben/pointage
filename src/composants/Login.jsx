import { useState } from 'react';
import { sb } from '../lib/supabase.js';

export default function Login({ error, onLoggedIn }) {
  const [email, setEmail] = useState(''), [pass, setPass] = useState(''), [err, setErr] = useState('');
  async function submit(e) {
    e.preventDefault(); setErr('');
    if (!sb) return setErr(error);
    const { error: e2 } = await sb.auth.signInWithPassword({ email: email.trim(), password: pass });
    if (e2) return setErr('E-mail ou mot de passe incorrect.');
    setPass(''); onLoggedIn();
  }
  return <form id="login" onSubmit={submit}>
    <h1>Pointage chantier</h1>
    <input type="email" placeholder="E-mail" autoComplete="username" autoCapitalize="none" required
           value={email} onChange={e => setEmail(e.target.value)} />
    <input type="password" placeholder="Mot de passe" autoComplete="current-password" required
           value={pass} onChange={e => setPass(e.target.value)} />
    <button className="primary" type="submit">Se connecter</button>
    <p className="err">{err || error}</p>
  </form>;
}
