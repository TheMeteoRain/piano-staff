import { clsx, type ClassValue } from 'clsx'
import { extendTailwindMerge } from 'tailwind-merge'

// Teach tailwind-merge the DESIGN.md type scale; it would otherwise read
// `text-body` as a colour and drop it next to `text-ink-2`.
const twMerge = extendTailwindMerge({
  extend: {
    classGroups: {
      'font-size': [
        {
          text: [
            'display',
            'headline',
            'section',
            'title',
            'body',
            'control',
            'meta',
            'label',
            'tab',
          ],
        },
      ],
    },
  },
})

/** Joins class names, letting later Tailwind classes override earlier ones. */
export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs))
}
