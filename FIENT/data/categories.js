/* =====================================================================
   FIENT — data/categories.js
   -----------------------------------------------------------------------
   Category data. Kept deliberately minimal (section 6 of the brief:
   "do not invent a huge enterprise schema"). Add a category here only
   once Fient actually sells into it — do not pre-create empty future
   categories (Diffusers, Room Sprays, Wax Melts) just because they're
   anticipated.

   This is a plain JS array today so every page can load it with a
   normal <script src> tag and it works when opened directly via
   file:// (a fetch()'d .json file would be blocked by the browser's
   local-file CORS rules). getCategories()/getCategoryBySlug() are
   written async on purpose: when this moves to a real API, callers
   that already `await getCategories()` won't need to change at all —
   only the inside of this file does.
   ===================================================================== */

const CATEGORIES = [
  {
    id: 'cat-scented-candles',
    name: 'Scented Candles',
    slug: 'scented-candles',
    description: 'Fient\'s core line — scents built to hold a specific memory in place.',
    status: 'active',
    seo: {
      title: 'Scented Candles — Fient',
      metaDescription: 'Shop Fient\'s scented candles, made to hold a specific memory in place.'
    }
  }
];

/* FUTURE INTEGRATION POINT: swap the body of these two functions for a
   real API call (e.g. fetch('/api/categories')) when a backend exists.
   Every call site already awaits these, so nothing else needs to change. */
async function getCategories() {
  return CATEGORIES.filter((c) => c.status === 'active');
}

async function getCategoryBySlug(slug) {
  return CATEGORIES.find((c) => c.slug === slug) || null;
}
