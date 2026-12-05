import { useEffect } from 'react';
import type { ReactNode } from 'react';
import { CloseIcon } from './Icons';
import { Button } from './ui/button';

interface ModalProps {
  title: string;
  closeLabel: string;
  onClose: () => void;
  children: ReactNode;
}

/**
 * Модальное окно в стиле DESIGN.md: затемнение фона, панель на Surface,
 * без градиентов, теней и обводок. Закрытие — крестик, клик по фону, Esc.
 */
export function Modal({ title, closeLabel, onClose, children }: ModalProps) {
  useEffect(() => {
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') onClose();
    };
    document.addEventListener('keydown', handleKeyDown);
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      document.removeEventListener('keydown', handleKeyDown);
      document.body.style.overflow = previousOverflow;
    };
  }, [onClose]);

  return (
    <div className="modal" role="dialog" aria-modal="true" aria-label={title}>
      <div className="modal__overlay" onClick={onClose} />
      <div className="modal__panel">
        <header className="modal__header">
          <h2 className="modal__title">{title}</h2>
          <Button type="button" variant="surface" aria-label={closeLabel} onClick={onClose}>
            <CloseIcon size={22} />
          </Button>
        </header>
        <div className="modal__body">{children}</div>
      </div>
    </div>
  );
}
