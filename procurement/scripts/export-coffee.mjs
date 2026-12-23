import {writeFileSync} from 'node:fs';
import {categories,sourceMappings,brandsAndCollections,brandSubcategories} from '../src/catalog.mjs';

const target=process.argv[2];
if(!target)throw new Error('Usage: node scripts/export-coffee.mjs /absolute/path/to/coffee/public/procurement-taxonomy.js');
const snapshot={source:'弘泰智慧集採 mock-v1',generatedAt:'2026-12-23',categories,sourceMappings,brandsAndCollections,brandSubcategories};
writeFileSync(target,'(function(global){\n\'use strict\';\n// Generated from HTC procurement mock fixture. Reference taxonomy only; no supplier or sales authorization.\nglobal.CoffeeProcurementTaxonomy='+JSON.stringify(snapshot)+';\n})(window);\n');
