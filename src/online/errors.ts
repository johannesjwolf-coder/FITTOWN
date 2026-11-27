/**
 * Übersetzt Fehlercodes des Backends (RAISE EXCEPTION '<code>') und Auth-Fehler in verständliche Texte.
 */
const MESSAGES: Record<string, string> = {
  not_authenticated: 'Bitte melde dich zuerst an.',
  not_configured: 'Online-Funktionen sind auf dieser Version nicht eingerichtet.',
  invalid_username: 'Benutzernamen: 3–16 Zeichen, nur Buchstaben, Zahlen und _.',
  username_taken: 'Dieser Benutzername ist bereits vergeben.',
  invalid_display_name: 'Der Anzeigename muss 2–24 Zeichen lang sein.',
  profile_missing: 'Bitte wähle zuerst einen Benutzernamen.',
  rate_limited: 'Langsam! Bitte warte einen Moment und versuche es erneut.',
  blocked: 'Diese Aktion ist wegen einer Blockierung nicht möglich.',
  not_allowed: 'Das erlauben die Privatsphäre-Einstellungen dieses Spielers nicht.',
  not_friends: 'Dafür müsst ihr befreundet sein.',
  already_friends: 'Ihr seid bereits befreundet.',
  request_exists: 'Es gibt bereits eine offene Anfrage.',
  self_action: 'Das geht nicht mit dir selbst.',
  not_found: 'Nicht gefunden.',
  room_full: 'Diese Welt ist voll. Du wurdest einer anderen Instanz zugewiesen.',
  session_invalid: 'Diese Trainingssitzung ist ungültig oder abgelaufen.',
  too_fast: 'Ergebnis zu schnell – es wurde nicht gewertet.',
  implausible: 'Ergebnis nicht plausibel – es wurde nicht gewertet.',
  already_claimed: 'Belohnung bereits erhalten.',
  not_eligible: 'Die Voraussetzungen sind (noch) nicht erfüllt.',
  not_finished: 'Das ist noch nicht abgeschlossen.',
  club_name_taken: 'Dieser Club-Name ist bereits vergeben.',
  club_tag_taken: 'Dieses Club-Kürzel ist bereits vergeben.',
  invalid_club: 'Club-Name (3–24 Zeichen) und Kürzel (2–5 Buchstaben/Zahlen) prüfen.',
  already_in_club: 'Du bist bereits Mitglied eines Clubs.',
  not_in_club: 'Du bist in keinem Club.',
  not_club_admin: 'Dafür brauchst du Admin-Rechte im Club.',
  club_full: 'Der Club ist voll.',
  owner_must_transfer: 'Übertrage zuerst die Club-Leitung oder löse den Club auf.',
  activity_full: 'Diese Aktivität ist voll.',
  activity_not_open: 'Diese Aktivität ist nicht mehr offen.',
  event_not_active: 'Dieses Event läuft gerade nicht.',
  payload_too_large: 'Der Spielstand ist zu gross.',
  // Supabase Auth
  'Invalid login credentials': 'E-Mail oder Passwort ist falsch.',
  'Email not confirmed': 'Bitte bestätige zuerst deine E-Mail-Adresse.',
  'User already registered': 'Für diese E-Mail existiert bereits ein Konto.',
};

export function errorCode(e: unknown): string {
  if (!e) return 'unknown';
  if (typeof e === 'string') return e;
  const anyE = e as { message?: string; code?: string };
  const msg = anyE.message ?? '';
  const known = Object.keys(MESSAGES).find((k) => msg === k || msg.startsWith(k + ':') || msg.includes(k));
  return known ?? anyE.code ?? msg ?? 'unknown';
}

export function errorMessage(e: unknown): string {
  const code = errorCode(e);
  if (MESSAGES[code]) return MESSAGES[code];
  const msg = (e as { message?: string })?.message;
  if (msg && /fetch|network|Failed to fetch|NetworkError/i.test(msg)) return 'Keine Verbindung zum Server. Bitte prüfe deine Internetverbindung.';
  if (msg && /Password should be at least/i.test(msg)) return 'Das Passwort muss mindestens 8 Zeichen lang sein.';
  return msg || 'Unbekannter Fehler.';
}
