import { useMemo, useState } from 'react';
import { LuCheck, LuRotateCcw, LuX, LuLayers } from 'react-icons/lu';
import { Badge, Button, Modal, Progress, cx } from './ui';

// AI-generated flashcard deck: flip, mark "got it" / "still learning", then re-study the missed cards.
export function Flashcards({ cards, title, onClose }) {
  const [deck, setDeck] = useState(cards);
  const [i, setI] = useState(0);
  const [flipped, setFlipped] = useState(false);
  const [known, setKnown] = useState(0);
  const [missed, setMissed] = useState([]);
  const done = i >= deck.length;
  const total = useMemo(() => cards.length, [cards]);

  const answer = (gotIt) => {
    if (gotIt) setKnown((k) => k + 1); else setMissed((m) => [...m, deck[i]]);
    setFlipped(false);
    setTimeout(() => setI((n) => n + 1), 120);
  };
  const restart = (d) => { setDeck(d); setI(0); setKnown(0); setMissed([]); setFlipped(false); };

  return (
    <Modal title={title || 'Flashcards'} onClose={onClose}>
      {!done ? (
        <>
          <div className="row between mb"><Badge tone="brand"><LuLayers /> Card {i + 1} / {deck.length}</Badge><span className="small muted">Click the card to flip · {known} known</span></div>
          <Progress value={(i / deck.length) * 100} />
          <div className={cx('flip mt', flipped && 'on')} onClick={() => setFlipped((f) => !f)} role="button" tabIndex={0} aria-label="Flip card" onKeyDown={(e) => (e.key === ' ' || e.key === 'Enter') && (e.preventDefault(), setFlipped((f) => !f))}>
            <div className="flip-inner">
              <div className="flip-face flip-front">{deck[i].front}</div>
              <div className="flip-face flip-back">{deck[i].back}</div>
            </div>
          </div>
          <div className="row gap center mt">
            <Button variant="ghost" icon={LuX} onClick={() => answer(false)}>Still learning</Button>
            <Button icon={LuCheck} onClick={() => answer(true)}>Got it</Button>
          </div>
        </>
      ) : (
        <div className="state">
          <div className="orb"><LuCheck /></div>
          <h3>You knew {known} of {total}</h3>
          <p className="muted">{missed.length ? `${missed.length} card${missed.length > 1 ? 's' : ''} to review again.` : 'Perfect round. Great recall!'}</p>
          <div className="row gap center wrap">
            {missed.length > 0 && <Button icon={LuRotateCcw} onClick={() => restart(missed)}>Review missed cards</Button>}
            <Button variant="ghost" onClick={() => restart(cards)}>Restart deck</Button>
            <Button variant="ghost" onClick={onClose}>Close</Button>
          </div>
        </div>
      )}
    </Modal>
  );
}
