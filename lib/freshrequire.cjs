'use strict';
 

const nodePath = require('node:path');

 
function purgeSubtree(rootDir, opts) {
  const o = opts || {};
  const root = nodePath.resolve(String(rootDir || '.')) + nodePath.sep;
  const keep = new Set((Array.isArray(o.keep) ? o.keep : []).map((p) => nodePath.resolve(String(p))));
  const removed = [];
  for (const key of Object.keys(require.cache)) {
    if (!key.startsWith(root)) continue;
    if (key.startsWith(root + 'node_modules' + nodePath.sep)) continue; 
    if (keep.has(key)) continue;
    delete require.cache[key];
    removed.push(key);
  }
  return removed;
}

module.exports = { purgeSubtree };
