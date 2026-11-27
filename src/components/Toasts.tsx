import { useUiStore, type ToastKind } from '../stores/uiStore';
import { Icon } from './Icon';

const KIND_ICON: Record<ToastKind, string> = {
  info: 'heart',
  success: 'check',
  warning: 'moon',
  error: 'lock',
  xp: 'star',
  coins: 'coin',
  quest: 'quest',
  record: 'trophy',
};

/** Benachrichtigungen (oben mittig, stapeln sich, verschwinden automatisch). */
export function Toasts() {
  const toasts = useUiStore((s) => s.toasts);
  const dismiss = useUiStore((s) => s.dismissToast);
  if (!toasts.length) return null;
  return (
    <div className="toasts" aria-live="polite">
      {toasts.map((t) => (
        <button type="button" key={t.id} className={`toast toast-${t.kind}`} onClick={() => dismiss(t.id)}>
          <Icon id={t.icon ?? KIND_ICON[t.kind]} size={20} />
          <span>{t.text}</span>
        </button>
      ))}
    </div>
  );
}
