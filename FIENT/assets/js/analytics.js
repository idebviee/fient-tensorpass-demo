/* =====================================================================
   FIENT — assets/js/analytics.js
   -----------------------------------------------------------------------
   Shared by every page. This is the same attribution + dataLayer
   architecture from the single-file prototype, relocated here so it's
   loaded consistently across real pages instead of living inside one
   monolithic script.js. Behavior is unchanged except one thing: now
   that pages are real, separate HTML documents again (not one file
   simulating views), page_path can just read window.location.pathname
   directly — the "virtual path" workaround the hash-router needed is
   gone because it's no longer needed.

   This is a prototype: localStorage is NOT secure or permanent
   storage, and nothing here is real customer data storage. Production
   attribution should eventually live in a real backend or a proper
   marketing/analytics platform.
   ===================================================================== */

/* ---------------------------------------------------------------------
   ATTRIBUTION — first-touch UTM + referrer/landing-page capture.
   Captured once, persisted in localStorage, and never overwritten —
   so a visitor who arrives from a campaign and converts later (on any
   page) still carries that original campaign on the conversion event.
   --------------------------------------------------------------------- */
const ATTRIBUTION_STORAGE_KEY = 'fientAttribution';
const UTM_KEYS = ['utm_source', 'utm_medium', 'utm_campaign', 'utm_content', 'utm_term'];

function loadAttribution() {
  try {
    const raw = localStorage.getItem(ATTRIBUTION_STORAGE_KEY);
    return raw ? JSON.parse(raw) : null;
  } catch (err) {
    console.warn('Could not read stored attribution:', err);
    return null;
  }
}

function saveAttribution(attribution) {
  try {
    localStorage.setItem(ATTRIBUTION_STORAGE_KEY, JSON.stringify(attribution));
  } catch (err) {
    console.warn('Could not save attribution:', err);
  }
}

function captureAttribution() {
  const existing = loadAttribution();
  if (existing) return existing;

  const params = new URLSearchParams(window.location.search);
  const attribution = {
    landing_page: window.location.pathname,
    referrer: document.referrer || null,
    first_visit_timestamp: new Date().toISOString()
  };

  UTM_KEYS.forEach((key) => {
    const value = params.get(key);
    if (value) attribution[key] = value;
  });

  saveAttribution(attribution);
  return attribution;
}

const attribution = captureAttribution();

/* ---------------------------------------------------------------------
   DATALAYER
   Every event goes through pushDataLayerEvent() so structure stays
   consistent: base fields (event name, timestamp, current real page)
   plus this visitor's attribution, plus whatever's specific to that
   one event.

   Full future event vocabulary (only some of these are fired yet —
   see the comment at each real call site):

     enter_fient, butterfly_journey_started, memory_tunnel_viewed,
     scent_discovered, fient_island_reached, scent_finder_started,
     scent_question_answered, scent_recommendation_viewed,
     product_viewed, add_to_cart, remove_from_cart, wishlist_added,
     cart_viewed, checkout_started, story_viewed,
     journal_article_clicked, newsletter_signup, waitlist_signup
   --------------------------------------------------------------------- */
window.dataLayer = window.dataLayer || [];

function pushDataLayerEvent(eventName, customData) {
  if (!eventName) return;

  const currentAttribution = loadAttribution() || {};
  const payload = {
    event: eventName,       // the key GTM triggers match against
    event_name: eventName,  // explicit copy, useful once GA4 is connected
    timestamp: new Date().toISOString(),
    page_path: window.location.pathname,
    page_title: document.title
  };

  ['landing_page', 'referrer', 'first_visit_timestamp'].concat(UTM_KEYS).forEach((key) => {
    if (currentAttribution[key]) payload[key] = currentAttribution[key];
  });

  Object.assign(payload, customData || {});

  try {
    window.dataLayer.push(payload);
    if (isDebugMode()) {
      console.log('%c[Fient dataLayer]', 'color:#B98A9A;font-weight:bold;', payload);
    }
  } catch (err) {
    console.warn('dataLayer push failed:', err);
  }
}

/* ---------------------------------------------------------------------
   DEBUG / VERIFICATION — no visible panel, opt-in console mode only.
   ?debug=true in the URL (sticks for the tab's session), or run
   sessionStorage.setItem('fientDebug','true') directly in the console.
   --------------------------------------------------------------------- */
function isDebugMode() {
  try {
    if (new URLSearchParams(window.location.search).get('debug') === 'true') {
      sessionStorage.setItem('fientDebug', 'true');
      return true;
    }
    return sessionStorage.getItem('fientDebug') === 'true';
  } catch (err) {
    return false;
  }
}

function runAttributionSelfCheck() {
  const current = loadAttribution();
  const hasEmptyUtm = current && UTM_KEYS.some((key) => key in current && !current[key]);
  let pushWorks = true;
  try {
    pushDataLayerEvent('debug_self_check', { note: 'self-check ping, safe to ignore' });
  } catch (err) {
    pushWorks = false;
  }

  const results = [
    ['Attribution object exists', Boolean(current)],
    ['first_visit_timestamp is set', Boolean(current && current.first_visit_timestamp)],
    ['landing_page is set', Boolean(current && current.landing_page)],
    ['No empty-string UTM values stored', !hasEmptyUtm],
    ['pushDataLayerEvent runs without throwing', pushWorks]
  ];

  console.groupCollapsed('%c[Fient] Attribution self-check', 'color:#B98A9A;font-weight:bold;');
  results.forEach(([label, passed]) => console.log(passed ? '✓' : '✗', label));
  console.log('Current attribution:', current);
  console.groupEnd();
}

window.FientDebug = {
  getAttribution: loadAttribution,
  getDataLayer: () => window.dataLayer,
  runSelfCheck: runAttributionSelfCheck
};

if (isDebugMode()) {
  console.log('%c[Fient] Debug mode on', 'color:#B98A9A;font-weight:bold;');
  console.log('Captured attribution:', attribution);
  runAttributionSelfCheck();
}
