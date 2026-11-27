import { Icon } from '../../components/Icon';
import { Panel } from '../../components/Panel';

const CONTROLS: [string, string, string][] = [
  ['Bewegen', 'WASD / Pfeiltasten', 'Joystick links'],
  ['Interagieren', 'E', 'Aktionsknopf rechts'],
  ['Minigame-Aktion', 'Leertaste', 'Tippen / grosser Knopf'],
  ['Pause / Zurück', 'Esc', 'Pause-Knopf'],
  ['Inventar', 'I', 'Taschen-Knopf'],
  ['Quests', 'Q', 'Quest-Knopf'],
  ['Profil', 'C', 'Profil-Knopf'],
  ['Statistiken', 'T', 'Statistik-Knopf'],
  ['Fähigkeiten', 'K', 'Fähigkeiten-Knopf'],
  ['Dialog weiter', 'Leertaste / Enter', 'Tippen'],
];

/** Steuerung & Spielhilfe. */
export function HelpPanel() {
  return (
    <Panel title="Steuerung & Hilfe" icon="quest" wide>
      <div className="table-wrap">
        <table className="stats-table">
          <thead>
            <tr>
              <th>Aktion</th>
              <th>Tastatur</th>
              <th>Touch</th>
            </tr>
          </thead>
          <tbody>
            {CONTROLS.map(([a, k, t]) => (
              <tr key={a}>
                <td>{a}</td>
                <td>
                  <kbd>{k}</kbd>
                </td>
                <td>{t}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <div className="help-grid">
        <div>
          <h3 className="section-title">
            <Icon id="energy" size={18} /> Bedürfnisse
          </h3>
          <ul className="prose-list">
            <li>
              <strong>Energie</strong> sinkt mit der Zeit und beim Training. Schlaf, Nickerchen, Snacks und Mahlzeiten helfen.
            </li>
            <li>
              <strong>Sättigung</strong> füllst du mit Essen. Hungrig gibt es weniger Trainings-XP.
            </li>
            <li>
              <strong>Regeneration</strong> brauchen deine Muskeln für jeden Satz. Sie steigt mit Zeit, Schlaf, Dehnen und Pausen.
            </li>
            <li>
              <strong>Wohlbefinden</strong> steigt im Park, durch gutes Essen und Erfolge. Gute Laune gibt +10 % XP.
            </li>
          </ul>
        </div>
        <div>
          <h3 className="section-title">
            <Icon id="clock" size={18} /> Zeit & Tagesablauf
          </h3>
          <ul className="prose-list">
            <li>Ein Tag beginnt um 07:00 und dauert etwa 16 Minuten.</li>
            <li>In Menüs, Dialogen und Minigames steht die Zeit still.</li>
            <li>Um 23:00 wirst du ans Schlafen erinnert, um 02:00 schläfst du vor Erschöpfung ein.</li>
            <li>Kein Geld? Haferbrei im Vorratsschrank, Parkbänke und Schlaf sind gratis. Theo im Supermarkt bietet Schichten an.</li>
          </ul>
        </div>
      </div>
    </Panel>
  );
}
