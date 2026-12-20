/**
 * Prefix Trie (radix-like character trie) — O(L) prefix insertion & lookup
 * where L is the length of the query string.
 */

interface TrieNode<T> {
  children: Map<string, TrieNode<T>>;
  values: T[];
}

export class PrefixTrie<T> {
  private readonly root: TrieNode<T> = { children: new Map(), values: [] };

  insert(key: string, value: T): void {
    const normalized = key.trim().toLowerCase();
    if (!normalized) return;

    let current = this.root;
    for (const ch of normalized) {
      let next = current.children.get(ch);
      if (!next) {
        next = { children: new Map(), values: [] };
        current.children.set(ch, next);
      }
      current = next;
    }
    current.values.push(value);
  }

  searchPrefix(prefix: string, limit = 20): T[] {
    const normalized = prefix.trim().toLowerCase();
    if (!normalized) return [];

    let current = this.root;
    for (const ch of normalized) {
      const next = current.children.get(ch);
      if (!next) return [];
      current = next;
    }

    const results: T[] = [];
    const stack: TrieNode<T>[] = [current];
    while (stack.length > 0 && results.length < limit) {
      const node = stack.pop()!;
      for (const value of node.values) {
        results.push(value);
        if (results.length >= limit) break;
      }
      for (const child of node.children.values()) {
        stack.push(child);
      }
    }
    return results;
  }
}
