import * as React from 'react';
import { cn } from '@/lib/utils';

/**
 * Поле ввода в стиле shadcn/ui (data-slot="input"), оформление — по DESIGN.md:
 * поверхность из токенов темы (--surface / --surface-text), радиус --radius-card,
 * без обводки, текст 17px; цвета переключаются вместе с data-theme.
 */
function Input({ className, type, ...props }: React.ComponentProps<'input'>) {
  return (
    <input
      type={type}
      data-slot="input"
      className={cn(
        'block w-full min-w-0 rounded-[var(--radius-card)] border-0 bg-card px-4 py-4 text-[17px] leading-[normal] text-foreground outline-none transition-colors placeholder:text-placeholder selection:bg-primary selection:text-primary-foreground disabled:pointer-events-none disabled:opacity-50',
        className
      )}
      {...props}
    />
  );
}

export { Input };
