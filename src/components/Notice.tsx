export interface NoticeMessage {
  tone: 'error' | 'success';
  text: string;
}

export function Notice({ notice, onDismiss }: { notice: NoticeMessage; onDismiss: () => void }) {
  return (
    <div className={`notice notice-${notice.tone}`} role={notice.tone === 'error' ? 'alert' : 'status'}>
      <span>{notice.text}</span>
      <button type="button" className="btn btn-ghost btn-sm" onClick={onDismiss} aria-label="Dismiss">
        ✕
      </button>
    </div>
  );
}
