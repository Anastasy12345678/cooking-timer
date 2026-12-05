import { useTimers } from '../context/TimerContext';

export function Toast() {
  const { toast } = useTimers();
  if (!toast) return null;
  return (
    <div className="toast" role="status" aria-live="polite">
      <span className="toast__dot" />
      <span className="toast__text">{toast}</span>
    </div>
  );
}
