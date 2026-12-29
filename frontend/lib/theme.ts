import type { CategoryMap } from './types';

export interface CategoryStyle {
  color: string;
  soft: string;
  pastel: string;
  dot: string;
  darkColor: string;
  darkDot: string;
  darkSoft: string;
  label: string;
  subcategories: string[];
}

/** The fixed top-level budget Categories, in their spreadsheet/display order. */
export const CATEGORY_ORDER = ['HOUSING', 'FOOD', 'TRANSIT', 'HEALTH', 'FINANCE', 'LIFESTYLE', 'MISC'] as const;

type Category = typeof CATEGORY_ORDER[number];

// Category names and symbols carry identity across both themes.
const categoryStyle = {
  color: 'var(--accent)',
  soft: 'var(--muted)',
  pastel: 'var(--card)',
  dot: 'var(--accent)',
  darkColor: 'var(--accent)',
  darkDot: 'var(--accent)',
  darkSoft: 'var(--muted)',
};

export const CATEGORIES: Record<Category, CategoryStyle> = {
  HOUSING:   { ...categoryStyle, label: 'Housing',
               subcategories: ['Rent', 'Utilities', 'Maintenance'] },
  FOOD:      { ...categoryStyle, label: 'Food',
               subcategories: ['Groceries', 'Dining'] },
  TRANSIT:   { ...categoryStyle, label: 'Transit',
               subcategories: ['Commute Fare', 'Auto Maintenance', 'Fuel', 'Parking'] },
  HEALTH:    { ...categoryStyle, label: 'Health',
               subcategories: ['Consultation Fee', 'Pharmacy', 'Fitness', 'Insurance'] },
  FINANCE:   { ...categoryStyle, label: 'Finance',
               subcategories: ['Tax', 'Debt', 'Investment', 'Savings'] },
  LIFESTYLE: { ...categoryStyle, label: 'Lifestyle',
               subcategories: ['Leisure', 'Entertainment', 'Subscription', 'Grooming', 'Clothing', 'Gifts'] },
  MISC:      { ...categoryStyle, label: 'Misc',
               subcategories: ['Career', 'Uniform', 'Tools'] },
};

const FALLBACK_STYLE: CategoryStyle = {
  color: 'var(--muted-foreground)',
  soft: 'var(--muted)',
  pastel: 'var(--muted)',
  dot: 'var(--muted-foreground)',
  darkColor: 'var(--muted-foreground)',
  darkDot: 'var(--muted-foreground)',
  darkSoft: 'var(--muted)',
  label: '',
  subcategories: [],
};

export function resolveCategoryStyle(key: string): CategoryStyle {
  return CATEGORIES[key] ?? { ...FALLBACK_STYLE, label: key };
}

export const CATEGORY_MAP: CategoryMap = Object.fromEntries(
  Object.entries(CATEGORIES).map(([k, v]) => [k, v.subcategories])
);
