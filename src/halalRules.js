// The halal rules on their own, in plain JavaScript, so the phone (src/halal.ts) and the server (link previews in
// api/hit.js) give the same answer for the same product. Types are in halalRules.d.ts.
// «Халяль-сканер» (mockup approved 20.11). The word lists are a starting point for an imam to review before launch.

// Cyrillic has no \b in JS regexps, so word edges are written out.
const L = '(?<![a-zа-яёçğıöşüäéèà])';
const R = '(?![a-zа-яёçğıöşüäéèà])';

/** @type {import('./halalRules').Rule[]} */
export const RULES = [
  // ---- red: forbidden by the Quran ----
  { id: 'pork', level: 'red', re: `свин|${L}сало${R}|бекон|шпик|${L}pork|${L}lard${R}|bacon|pancetta|prosciutto|gelatine? de porc|porcine|schwein|${L}speck${R}|schmalz|varken|${L}spek${R}|reuzel|${L}porc${R}|saindoux|domuz`, tags: 'pork|lard|bacon|pig' },
  { id: 'blood', level: 'red', re: `${L}кров(ь|и|ян)|${L}blood|${L}blut${R}|bloed|${L}sang${R}|${L}kan${R}`, tags: 'blood' },
  { id: 'alcohol', level: 'red', re: `спирт этилов|этиловый спирт|алкогол|${L}вин(о|а|ом|е)${R}|коньяк|${L}ром(а|ом)?${R}|ликёр|ликер|${L}пив(о|а)${R}|водк|виски|бренди|херес|портвейн|${L}alcohol${R}|ethanol|${L}wine${R}|${L}rum${R}|brandy|liqueur|${L}beer${R}|cognac|whisk(e)?y|vodka|sherry|${L}wijn${R}|${L}bier${R}|${L}wein${R}|${L}vin${R}|bière|${L}alkol|şarap|${L}bira${R}`, tags: 'wine|beer|rum|alcohol|liqueur|brandy|cognac|whisky|vodka|ethanol', unless: 'безалкогол|alcohol[- ]?free|non[- ]alcoholic|alcoholvrij|alkoholfrei|sans alcool|0[,.]0 ?%' },
  // ---- yellow: the source decides ----
  { id: 'gelatin', level: 'yellow', e: ['en:e441'], re: `желатин|gelatin|gélatine|jelatin`, tags: 'gelatin', unless: `рыбн(ый|ого) желатин|fish gelatin|vis ?gelatine|fischgelatine|gélatine de poisson|balık jelatini` },
  { id: 'meat', level: 'yellow', re: `говяд|говяж|телят|баран|${L}кури(ц|н)|${L}индейк|${L}утк|${L}мяс(о|а|ной|ные|ного)${R}|ветчин|колбас|сосис|сардел|${L}beef|chicken|turkey|${L}lamb${R}|mutton|${L}veal|${L}meat${R}|${L}ham${R}|sausage|rundvlees|${L}kip${R}|kalkoen|${L}vlees|${L}worst|${L}rind|${L}huhn|hähnchen|${L}pute|fleisch|${L}wurst|${L}boeuf|bœuf|poulet|${L}dinde|viande|sığır|tavuk|hindi|${L}et${R}|sucuk`, tags: 'beef|chicken|turkey|lamb|mutton|veal|meat|ham|sausage|poultry' },
  { id: 'fat', level: 'yellow', re: `животн(ый|ые|ого) жир|жир животн|говяжий жир|топлён|топлен|animal fat|beef fat|tallow|dierlijk vet|rundvet|tierisches fett|rindertalg|graisse animale|suif|hayvansal yağ`, tags: 'animal-fat|tallow|beef-fat' },
  { id: 'e471', level: 'yellow', e: ['en:e471', 'en:e472', 'en:e472a', 'en:e472b', 'en:e472c', 'en:e472d', 'en:e472e', 'en:e472f', 'en:e422', 'en:e570', 'en:e631', 'en:e635'], re: `${L}е?e?\\s?-?47[12][a-f]?${R}|моно- и диглицерид|mono- (and|en|und|et) di-?glycerid|${L}е?e?\\s?-?422${R}|глицерин|glycerin|glycerol|${L}е?e?\\s?-?570${R}|стеаринов|stearic acid`, only: (o) => o.e471 },
  { id: 'carmine', level: 'yellow', e: ['en:e120'], re: `кармин|кошениль|carmine|cochineal|karmijn|karmin|${L}е?e?\\s?-?120${R}` },
  { id: 'shellac', level: 'yellow', e: ['en:e904'], re: `шеллак|shellac|schellack|gomme laque` },
  { id: 'bone', level: 'yellow', e: ['en:e542'], re: `костн|bone phosphate|${L}е?e?\\s?-?542${R}` },
  { id: 'cysteine', level: 'yellow', e: ['en:e920'], re: `цистеин|cysteine|cystein|${L}е?e?\\s?-?920${R}` },
  { id: 'rennet', level: 'yellow', re: `сычуж|химозин|пепсин|rennet|chymosin|pepsin|stremsel|${L}lab${R}|présure|peynir mayası`, tags: 'rennet|pepsin', unless: `микроб|микробиальн|microbial|vegetarian rennet|microbieel|mikrobiell` },
  { id: 'flavour', level: 'yellow', re: `на спирту|спиртов(ой|ого) экстракт|экстракт ванил|vanilla extract|vanille-?extract|vanilleextrakt|extrait de vanille`, tags: 'vanilla-extract' },
  { id: 'sea', level: 'yellow', re: `креветк|кальмар|миди(я|и|й)|${L}краб(?!ов(ые|ых) палоч)|осьминог|омар|лобстер|устриц|гребеш|shrimp|prawn|squid|mussel|${L}crab|octopus|lobster|oyster|scallop|garnal|inktvis|mossel|krab|garnele|tintenfisch|muschel|crevette|calmar|moule|karides|kalamar|midye`, tags: 'shrimp|prawn|squid|mussel|crab|octopus|lobster|oyster|scallop|shellfish|crustacean|mollusc', only: (o) => o.sea },
];

const MEAT_CATS = /^en:(meats|prepared-meats|sausages|hams|poultries|poultry|beef|meat-|chicken|turkey|lamb|salami|charcuterie|deli-meats)/;

export const norm = (s) => s.toLowerCase().replace(/ё/g, 'е');
const cache = new Map();
export const rx = (s) => { let r = cache.get(s); if (!r) { r = new RegExp(s, 'i'); cache.set(s, r); } return r; };

/** Which rules a product trips, and the colour of the answer. */
export function checkProduct(p, o, mine) {
  const text = norm(p.ing ?? '');
  const tags = (p.tags ?? '').toLowerCase();
  const adds = p.adds ?? [];
  const found = [];
  for (const r of RULES) {
    if (r.only && !r.only(o)) continue;
    const hit = (r.e && r.e.some((e) => adds.includes(e)))
      || (r.re && text && rx(r.re).test(text))
      || (r.tags && tags && rx(`(^|[ ,:-])(${r.tags})([ ,-]|$)`).test(tags));
    if (!hit) continue;
    if (r.unless && rx(r.unless).test(text) && !(r.e && r.e.some((e) => adds.includes(e)))) {
      // «безалкогольное», «рыбный желатин», «микробный фермент»: only skip when nothing else points to the rule
      if (!(r.re && rx(r.re).test(text.replace(rx(r.unless), '')))) continue;
    }
    found.push({ id: r.id, level: r.level });
  }
  if (!found.some((f) => f.id === 'meat') && (p.cats ?? []).some((c) => MEAT_CATS.test(c))) found.push({ id: 'meat', level: 'yellow' });
  // Pork gelatin is already pork: one red line is enough.
  if (found.some((f) => f.id === 'pork')) { const i = found.findIndex((f) => f.id === 'gelatin'); if (i >= 0) found.splice(i, 1); }
  // A certified product with alcohol listed is usually a flavour carrier the certifier accepted: ask, don't condemn.
  if (p.label) for (const f of found) if (f.id === 'alcohol') f.level = 'yellow';
  const red = found.some((f) => f.level === 'red');
  const verdict = red ? 'red' : p.label || mine ? 'green' : found.length ? 'yellow' : text || tags ? 'clean' : 'unknown';
  return { verdict, found };
}

// ---------- one product from Open Food Facts ----------

export const OFF_FIELDS = 'code,product_name,product_name_ru,product_name_en,brands,image_front_small_url,ingredients_text,ingredients_text_ru,ingredients_text_en,ingredients_tags,labels_tags,additives_tags,categories_tags';

/** The product as the scanner keeps it, from the open database's answer; null when it has no product. */
export function fromOff(code, x, lang, unnamed) {
  if (!x) return null;
  const str = (v) => String(v ?? '').trim();
  const name = str((lang === 'en' ? x.product_name_en : x.product_name_ru) || x.product_name || x.product_name_en || x.product_name_ru);
  const ing = str((lang === 'en' ? x.ingredients_text_en : x.ingredients_text_ru) || x.ingredients_text || x.ingredients_text_en || x.ingredients_text_ru);
  const arr = (v) => (Array.isArray(v) ? v.map(String) : []);
  const labels = arr(x.labels_tags);
  const img = str(x.image_front_small_url);
  return {
    code, n: name || unnamed, brand: str(x.brands).split(',')[0].trim() || undefined,
    img: /^https:\/\/images\.openfoodfacts\.org\//.test(img) ? img : undefined,
    ing: ing.slice(0, 1500) || undefined,
    tags: arr(x.ingredients_tags).map((t) => t.replace(/^[a-z]{2}:/, '').replace(/-/g, ' ')).join(', ').slice(0, 3000) || undefined,
    adds: arr(x.additives_tags), cats: arr(x.categories_tags).slice(0, 40),
    label: labels.some((l) => /halal|helal/i.test(l)),
    t: Date.now(),
  };
}
