import * as React from 'react';
import {cn} from '@/lib/utils';
export function Input({className,...props}:React.ComponentProps<'input'>){return <input className={cn('flex min-h-10 w-full rounded-md border border-border bg-background px-3 py-2 text-sm focus-visible:ring-2 focus-visible:ring-ring',className)} {...props}/>}
