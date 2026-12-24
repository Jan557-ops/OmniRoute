import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { audio } from '../audio/AudioManager';
import { blockedSubjects, currentPlayer } from '../game/engine';
import { ClassBook } from '../host/ClassBook';
import { act, bootFx, useGame, useShell } from '../store/store';
import { BoardSurface } from './BoardSurface';
import { ExamBoard, PlayersBoard, SubjectBoard, TitleBoard, type TitleActions } from './Boards';
import { Certificate, EndBoard, Graduation } from './Certificate';
import { Clock, SeatPlan, WallBell } from './Wall';
import { WrongFx, type Shake } from './WrongFx';

export function Stage(props: TitleActions & { dock?: React.ReactNode }) {
  const game = useGame();
  const { role } = useShell();
  const room = useRef<HTMLDivElement>(null);
  const [firstFx] = useState(bootFx);
  const [doneFx, setDoneFx] = useState(bootFx);
  const [ringing, setRinging] = useState(false);
  const { fx, exam } = game;
  const fresh = fx.id > firstFx;
  const player = currentPlayer(game);

  const shake: Shake = useCallback((strength, ms) => {
    const frames = Array.from({ length: 12 }, (_, i) => {
      const k = (1 - i / 11) * strength;
      return { transform: `translate(${(Math.random() - 0.5) * 5.4 * k}rem, ${(Math.random() - 0.5) * 4.2 * k}rem) rotate(${(Math.random() - 0.5) * 2 * k}deg) scale(${1 + 0.02 * k})` };
    });
    room.current?.animate([...frames, { transform: 'none' }], { duration: ms, easing: 'linear' });
  }, []);

  // Klänge und Klingel, die nicht an eine sichtbare Animation gebunden sind.
  const heard = useRef(bootFx);
  useEffect(() => {
    if (fx.id <= heard.current) return;
    heard.current = fx.id;
    if (fx.type === 'bell') audio.play('glocke');
    if (fx.type === 'correct') audio.play('richtig');
    // Ohne Animation fehlt der Stempelaufschlag, der die Klingel sonst auslöst.
    if ((fx.type === 'certificate' || fx.type === 'graduation') && !game.settings.animations) audio.play('glocke');
    if (fx.type === 'bell' || fx.type === 'certificate' || fx.type === 'graduation') {
      const wait = !game.settings.animations || fx.type === 'bell' ? 0 : fx.type === 'certificate' ? 1350 : 2900;
      const on = setTimeout(() => setRinging(true), wait);
      const off = setTimeout(() => setRinging(false), wait + 2400);
      return () => { clearTimeout(on); clearTimeout(off); setRinging(false); };
    }
  }, [fx.id, fx.type, game.settings.animations]);

  useEffect(() => { audio.configure(game.settings); }, [game.settings]);
  useEffect(() => { audio.setMusic(!game.paused); return () => audio.setMusic(false); }, [game.paused]);

  const skipSeen = useRef(game.skipAnim);
  useEffect(() => {
    if (game.skipAnim !== skipSeen.current) { skipSeen.current = game.skipAnim; setDoneFx(fx.id); }
  }, [game.skipAnim, fx.id]);

  const view = useMemo(() => {
    if (game.title) return { id: 'titel', node: <TitleBoard {...props} canContinue={game.players.length > 0} /> };
    if (game.phase === 'end') return { id: `ende${game.turn}`, node: <EndBoard game={game} /> };
    if (game.phase === 'players') return { id: `einschulung${game.turn}`, node: <PlayersBoard players={game.players} /> };
    if (exam) return { id: `f:${exam.id}:${exam.question.id}`, node: <ExamBoard exam={exam} name={player?.name ?? ''} late={fx.type === 'wrong' && fx.id > firstFx && game.settings.animations && fx.variant !== 'plain'} /> };
    if (player) return { id: `t:${game.turn}`, node: <SubjectBoard player={player} blocked={blockedSubjects(game, player)} turn={game.turn} /> };
    return { id: 'leer', node: null };
  }, [game, exam, player, firstFx]); // eslint-disable-line react-hooks/exhaustive-deps

  const wrong = fx.type === 'wrong' && fresh && doneFx < fx.id && game.phase === 'exam' && !game.title;
  const paper = !game.title && (game.phase === 'certificate' || game.phase === 'graduation');
  return (
    <div className={`stage ${role} ${props.dock ? 'with-dock' : ''}`}>
      <div className="room" ref={room}>
        <div className="blackboard" onClick={(e) => { if (!(e.target as HTMLElement).closest('button,input,form')) act({ type: 'skipAnim' }); }}>
          <div className="board">
            <BoardSurface id={view.id} linger={exam && exam.asked.length === 1 ? 950 : 0}>{view.node}</BoardSurface>
          </div>
          <div className="ledge" aria-hidden><i className="c1" /><i className="c2" /><i className="c3" /><i className="sp" /></div>
        </div>
        <aside className="wall"><Clock /><WallBell ringing={ringing} /><SeatPlan game={game} /></aside>
        {paper && (game.phase === 'graduation'
          ? <Graduation key={`g${fx.id}`} game={game} fresh={fresh && fx.type === 'graduation'} shake={shake} />
          : <Certificate key={`z${fx.id}`} game={game} fresh={fresh && fx.type === 'certificate'} shake={shake} />)}
      </div>
      {wrong && <WrongFx key={fx.id} variant={game.settings.animations ? fx.variant ?? 'plain' : 'plain'} reduced={game.settings.intensity === 'reduziert'} shake={shake} onEnd={() => setDoneFx(fx.id)} />}
      {game.showBook && role === 'fernseher' && <div className="tv-book"><ClassBook game={game} /></div>}
      {game.paused && !game.title && <div className="pause"><p className="chalk hand">Große Pause</p><p className="chalk">Gleich geht der Unterricht weiter.</p></div>}
      {props.dock}
    </div>
  );
}
