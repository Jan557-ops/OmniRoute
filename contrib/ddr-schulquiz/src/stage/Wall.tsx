import { useEffect, useState } from 'react';
import { currentPlayer } from '../game/engine';
import type { GameState } from '../game/types';

export function Clock() {
  const [now, setNow] = useState(() => new Date());
  useEffect(() => { const t = setInterval(() => setNow(new Date()), 1000); return () => clearInterval(t); }, []);
  const s = now.getSeconds();
  const m = now.getMinutes() + s / 60;
  const h = (now.getHours() % 12) + m / 60;
  return (
    <svg className="clock" viewBox="0 0 200 200" role="img" aria-label={`Schuluhr: ${now.toLocaleTimeString('de-DE', { hour: '2-digit', minute: '2-digit' })}`}>
      <defs>
        <radialGradient id="uhr" cx=".4" cy=".32"><stop offset="0" stopColor="#fffdf4" /><stop offset="1" stopColor="#e9e2cd" /></radialGradient>
        <linearGradient id="uhrrand" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stopColor="#8f938c" /><stop offset=".5" stopColor="#4c504b" /><stop offset="1" stopColor="#2b2e2a" /></linearGradient>
      </defs>
      <circle cx="100" cy="100" r="96" fill="url(#uhrrand)" />
      <circle cx="100" cy="100" r="85" fill="url(#uhr)" stroke="#2b2e2a" strokeWidth="1.5" />
      {Array.from({ length: 60 }, (_, i) => (
        <rect key={i} x={i % 5 ? 99.2 : 97.4} y="20" width={i % 5 ? 1.6 : 5.2} height={i % 5 ? 6 : 15} fill="#23241f" transform={`rotate(${i * 6} 100 100)`} />
      ))}
      <g fill="#1d1e1a">
        <rect x="96" y="52" width="8" height="58" rx="1" transform={`rotate(${h * 30} 100 100)`} />
        <rect x="97.3" y="28" width="5.4" height="84" rx="1" transform={`rotate(${m * 6} 100 100)`} />
      </g>
      <g fill="#a8322a" transform={`rotate(${s * 6} 100 100)`}><rect x="99.1" y="26" width="1.8" height="92" /><circle cx="100" cy="100" r="5" /></g>
      <path d="M38 62A74 74 0 0 1 100 26" fill="none" stroke="#fff" strokeOpacity=".55" strokeWidth="7" strokeLinecap="round" />
    </svg>
  );
}

export function WallBell({ ringing }: { ringing: boolean }) {
  return (
    <svg className={`wall-bell ${ringing ? 'ringing' : ''}`} viewBox="0 0 120 130" aria-hidden>
      <defs><radialGradient id="glocke" cx=".36" cy=".3"><stop offset="0" stopColor="#f3ede0" /><stop offset=".35" stopColor="#b9b5a8" /><stop offset="1" stopColor="#5c5a52" /></radialGradient></defs>
      <rect x="70" y="66" width="40" height="52" rx="3" fill="#5a3a1c" /><rect x="75" y="71" width="30" height="42" rx="2" fill="#6f4a26" />
      <g className="dome"><circle cx="52" cy="50" r="44" fill="url(#glocke)" stroke="#45433c" strokeWidth="2" /><circle cx="52" cy="50" r="6" fill="#45433c" /></g>
      <g className="hammer"><path d="M92 82L90 44" stroke="#33312b" strokeWidth="4" strokeLinecap="round" /><circle cx="95" cy="42" r="8" fill="#33312b" /></g>
    </svg>
  );
}

export function SeatPlan({ game }: { game: GameState }) {
  const active = game.phase !== 'players' ? currentPlayer(game)?.id : undefined;
  if (!game.players.length || game.title) return null;
  const at = Math.max(0, game.players.findIndex((p) => p.id === active));
  const MAX = 9;
  const from = Math.max(0, Math.min(at - 4, game.players.length - MAX));
  const shown = game.players.slice(from, from + MAX);
  return (
    <div className="seat-plan">
      <h3>Klassenliste</h3>
      <ul>
        {shown.map((p) => (
          <li key={p.id} className={p.id === active ? 'active' : ''}>
            <span>{p.name}</span><b>{p.graduated ? 'Abi' : p.grade}</b>
          </li>
        ))}
      </ul>
      {game.players.length > MAX && <p>und {game.players.length - MAX} weitere</p>}
    </div>
  );
}
