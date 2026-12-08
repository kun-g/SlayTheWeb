import { createClassicCatalog, validateContentCatalog } from '../packages/content-classic/src/index.js';

const catalog = createClassicCatalog();
const errors = validateContentCatalog(catalog);

if (errors.length > 0) {
  console.error('check:content FAILED:\n' + errors.map((e) => '  - ' + e).join('\n'));
  process.exit(1);
}

console.log(
  `check:content OK: ${Object.keys(catalog.cards).length} card variants, ` +
    `${Object.keys(catalog.relics).length} relics, ` +
    `${Object.keys(catalog.potions).length} potions, ` +
    `${Object.keys(catalog.enemies).length} enemies, ` +
    `${catalog.encounters.length} encounters, ` +
    `${catalog.events.length} events verified with 0 dead refs & 100% template parity.`
);
