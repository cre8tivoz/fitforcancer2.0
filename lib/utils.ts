import { clsx, type ClassValue } from "clsx"
import { twMerge } from "tailwind-merge"

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs))
}

type ClassNameValue<State> =
  | string
  | ((state: State) => string | undefined)
  | undefined

/**
 * Merge a base class string with a Base UI `className` prop, which may be a
 * string or a `(state) => string` callback. A callback stays a callback so the
 * primitive can still evaluate it with its own state.
 */
export function mergeClassName<State>(
  base: string,
  className: ClassNameValue<State>
): string | ((state: State) => string) {
  if (typeof className === "function") {
    return (state: State) => cn(base, className(state))
  }
  return cn(base, className)
}
