import { progress, standings } from '../game/engine';
import { MAX_GRADE } from '../game/subjects';
import type { GameState } from '../game/types';

export function ClassBook({ game }: { game: GameState }) {
  const list = standings(game);
  return (
    <div className="book">
      <header><h2>Klassenbuch</h2><p>Stand vom {new Date().toLocaleDateString('de-DE')}</p></header>
      {!list.length ? <p className="book-empty">Noch ist niemand eingeschult.</p> : (
        <div className="book-scroll">
          <table>
            <thead><tr><th>Platz</th><th>Schüler</th><th>Klasse</th><th className="wide">Fortschritt bis zur 12. Klasse</th><th>Bestanden</th><th>Fehl&shy;versuche</th><th>Richtig</th><th>Falsch</th></tr></thead>
            <tbody>
              {list.map((p, i) => (
                <tr key={p.id}>
                  <td>{i + 1}</td>
                  <td className="hand-ink">{p.name}</td>
                  <td>{p.graduated ? 'Abitur' : p.grade}</td>
                  <td className="wide">
                    <div className="boxes" role="img" aria-label={`${progress(p)} von ${MAX_GRADE} Klassen geschafft`}>
                      {Array.from({ length: MAX_GRADE }, (_, k) => <i key={k} className={k < progress(p) ? 'on' : k === progress(p) && !p.graduated ? 'now' : ''}>{k + 1}</i>)}
                    </div>
                  </td>
                  <td>{p.passed.length}</td><td className={p.failed.length ? 'red' : ''}>{p.failed.length}</td><td>{p.correct}</td><td className={p.wrong ? 'red' : ''}>{p.wrong}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
