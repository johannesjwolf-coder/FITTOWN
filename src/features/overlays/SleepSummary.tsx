import { Button } from '../../components/Button';
import { Icon } from '../../components/Icon';
import { useUiStore } from '../../stores/uiStore';
import { weekdayOf } from '../../utils/format';

/** Übergang in einen neuen Tag nach dem Schlafen. */
export function SleepSummary() {
  const s = useUiStore((st) => st.sleepSummary);
  if (!s) return null;
  return (
    <div className="sleep-overlay">
      <div className="sleep-stars" aria-hidden />
      <div className="sleep-card">
        <Icon id={s.collapsed ? 'moon' : 'sun'} size={56} />
        <div className="sleep-day">Tag {s.newDay}</div>
        <div className="sleep-weekday">{weekdayOf(s.newDay)} · 07:00 Uhr</div>
        <p className="sleep-text">
          {s.collapsed
            ? 'Du bist vor Erschöpfung eingeschlafen und zu Hause aufgewacht. Geh heute etwas früher ins Bett!'
            : s.wellRested
              ? `Du hast ${s.hours} Stunden geschlafen und bist richtig ausgeschlafen. Dein Wohlbefinden steigt!`
              : `Du hast ${s.hours} Stunden geschlafen. Etwas mehr Schlaf würde dir guttun.`}
        </p>
        <p className="sleep-sub">Neue Tagesaufgaben warten im Questbuch. Dein Fortschritt wurde gespeichert.</p>
        <Button variant="primary" size="lg" autoFocus onClick={() => useUiStore.getState().showSleepSummary(null)}>
          Guten Morgen!
        </Button>
      </div>
    </div>
  );
}
