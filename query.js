import { foldScript } from "./script-search.js";
import { matcher, searchKey } from "./passages.js";

// An OR of clauses. Each clause must contain at least one positive term.
// Without operators, preserve the original phrase-search semantics.
export function compileQuery(input, flexible, whole, advanced) {
  const terms = advanced
    ? input.trim().match(/"[^"]*"|[^\s"]+|"/gu) || []
    : [input];
  const groups = [[]];
  let neg = false,
    need = true;
  for (const token of terms) {
    const group = groups.at(-1);
    if (advanced && (token === "OR" || token === "AND")) {
      if (need || neg) return null;
      if (token === "OR") groups.push([]);
      need = true;
      continue;
    }
    if (advanced && token === "NOT") {
      if (neg || !group.length) return null;
      neg = need = true;
      continue;
    }
    if (!need || (advanced && token === '"')) return null;
    const raw = advanced && token.startsWith('"') ? token.slice(1, -1) : token;
    const find = matcher(raw, flexible, whole);
    if (!find) return null;
    group.push({ find, neg, key: foldScript(searchKey(raw)).trim() });
    need = neg = false;
  }
  if (need) return null;
  function* matches(text) {
    if (groups.length === 1 && groups[0].length === 1) {
      yield* groups[0][0].find(text);
      return;
    }
    const hits = new Map();
    for (const group of groups) {
      if (!group.every((term) => term.neg === term.find(text).next().done))
        continue;
      for (const term of group)
        if (!term.neg)
          for (const hit of term.find(text)) {
            hits.set(hit.from, hit);
            if (hits.size >= 300) break;
          }
    }
    yield* [...hits.values()].sort((a, b) => a.from - b.from);
  }
  // Negative and whole-word conditions must always be verified against original text.
  matches.possible = (key) => {
    if (!flexible) return true;
    // Apply the same folding to older cached page keys without rewriting them.
    key = foldScript(key);
    return groups.some((group) =>
      group.every((term) => term.neg || key.includes(term.key)),
    );
  };
  return matches;
}
