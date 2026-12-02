export class UnionFind {
  constructor(size) { this.parent = Array.from({ length: size }, (_, i) => i); }
  find(i) {
    while (this.parent[i] !== i) {
      this.parent[i] = this.parent[this.parent[i]];
      i = this.parent[i];
    }
    return i;
  }
  join(a, b) { this.parent[this.find(a)] = this.find(b); }
}

/** Solve a positive-definite, grounded graph Laplacian with scaled pivoting. */
function solveDense(matrix, rhs) {
  const n = rhs.length;
  if (!n) return [];
  const rows = matrix.map((row, i) => {
    const scale = Math.max(...row.map(Math.abs));
    if (!(scale > 0) || !Number.isFinite(scale)) throw new Error('Invalid conductance');
    return [...row.map((value) => value / scale), rhs[i] / scale];
  });
  for (let col = 0; col < n; col++) {
    let pivot = col;
    for (let row = col + 1; row < n; row++) {
      if (Math.abs(rows[row][col]) > Math.abs(rows[pivot][col])) pivot = row;
    }
    if (Math.abs(rows[pivot][col]) < 1e-14) throw new Error('Unresolved circuit');
    [rows[col], rows[pivot]] = [rows[pivot], rows[col]];
    for (let row = col + 1; row < n; row++) {
      const factor = rows[row][col] / rows[col][col];
      if (!factor) continue;
      rows[row][col] = 0;
      for (let j = col + 1; j <= n; j++) rows[row][j] -= factor * rows[col][j];
    }
  }
  const solution = new Array(n).fill(0);
  for (let row = n - 1; row >= 0; row--) {
    let value = rows[row][n];
    for (let j = row + 1; j < n; j++) value -= rows[row][j] * solution[j];
    solution[row] = value / rows[row][row];
    if (!Number.isFinite(solution[row])) throw new Error('Non-finite result');
  }
  return solution;
}

/** One reference potential per connected island, including isolated vertices. */
export function solveGraph(vertexCount, edges, injection) {
  const connected = new UnionFind(vertexCount);
  for (const edge of edges) if (edge.a !== edge.b) connected.join(edge.a, edge.b);
  const reference = new Map();
  for (let i = 0; i < vertexCount; i++) {
    const island = connected.find(i);
    if (!reference.has(island)) reference.set(island, i);
  }
  const unknown = [];
  const index = new Map();
  for (let i = 0; i < vertexCount; i++) {
    if (reference.get(connected.find(i)) !== i) {
      index.set(i, unknown.length);
      unknown.push(i);
    }
  }
  const matrix = unknown.map(() => new Array(unknown.length).fill(0));
  const rhs = unknown.map((i) => injection[i]);
  for (const { a, b, weight } of edges) {
    if (a === b) continue;
    const ai = index.get(a), bi = index.get(b);
    if (ai !== undefined) matrix[ai][ai] += weight;
    if (bi !== undefined) matrix[bi][bi] += weight;
    if (ai !== undefined && bi !== undefined) {
      matrix[ai][bi] -= weight;
      matrix[bi][ai] -= weight;
    }
  }
  const solution = solveDense(matrix, rhs);
  const potential = new Array(vertexCount).fill(0);
  unknown.forEach((vertex, i) => { potential[vertex] = solution[i]; });
  return { potential, connected };
}
