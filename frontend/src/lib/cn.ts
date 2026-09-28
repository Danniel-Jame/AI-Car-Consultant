/**
 * Class-name utility — small, type-safe wrapper around clsx.
 */

import { clsx, type ClassValue } from 'clsx';

export const cn = (...inputs: ClassValue[]): string => clsx(inputs);
