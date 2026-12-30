/* =====================================================================
   FIENT — data/products.js
   -----------------------------------------------------------------------
   Centralized product data. This is the ONE place product information
   lives — pages read from here instead of having prices/names/notes
   hardcoded into their own markup, so nothing needs manual HTML edits
   to add a product, change a price, mark something out of stock, etc.

   Real product copy, names and pricing are not final — Strategy HQ
   owns that. These four "Memory No. 0X" placeholders exist to prove
   the data model and the rendering pattern, not as approved content.

   Plain JS (not .json) so every page can load it with <script src>
   and it still works opened directly via file:// — fetching a local
   .json file is blocked by the browser's CORS rules for file:// pages,
   but loading a .js file as a script isn't.

   getProducts()/getProductBySlug() are written async on purpose: once
   this moves to a real API, callers that already `await` these won't
   need to change — only the body of these two functions will.
   ===================================================================== */

const PRODUCTS = [
  {
    id: 'prod-memory-01',
    slug: 'memory-no-01',
    name: 'Memory No. 01',
    description: 'Placeholder description — replace with real sensory copy once approved.',
    price: null,
    currency: 'USD',
    images: [], // e.g. [{ src: 'memory-no-01-main.jpg', alt: 'Memory No. 01 candle' }] once real photography exists
    size: null, // e.g. '8 oz / 227 g'
    scent: { family: null, notes: [] }, // e.g. { family: 'Woody & Amber', notes: ['Black fig', 'Amber', 'Oud'] }
    availability: 'active', // 'active' | 'out-of-stock' | 'archived'
    stockQuantity: null,
    sku: null,
    categorySlug: 'scented-candles',
    relatedProductSlugs: ['memory-no-02', 'memory-no-04'],
    seo: {
      title: 'Memory No. 01 Candle — Fient',
      metaDescription: 'Memory No. 01 — a Fient scented candle. Scent notes coming soon.',
      canonicalPath: '/shop/scented-candles/memory-no-01/'
    }
  },
  {
    id: 'prod-memory-02',
    slug: 'memory-no-02',
    name: 'Memory No. 02',
    description: 'Placeholder description — replace with real sensory copy once approved.',
    price: null,
    currency: 'USD',
    images: [],
    size: null,
    scent: { family: null, notes: [] },
    availability: 'active',
    stockQuantity: null,
    sku: null,
    categorySlug: 'scented-candles',
    relatedProductSlugs: ['memory-no-01', 'memory-no-03'],
    seo: {
      title: 'Memory No. 02 Candle — Fient',
      metaDescription: 'Memory No. 02 — a Fient scented candle. Scent notes coming soon.',
      canonicalPath: '/shop/scented-candles/memory-no-02/'
    }
  },
  {
    id: 'prod-memory-03',
    slug: 'memory-no-03',
    name: 'Memory No. 03',
    description: 'Placeholder description — replace with real sensory copy once approved.',
    price: null,
    currency: 'USD',
    images: [],
    size: null,
    scent: { family: null, notes: [] },
    // Demonstrates the out-of-stock state on purpose: the page/URL stays
    // live and indexable, it just can't be added to bag — see section 13.
    availability: 'out-of-stock',
    stockQuantity: 0,
    sku: null,
    categorySlug: 'scented-candles',
    relatedProductSlugs: ['memory-no-01', 'memory-no-04'],
    seo: {
      title: 'Memory No. 03 Candle — Fient',
      metaDescription: 'Memory No. 03 — a Fient scented candle. Scent notes coming soon.',
      canonicalPath: '/shop/scented-candles/memory-no-03/'
    }
  },
  {
    id: 'prod-memory-04',
    slug: 'memory-no-04',
    name: 'Memory No. 04',
    description: 'Placeholder description — replace with real sensory copy once approved.',
    price: null,
    currency: 'USD',
    images: [],
    size: null,
    scent: { family: null, notes: [] },
    availability: 'active',
    stockQuantity: null,
    sku: null,
    categorySlug: 'scented-candles',
    relatedProductSlugs: ['memory-no-02', 'memory-no-03'],
    seo: {
      title: 'Memory No. 04 Candle — Fient',
      metaDescription: 'Memory No. 04 — a Fient scented candle. Scent notes coming soon.',
      canonicalPath: '/shop/scented-candles/memory-no-04/'
    }
  }
];

/* FUTURE INTEGRATION POINT: swap the body of these functions for real
   API calls (e.g. fetch('/api/products')) when a backend exists. Every
   call site already awaits these, so nothing else needs to change. */
async function getProducts() {
  return PRODUCTS.filter((p) => p.availability !== 'archived');
}

async function getProductsByCategory(categorySlug) {
  const all = await getProducts();
  return all.filter((p) => p.categorySlug === categorySlug);
}

async function getProductBySlug(slug) {
  return PRODUCTS.find((p) => p.slug === slug) || null;
}

async function getRelatedProducts(product) {
  if (!product || !product.relatedProductSlugs) return [];
  const all = await getProducts();
  return product.relatedProductSlugs
    .map((slug) => all.find((p) => p.slug === slug))
    .filter(Boolean);
}
