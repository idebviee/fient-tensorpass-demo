# Fient + TensorPass AI Connect (local demo)

This is a first integration pass on the homepage only. It adds the TensorPass Web Components chat launcher, named Fienty, and three browser-side demonstration tools for searching scent concepts, comparing scents and viewing gift-set concepts.

## Important scope notes
- The site key is a public publishable key. It is embedded in the page as TensorPass documentation permits. Do not treat it as a secret.
- The key was issued for `localhost.com`; TensorPass documentation says it also works on `http://localhost` and `http://127.0.0.1` at any port.
- The Explore domain-verification line is not configured. That is not needed for local chat testing.
- Scent names, notes, product formats, sizes and prices in Fienty's tool data are demonstration concepts only, not confirmed formulas, inventory, final prices or purchasable products.
- This first pass uses client-side tools and does not require an MCP server.

## Run locally
1. Keep the folder structure intact.
2. Open a terminal in this `FIENT` folder.
3. Run `python -m http.server 8000`.
4. Open `http://localhost:8000` in a browser.
5. Click **Ask Fienty** and test a question such as “I like fresh, clean scents. What would you recommend?”

If Python is not available, use another simple local static server. Do not open the page by double-clicking `index.html`; use the local server.
