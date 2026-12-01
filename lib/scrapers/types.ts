export interface MenuItem {
  name: string;
  price: string;
}

/** Source photo of a menu that was transcribed from an image. */
export interface MenuPhoto {
  src: string;
  postUrl: string;
}

export interface Restaurant {
  name: string;
  slug: string;
  url: string;
  soup: string | null;
  extra: string | null;
  items: MenuItem[];
  error: string | null;
  photo?: MenuPhoto | null;
}

export interface ParseResult {
  soup: string | null;
  extra?: string | null;
  items: MenuItem[];
  photo?: MenuPhoto | null;
}
