import type { InputHTMLAttributes, TextareaHTMLAttributes } from 'react';
import { cn } from './cn';
import { controlStyles } from './field';

export const Input = ({ className, ...props }: InputHTMLAttributes<HTMLInputElement>) => (
  <input className={cn(controlStyles, className)} {...props} />
);

export const Textarea = ({ className, ...props }: TextareaHTMLAttributes<HTMLTextAreaElement>) => (
  <textarea className={cn(controlStyles, 'min-h-28 py-3', className)} {...props} />
);
