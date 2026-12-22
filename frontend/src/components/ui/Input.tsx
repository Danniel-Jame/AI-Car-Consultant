/**
 * Input — text input with optional icon and label
 * Used by forms throughout the app
 */

import { forwardRef, useId, type InputHTMLAttributes, type ReactNode } from 'react';
import { cn } from '../../lib/cn';
import './Input.css';

export interface InputProps extends InputHTMLAttributes<HTMLInputElement> {
  label?: string;
  hint?: string;
  error?: string;
  leadingIcon?: ReactNode;
  trailingIcon?: ReactNode;
  fullWidth?: boolean;
}

export const Input = forwardRef<HTMLInputElement, InputProps>(
  (
    {
      label,
      hint,
      error,
      leadingIcon,
      trailingIcon,
      fullWidth,
      className,
      id,
      ...rest
    },
    ref,
  ) => {
    const reactId = useId();
    const inputId = id ?? `vf-input-${reactId}`;

    return (
      <div className={cn('vf-input-wrap', fullWidth && 'vf-input-wrap--block', error && 'is-error')}>
        {label && (
          <label className="vf-input__label" htmlFor={inputId}>
            {label}
          </label>
        )}
        <div className="vf-input__field">
          {leadingIcon && <span className="vf-input__icon vf-input__icon--leading">{leadingIcon}</span>}
          <input
            ref={ref}
            id={inputId}
            className={cn('vf-input', className)}
            {...rest}
          />
          {trailingIcon && <span className="vf-input__icon vf-input__icon--trailing">{trailingIcon}</span>}
        </div>
        {(hint || error) && (
          <span className={cn('vf-input__hint', error && 'vf-input__hint--error')}>
            {error ?? hint}
          </span>
        )}
      </div>
    );
  },
);

Input.displayName = 'Input';
