/* FIENTY — TensorPass AI Connect demo tools.
   All products, scent notes, formats and prices below are demonstration concepts,
   not confirmed Fient products, formulas, stock or commercial terms. */
(() => {
  const demoCatalog = [
    { name: 'After the Rain', family: 'fresh, green and earthy', mood: 'calm, refreshing and reflective', notes: 'bergamot and green leaves; a rain-inspired accord and violet leaf; vetiver, cedarwood and soft musk', formats: ['180g candle — ₦18,500', '100ml reed diffuser — ₦17,500', '60g wax melts — ₦8,500'] },
    { name: 'Golden Hours', family: 'warm, creamy and subtly sweet', mood: 'comfort, happiness and contentment', notes: 'mandarin and bergamot; orange blossom and a honey accord; vanilla, sandalwood and amber', formats: ['180g candle — ₦18,500', '100ml reed diffuser — ₦17,500', '60g wax melts — ₦8,500'] },
    { name: 'The Familiar', family: 'woody, musky and rich', mood: 'nostalgia, intimacy and quiet confidence', notes: 'black pepper and bergamot; black tea and fig; cedarwood, amber and musk', formats: ['180g candle — ₦18,500', '100ml reed diffuser — ₦17,500', '60g wax melts — ₦8,500'] },
    { name: 'A Place in Bloom', family: 'delicate, floral and lightly fruity', mood: 'renewal, optimism and lightness', notes: 'pear and mandarin; peony and jasmine; white musk and soft woods', formats: ['180g candle — ₦18,500', '100ml reed diffuser — ₦17,500', '60g wax melts — ₦8,500'] }
  ];
  const gifts = [
    { name: 'The First Encounter', contents: 'four 50g mini candles', price: '₦29,500' },
    { name: 'A Moment for Two', contents: 'two 180g candles; choose any two scents', price: '₦35,000' },
    { name: 'The Fient Collection', contents: 'four 180g candles, one of each scent', price: '₦68,000' }
  ];
  const chat = document.querySelector('aiconnect-chat');
  if (!chat) return;
  chat.tools = {
    async listTools() {
      return [
        { name: 'search_fient_collection', description: 'Search Fient demonstration scent concepts by name, scent family, mood or notes. Use this before recommending a scent.', inputSchema: { type: 'object', properties: { query: { type: 'string', description: 'A scent name, preference, mood, family or note' } }, required: ['query'] } },
        { name: 'compare_fient_scents', description: 'Compare two or more Fient demonstration scent concepts.', inputSchema: { type: 'object', properties: { names: { type: 'array', items: { type: 'string' }, description: 'Names of the scents to compare' } }, required: ['names'] } },
        { name: 'get_fient_gift_sets', description: 'Return the current demonstration gift-set concepts and their illustrative contents and prices.', inputSchema: { type: 'object', properties: {} } }
      ];
    },
    async callTool(name, args) {
      if (name === 'search_fient_collection') {
        const q = String(args.query || '').toLowerCase();
        const matches = demoCatalog.filter(p => `${p.name} ${p.family} ${p.mood} ${p.notes}`.toLowerCase().includes(q));
        return JSON.stringify({ notice: 'DEMONSTRATION CONCEPTS ONLY. Not confirmed products, tested formulas, stock or final commercial prices.', results: matches });
      }
      if (name === 'compare_fient_scents') {
        const names = Array.isArray(args.names) ? args.names.map(x => String(x).toLowerCase()) : [];
        const results = demoCatalog.filter(p => names.some(n => p.name.toLowerCase().includes(n)));
        return JSON.stringify({ notice: 'DEMONSTRATION CONCEPTS ONLY. Not confirmed products or tested formulas.', results });
      }
      if (name === 'get_fient_gift_sets') {
        return JSON.stringify({ notice: 'DEMONSTRATION GIFT SETS AND ILLUSTRATIVE PRICES ONLY. Not available for purchase.', results: gifts });
      }
      throw new Error(`Unknown tool: ${name}`);
    }
  };
})();
