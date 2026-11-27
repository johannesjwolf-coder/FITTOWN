import { useState } from 'react';
import { Button } from '../../components/Button';
import { Icon } from '../../components/Icon';
import { useGameStore } from '../../stores/gameStore';
import { useUiStore } from '../../stores/uiStore';

const STEPS: { icon: string; title: string; text: string; touch?: string }[] = [
  {
    icon: 'home',
    title: 'Willkommen in FitTown!',
    text: 'Du bist gerade in deine neue Wohnung gezogen. Trainiere, koche, arbeite und lerne deine Nachbarn kennen – ganz in deinem Tempo.',
  },
  {
    icon: 'shoe',
    title: 'Bewegen',
    text: 'Laufe mit WASD oder den Pfeiltasten. Gehe durch Türen, um Gebäude zu betreten oder zu verlassen.',
    touch: 'Auf dem Handy steuerst du mit dem Joystick unten links.',
  },
  {
    icon: 'check',
    title: 'Interagieren',
    text: 'Stehst du vor einem Bett, Herd, Trainingsgerät oder einer Person, erscheint ein Hinweis. Drücke E, um zu interagieren.',
    touch: 'Auf dem Handy tippst du auf den runden Aktionsknopf unten rechts.',
  },
  {
    icon: 'energy',
    title: 'Deine Bedürfnisse',
    text: 'Energie, Sättigung, Regeneration und Wohlbefinden siehst du oben links. Essen, Schlaf, Pausen auf Parkbänken und Dehnen halten sie im grünen Bereich.',
  },
  {
    icon: 'clock',
    title: 'Zeit & Schlaf',
    text: 'Ein Tag dauert etwa 16 Minuten. Um 23 Uhr erinnert dich das Spiel ans Bett. Schlafen beendet den Tag und speichert deinen Fortschritt.',
  },
  {
    icon: 'quest',
    title: 'Quests',
    text: 'Im Questbuch [Q] findest du erste Aufgaben. Ein guter Start: Frühstück aus dem Kühlschrank, dann ab ins Fitnessstudio gegenüber!',
  },
];

/** Kurzer, überspringbarer Einstieg. */
export function Tutorial() {
  const open = useUiStore((s) => s.tutorialOpen);
  const [step, setStep] = useState(0);
  if (!open) return null;
  const s = STEPS[step];
  const last = step === STEPS.length - 1;
  const finish = () => {
    useGameStore.getState().setFlag('tutorialDone', true);
    useUiStore.getState().setTutorial(false);
    setStep(0);
  };
  return (
    <div className="modal-backdrop tutorial-backdrop">
      <div className="window tutorial" role="dialog" aria-label="Einführung">
        <div className="tutorial-progress">
          {STEPS.map((_, i) => (
            <span key={i} className={i <= step ? 'dot dot-on' : 'dot'} />
          ))}
        </div>
        <Icon id={s.icon} size={56} className="tutorial-icon" />
        <h2 className="window-title">{s.title}</h2>
        <p>{s.text}</p>
        {s.touch && <p className="muted small">{s.touch}</p>}
        <div className="tutorial-actions">
          <Button variant="ghost" onClick={finish}>
            Überspringen
          </Button>
          <div className="spacer" />
          {step > 0 && <Button onClick={() => setStep(step - 1)}>Zurück</Button>}
          <Button variant="primary" autoFocus onClick={() => (last ? finish() : setStep(step + 1))}>
            {last ? 'Los geht’s!' : 'Weiter'}
          </Button>
        </div>
      </div>
    </div>
  );
}
