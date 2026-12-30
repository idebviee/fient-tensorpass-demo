/* =====================================================================
   FIENT — assets/js/main.js
   -----------------------------------------------------------------------
   Shared site-wide behavior, loaded on every page after analytics.js.
   This is the same interaction logic as the single-file prototype's
   script.js, minus the hash-based view router — that's gone because
   Shop/Our Story/Journal/etc. are real, separate pages now, so real
   navigation (plain <a href> links) does what the router used to
   simulate. Nothing here needs to know which page it's on.
   ===================================================================== */

/* ---------------------------------------------------------------------
   EMAIL SIGNUP — shared by the Newsletter and Waitlist sections (and
   reusable for future placements: scent_finder, product_interest,
   journal — just add a form with class="email-form" and a
   data-source attribute).
   --------------------------------------------------------------------- */
function handleEmailSignup(formEl) {
  formEl.addEventListener('submit', (e) => {
    e.preventDefault();

    const signupSource = formEl.dataset.source || 'unknown';
    const emailInput = formEl.querySelector('input[type="email"]');
    const consentInput = formEl.querySelector('input[type="checkbox"]');
    const messageEl = formEl.querySelector('.email-form-message');

    messageEl.classList.remove('is-success', 'is-error');

    if (!emailInput.value.trim() || !emailInput.checkValidity()) {
      messageEl.textContent = 'Please enter a valid email address.';
      messageEl.classList.add('is-error');
      return;
    }

    /* -----------------------------------------------------------------
       FUTURE INTEGRATION POINT
       This is where a real request to an email marketing platform
       (Klaviyo, Mailchimp, etc.) belongs — something like:

         fetch('/api/subscribe', {
           method: 'POST',
           body: JSON.stringify({
             email: emailInput.value.trim(),
             signup_source: signupSource,
             consent: consentInput.checked,
             ...loadAttribution() // carries the original UTMs along with the signup
           })
         })

       For now this only simulates success locally — nothing is sent
       or stored anywhere permanent. Do NOT treat localStorage as
       real, secure email storage.
       ----------------------------------------------------------------- */
    const isWaitlist = signupSource === 'waitlist';
    messageEl.textContent = isWaitlist ? "You're in. We'll remember." : "You're on the list.";
    messageEl.classList.add('is-success');
    formEl.classList.add('is-success');

    pushDataLayerEvent(isWaitlist ? 'waitlist_signup' : 'newsletter_signup', {
      signup_source: signupSource,
      consent: Boolean(consentInput && consentInput.checked)
    });
  });
}

document.addEventListener('DOMContentLoaded', () => {

  /* -----------------------------------------------------------------
     1. STICKY NAV
     ----------------------------------------------------------------- */
  const header = document.getElementById('site-header');
  const SCROLL_THRESHOLD = 40;
  let ticking = false;

  function updateHeaderState() {
    header.classList.toggle('is-scrolled', window.scrollY > SCROLL_THRESHOLD);
    ticking = false;
  }
  window.addEventListener('scroll', () => {
    if (!ticking) { window.requestAnimationFrame(updateHeaderState); ticking = true; }
  });
  updateHeaderState();

  /* -----------------------------------------------------------------
     2. MOBILE MENU
     Closes on: a link click, the X (hamburger toggling closed),
     Escape, and tapping the panel background outside the links.
     ----------------------------------------------------------------- */
  const hamburger = document.getElementById('hamburger-btn');
  const mobileNav = document.getElementById('mobile-nav');
  const mobileNavLinks = mobileNav.querySelectorAll('a');

  function openMobileNav() {
    hamburger.classList.add('is-open');
    mobileNav.classList.add('is-open');
    hamburger.setAttribute('aria-expanded', 'true');
    hamburger.setAttribute('aria-label', 'Close menu');
    document.body.style.overflow = 'hidden';
  }
  function closeMobileNav() {
    hamburger.classList.remove('is-open');
    mobileNav.classList.remove('is-open');
    hamburger.setAttribute('aria-expanded', 'false');
    hamburger.setAttribute('aria-label', 'Open menu');
    document.body.style.overflow = '';
  }

  hamburger.addEventListener('click', () => {
    mobileNav.classList.contains('is-open') ? closeMobileNav() : openMobileNav();
  });
  mobileNavLinks.forEach((link) => link.addEventListener('click', closeMobileNav));
  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && mobileNav.classList.contains('is-open')) closeMobileNav();
  });
  mobileNav.addEventListener('click', (e) => {
    if (e.target === mobileNav) closeMobileNav();
  });

  /* -----------------------------------------------------------------
     3. SCROLL-REVEAL
     ----------------------------------------------------------------- */
  const revealObserver = new IntersectionObserver((entries) => {
    entries.forEach((entry) => {
      if (entry.isIntersecting) {
        entry.target.classList.add('is-visible');
        revealObserver.unobserve(entry.target);
      }
    });
  }, { threshold: 0.15, rootMargin: '0px 0px -60px 0px' });
  document.querySelectorAll('.reveal').forEach((el) => revealObserver.observe(el));

  /* -----------------------------------------------------------------
     4. EMAIL SIGNUP FORMS (present on Home; harmless no-op elsewhere)
     ----------------------------------------------------------------- */
  document.querySelectorAll('.email-form').forEach((form) => handleEmailSignup(form));

  /* -----------------------------------------------------------------
     5. JOURNAL CARD CLICKS — tracked wherever a .journal-card appears
     (the Journal hub, Home's preview, or a "related articles" block).
     ----------------------------------------------------------------- */
  document.querySelectorAll('.journal-card[data-journal-title]').forEach((card) => {
    card.addEventListener('click', () => {
      pushDataLayerEvent('journal_article_clicked', { article_title: card.dataset.journalTitle });
    });
  });

  /* -----------------------------------------------------------------
     6. SCENT FINDER TEASER BUTTON (Home only; harmless no-op elsewhere)
     The real quiz is a later phase — for now this just gives a small,
     honest acknowledgment instead of doing nothing at all.
     ----------------------------------------------------------------- */
  const sfpBtn = document.getElementById('scent-finder-preview-btn');
  if (sfpBtn) {
    sfpBtn.addEventListener('click', () => {
      sfpBtn.textContent = 'The full experience is coming soon';
      sfpBtn.disabled = true;
    });
  }

  /* -----------------------------------------------------------------
     7. FOOTER YEAR
     ----------------------------------------------------------------- */
  const yearEl = document.getElementById('current-year');
  if (yearEl) yearEl.textContent = new Date().getFullYear();

});
