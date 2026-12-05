import * as React from 'react';
import * as SwitchPrimitive from '@radix-ui/react-switch';
import { cn } from '@/lib/utils';

/**
 * Переключатель shadcn/ui на Radix: включён — акцент темы, выключен — трек из токена темы.
 * Габариты сохранены прежними: 52×32, ползунок 26px.
 */
function Switch({ className, ...props }: React.ComponentProps<typeof SwitchPrimitive.Root>) {
  return (
    <SwitchPrimitive.Root
      data-slot="switch"
      className={cn(
        'peer inline-flex h-8 w-[52px] shrink-0 cursor-pointer items-center rounded-full border-0 bg-track p-0 outline-none transition-colors data-[state=checked]:bg-primary disabled:cursor-not-allowed disabled:opacity-50',
        className
      )}
      {...props}
    >
      <SwitchPrimitive.Thumb
        data-slot="switch-thumb"
        className={cn(
          'pointer-events-none block size-[26px] rounded-full bg-foreground transition-transform data-[state=checked]:translate-x-[23px] data-[state=unchecked]:translate-x-[3px]'
        )}
      />
    </SwitchPrimitive.Root>
  );
}

export { Switch };
