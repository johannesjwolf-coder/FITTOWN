/**
 * Benachrichtigungszentrum: Freundschaftsanfragen, Einladungen, Challenges, Ergebnisse, Saisonbelohnungen.
 */
import { useEffect } from 'react';
import { Button } from '../../components/Button';
import { Icon } from '../../components/Icon';
import { Panel } from '../../components/Panel';
import { acceptInvitation, declineInvitation, markAllRead, refreshNotifications, refreshSocial } from '../../online/social';
import type { GameNotification, NotificationKind } from '../../online/types';
import { useOnlineStore } from '../../stores/onlineStore';
import { useUiStore } from '../../stores/uiStore';
import { displayName, relativeTime } from '../online/format';
import { OnlineGate } from '../online/OnlineGate';
import { acceptRequestFrom } from '../social/playerActions';

const KIND_ICON: Record<NotificationKind, string> = {
  friend_request: 'friend_add',
  friend_accepted: 'friends',
  invitation: 'globe',
  club_invitation: 'club',
  club_request: 'club',
  club_joined: 'club',
  challenge: 'medal',
  challenge_result: 'medal',
  event_result: 'event',
  season_reward: 'season',
  community_goal: 'community',
  system: 'bell',
};

const INVITE_TEXT: Record<string, string> = {
  join_world: 'lädt dich in seine Welt ein.',
  training: 'lädt dich zum gemeinsamen Training ein.',
  jogging: 'lädt dich zum gemeinsamen Joggen ein.',
  race: 'lädt dich zu einem Rennen ein.',
  challenge: 'fordert dich heraus.',
  club: 'lädt dich in einen Club ein.',
};

export function notificationText(n: GameNotification): string {
  const from = n.payload.from ? displayName(n.payload.from) : 'Jemand';
  switch (n.kind) {
    case 'friend_request':
      return `${from} möchte mit dir befreundet sein.`;
    case 'friend_accepted':
      return `${from} hat deine Freundschaftsanfrage angenommen.`;
    case 'invitation':
      return `${from} ${INVITE_TEXT[String(n.payload.kind ?? 'join_world')] ?? 'lädt dich ein.'}`;
    case 'club_invitation':
      return `${from} lädt dich in den Club ${String(n.payload.club_name ?? '')} ein.`;
    case 'club_request':
      return `${from} möchte deinem Club beitreten.`;
    case 'club_joined':
      return n.payload.text ?? `${from} ist deinem Club beigetreten.`;
    case 'challenge':
      return `${from} fordert dich zu einer Challenge heraus!`;
    default:
      return n.payload.text ?? 'Neue Benachrichtigung';
  }
}

function NotificationRow({ n }: { n: GameNotification }) {
  const inviteId = n.payload.invitation_id;
  const actionable = Boolean(inviteId) && (n.kind === 'invitation' || n.kind === 'club_invitation');
  const ui = useUiStore.getState;
  const fromId = n.payload.from?.id ?? '';
  const pendingRequest = useOnlineStore((s) => Boolean(fromId && s.social?.incoming.some((r) => r.from.id === fromId)));
  const isFriend = useOnlineStore((s) => Boolean(fromId && s.social?.friends.some((f) => f.id === fromId)));
  return (
    <li className={`notif ${n.read_at ? '' : 'notif-unread'}`}>
      <Icon id={KIND_ICON[n.kind] ?? 'bell'} size={28} />
      <div className="notif-body">
        <div>{notificationText(n)}</div>
        <div className="muted small">{relativeTime(n.created_at)}</div>
        <div className="button-row">
          {actionable && inviteId && (
            <>
              <Button size="sm" variant="success" onClick={() => void acceptInvitation(inviteId)}>
                Annehmen
              </Button>
              <Button size="sm" variant="ghost" onClick={() => void declineInvitation(inviteId)}>
                Ablehnen
              </Button>
            </>
          )}
          {n.kind === 'friend_request' && n.payload.from && pendingRequest && (
            <Button size="sm" variant="success" onClick={() => void acceptRequestFrom(n.payload.from!.id)}>
              Annehmen
            </Button>
          )}
          {n.kind === 'friend_request' && pendingRequest && (
            <Button size="sm" variant="ghost" onClick={() => ui().openPanel({ id: 'social', tab: 'requests' })}>
              Anfragen öffnen
            </Button>
          )}
          {n.kind === 'friend_request' && isFriend && <span className="tag tag-friend">Befreundet</span>}
          {(n.kind === 'friend_request' || n.kind === 'friend_accepted') && fromId && (
            <Button size="sm" variant="ghost" onClick={() => ui().openPanel({ id: 'playerProfile', playerId: fromId })}>
              Profil
            </Button>
          )}
          {(n.kind === 'challenge' || n.kind === 'challenge_result') && (
            <Button size="sm" onClick={() => ui().openPanel({ id: 'social', tab: 'challenges' })}>
              Ansehen
            </Button>
          )}
          {n.kind === 'season_reward' && (
            <Button size="sm" onClick={() => ui().openPanel({ id: 'season' })}>
              Zur Saison
            </Button>
          )}
          {n.kind === 'event_result' && (
            <Button size="sm" onClick={() => ui().openPanel({ id: 'events' })}>
              Zu den Events
            </Button>
          )}
          {(n.kind === 'club_request' || n.kind === 'club_joined') && (
            <Button size="sm" onClick={() => ui().openPanel({ id: 'clubs' })}>
              Zum Club
            </Button>
          )}
          {n.kind === 'community_goal' && (
            <Button size="sm" onClick={() => ui().openPanel({ id: 'community' })}>
              Ansehen
            </Button>
          )}
        </div>
      </div>
    </li>
  );
}

export function NotificationsPanel() {
  const list = useOnlineStore((s) => s.notifications);
  const unread = useOnlineStore((s) => s.unread);
  const ready = useOnlineStore((s) => s.status === 'ready');
  useEffect(() => {
    if (!ready) return;
    void refreshNotifications();
    void refreshSocial();
  }, [ready]);
  return (
    <Panel
      title="Benachrichtigungen"
      icon="bell"
      subtitle={unread ? `${unread} ungelesen` : 'Alles gelesen'}
      footer={
        ready ? (
          <Button size="sm" disabled={!unread} onClick={() => void markAllRead()}>
            Alle als gelesen markieren
          </Button>
        ) : undefined
      }
    >
      <OnlineGate feature="Benachrichtigungen">
        {list.length ? (
          <ul className="notif-list">
            {list.map((n) => (
              <NotificationRow key={n.id} n={n} />
            ))}
          </ul>
        ) : (
          <div className="empty-state">
            <Icon id="bell" size={44} />
            <p>Keine Benachrichtigungen. Anfragen, Einladungen und Ergebnisse erscheinen hier.</p>
          </div>
        )}
      </OnlineGate>
    </Panel>
  );
}
