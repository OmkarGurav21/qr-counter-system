export interface MenuItem {
  id: number;
  name: string;
  category: string;
  description?: string;
  price: number;
  prep_minutes: number;
  is_veg: boolean;
  active?: boolean;
  image_url?: string;
  upsell_targets?: Array<{ item_id: number; pitch?: string }>;
}

export interface CategoryGroup {
  id: string;
  slug: string;
  indexLabel: string;
  name: string;
  tagline: string;
  accentTint: string;
  spotlightItem: MenuItem;
  items: MenuItem[];
}

export interface ItemCustomization {
  primaryLabel: string;
  primary: string;
  secondaryLabel: string;
  secondary: string;
}
