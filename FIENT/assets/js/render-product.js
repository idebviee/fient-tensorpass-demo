/* =====================================================================
   FIENT — assets/js/render-product.js
   -----------------------------------------------------------------------
   Renders product cards and product-detail pages from data/products.js
   (loaded before this file). This is where "data-driven, not scattered
   in UI components" actually happens: pages call these functions
   instead of having product names/prices/notes typed directly into
   their own HTML. Swap products.js for a real API later and nothing
   in here or in any page needs to change.
   ===================================================================== */

const SWATCH_VARIANTS = ['a', 'b', 'c', 'd'];
function swatchFor(index) { return SWATCH_VARIANTS[index % SWATCH_VARIANTS.length]; }

function buildProductCardHTML(product, index, basePath) {
  const priceLabel = product.price != null ? `$${product.price}` : '$—';
  const badge = product.availability === 'out-of-stock'
    ? '<span class="availability-badge">Out of stock</span>'
    : product.availability === 'archived'
      ? '<span class="availability-badge">Archived</span>'
      : '';
  const notesLabel = (product.scent.notes && product.scent.notes.length) ? product.scent.notes.join(', ') : 'Scent notes coming soon';
  // Explicit index.html (not just the folder) so this still resolves
  // correctly when clicked from a page opened directly via file:// —
  // Chrome shows its own directory listing for a bare folder link
  // there instead of auto-loading index.html the way a real server would.
  const href = `${basePath}${product.slug}/index.html`;

  return `
    <article class="collection-card">
      <a href="${href}" tabindex="-1" aria-hidden="true">
        <div class="swatch swatch--${swatchFor(index)}"></div>
      </a>
      <div class="collection-card-info">
        <h3><a href="${href}">${product.name}</a></h3>
        <p class="placeholder-note">${notesLabel}</p>
        <span class="placeholder-price">${priceLabel}</span>
        ${badge}
      </div>
    </article>
  `;
}

/* Renders a list of products into a container. basePath is the
   relative path FROM THE CALLING PAGE to the product folders — e.g.
   '' when already on /shop/scented-candles/, or 'shop/scented-candles/'
   when called from Home. */
async function renderProductGrid(containerEl, products, basePath) {
  if (!containerEl) return;
  containerEl.innerHTML = products.map((p, i) => buildProductCardHTML(p, i, basePath)).join('');
}

/* Populates a product-detail page's fields from one product record,
   including the three availability states from section 13 of the
   brief: active / out-of-stock / archived all keep the page live,
   they just change what the Add to Bag area shows. */
async function renderProductDetail(product) {
  const setText = (id, value) => {
    const el = document.getElementById(id);
    if (el) el.textContent = value;
  };

  setText('product-name', product.name);
  setText('product-description', product.description);
  setText('product-price', product.price != null ? `$${product.price} ${product.currency}` : 'Price coming soon');
  setText('product-notes', (product.scent.notes && product.scent.notes.length) ? product.scent.notes.join(', ') : 'Scent notes coming soon');
  setText('product-size', product.size || 'Size coming soon');

  // Real photography replaces this div with a real <img> once it exists —
  // see mediaMarkup-style pattern noted in the HTML comment on this element.
  const mediaEl = document.getElementById('product-media');
  if (mediaEl) mediaEl.innerHTML = '<div class="swatch swatch--a"></div>';

  const addBtn = document.getElementById('product-add-to-bag');
  const availabilityEl = document.getElementById('product-availability');

  if (product.availability === 'out-of-stock') {
    if (availabilityEl) availabilityEl.textContent = 'Currently out of stock';
    if (addBtn) { addBtn.disabled = true; addBtn.textContent = 'Out of Stock'; }
  } else if (product.availability === 'archived') {
    if (availabilityEl) availabilityEl.textContent = 'This scent has been discontinued';
    if (addBtn) { addBtn.disabled = true; addBtn.textContent = 'No Longer Available'; }
  } else {
    if (availabilityEl) availabilityEl.textContent = '';
    if (addBtn) {
      addBtn.disabled = false;
      addBtn.textContent = 'Add to Bag';
      // No real cart yet (explicitly out of scope for this task) — a
      // small honest acknowledgment instead of a dead button.
      addBtn.addEventListener('click', () => {
        addBtn.textContent = 'Cart coming soon';
      });
    }
  }

  pushDataLayerEvent('product_viewed', { product_id: product.id, product_name: product.name });
}
