import type { EventCategory } from '../types';

export interface CategoryColorPreset {
  name: string;
  hex: string;
}

export const CATEGORY_COLOR_PRESETS: CategoryColorPreset[] = [
  { name: 'Biru', hex: '#2563eb' },
  { name: 'Ungu', hex: '#7c3aed' },
  { name: 'Hijau', hex: '#059669' },
  { name: 'Amber', hex: '#d97706' },
  { name: 'Rose', hex: '#e11d48' },
  { name: 'Cyan', hex: '#0891b2' },
  { name: 'Indigo', hex: '#4f46e5' },
  { name: 'Oranye', hex: '#ea580c' },
];

export const UNCATEGORIZED_ID = '__UNCATEGORIZED__';
export const UNCATEGORIZED_LABEL = 'Lainnya';
export const UNCATEGORIZED_COLOR = '#64748b';

export function resolveCategory(
  categories: EventCategory[] | undefined,
  categoryId?: string
): { id: string; name: string; color: string; isUncategorized: boolean } {
  if (categoryId && categories && categories.length > 0) {
    const found = categories.find((c) => c.id === categoryId);
    if (found) {
      return {
        id: found.id,
        name: found.name,
        color: normalizeHexColor(found.color),
        isUncategorized: false,
      };
    }
  }
  return {
    id: UNCATEGORIZED_ID,
    name: UNCATEGORIZED_LABEL,
    color: UNCATEGORIZED_COLOR,
    isUncategorized: true,
  };
}

export function normalizeHexColor(color?: string): string {
  if (color && /^#[0-9a-fA-F]{6}$/.test(color)) {
    return color;
  }
  return UNCATEGORIZED_COLOR;
}

/**
 * Returns rgba string from a 6-digit hex color for soft chip/badge backgrounds and borders.
 */
export function hexToRgba(hex: string, alpha: number): string {
  const safe = normalizeHexColor(hex).slice(1);
  const r = parseInt(safe.slice(0, 2), 16);
  const g = parseInt(safe.slice(2, 4), 16);
  const b = parseInt(safe.slice(4, 6), 16);
  return `rgba(${r}, ${g}, ${b}, ${alpha})`;
}
