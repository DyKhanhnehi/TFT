// Tạo public/demo/stats.json từ trận giả để bản test có số liệu mẫu.
import fs from 'node:fs';
import path from 'node:path';
import { makeMatch } from './sim.mjs';
import { emptyAgg, compactMatch, addMatch, finalize } from '../aggregate.mjs';

const here = path.dirname(new URL(import.meta.url).pathname);
const agg = emptyAgg(19);
const regions = ['na1', 'euw1', 'eun1', 'kr', 'vn2'];
for (let i = 0; i < 3000; i++) addMatch(agg, compactMatch(makeMatch(`DEMO_${i}`), regions[i % regions.length]));
const stats = finalize(agg, { regions });
fs.writeFileSync(path.join(here, '../../public/demo/stats.json'), JSON.stringify(stats));
console.log(`demo stats: ${stats.matches} trận, ${stats.comps.length} đội hình, ${stats.champions.length} tướng, ${stats.items.length} đồ, ${stats.augments.length} nâng cấp`);
