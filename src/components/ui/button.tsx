import * as React from 'react';
import { cva, type VariantProps } from 'class-variance-authority';
import { Slot } from '@radix-ui/react-slot';
import { cn } from '@/lib/utils';

/**
 * Кнопки в стиле shadcn/ui, но с вариантами из DESIGN.md:
 * primary — оранжевый pill (подтверждение/«Закрыть»/«Сохранить»),
 * surface — круглые иконочные кнопки (#1C1C1E), round — 72px действия на Detail,
 * play — зелёный запуск, danger — удаление,
 * subtle — круглая кнопка внутри карточки (токен --pressed, читается на любой теме).
 */
const buttonVariants = cva(
  'inline-flex shrink-0 cursor-pointer items-center justify-center gap-2 whitespace-nowrap border-0 p-0 font-[inherit] outline-none transition-colors disabled:pointer-events-none disabled:opacity-50 [&_svg]:pointer-events-none [&_svg]:shrink-0',
  {
    variants: {
      variant: {
        primary:
          'min-h-11 rounded-full bg-primary px-6 text-[17px] font-semibold text-primary-foreground',
        surface: 'size-11 rounded-full bg-card text-foreground active:bg-pressed',
        round: 'size-[72px] rounded-full bg-card text-foreground active:bg-pressed',
        play: 'size-11 rounded-full bg-start text-start-foreground',
        danger: 'size-11 rounded-full bg-transparent text-destructive',
        subtle: 'size-11 rounded-full bg-pressed text-foreground',
      },
    },
    defaultVariants: {
      variant: 'primary',
    },
  }
);

function Button({
  className,
  variant = 'primary',
  asChild = false,
  ...props
}: React.ComponentProps<'button'> &
  VariantProps<typeof buttonVariants> & {
    asChild?: boolean;
  }) {
  const Comp = asChild ? Slot : 'button';

  return (
    <Comp
      data-slot="button"
      data-variant={variant}
      className={cn(buttonVariants({ variant }), className)}
      {...props}
    />
  );
}

export { Button, buttonVariants };
