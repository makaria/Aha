export const INF = 32767;
const MAX_DIAL_DIST = 256;

export interface BoardTopology {
  readonly rows: number;
  readonly cols: number;
  readonly size: number;
  /** Length is `size * 6`; unused slots are filled with -1. */
  readonly neighbors: Int32Array;
  readonly neighborCount: Uint8Array;
  /** 1 for real board border cells, 0 for interior cells. */
  readonly isBorder: Uint8Array;
  /** Optional: in ROI windows, 1 marks outer boundary ring (Rim) cells. */
  readonly isRim?: Uint8Array;
}

export interface EscapeField1Cut {
  readonly dist: Int16Array;
  readonly routes: Uint16Array;
}

export interface EscapeField2Cut {
  /** 2-Cut anti-block distance: 0=open border, 1=unstoppable fork, INF=no 2-cut escape. */
  readonly v2: Int16Array;
  /** Best single neighbor v2 value (recorded even when v2 === INF). */
  readonly firstMin: Int16Array;
  /** Number of neighbors with v2[nb] <= v2[u] - 1. */
  readonly support: Uint8Array;
}

/** Reusable typed-array buffers to avoid GC pressure inside hot search loops. */
export interface FieldWorkspace {
  readonly dist1: Int16Array;
  readonly routes1: Uint16Array;
  readonly v2: Int16Array;
  readonly firstMin: Int16Array;
  readonly support: Uint8Array;
  readonly hits: Uint8Array;
  readonly queue: Int32Array;
  readonly visited: Uint32Array;
  /** Choke scan reusable buffers */
  readonly fromStart: Uint16Array;
  readonly layerCount: Uint16Array;
  readonly layerNode: Int32Array;
  /** Dial bucket queue reusable buffers (ROI local fields) */
  readonly bucketHead: Int32Array;
  readonly bucketNext: Int32Array;
  readonly processed: Uint32Array;
  visitStamp: number;
  procStamp: number;
}

/** Sound ROI window context for large boards (when radius R=8, |W| <= 217). */
export interface RoiContext {
  readonly topo: BoardTopology;
  readonly blocked: Uint8Array;
  readonly cat: number;
  readonly localToGlobal: Int32Array;
  /** Exact exterior 1-Cut boundary values on Rim cells. */
  readonly rimD1: Int16Array;
  readonly rimRoutes1: Uint16Array;
  /** Pre-bucketed exterior 1-Cut / 2-Cut arrival event lists indexed by distance d. */
  readonly rimD1Buckets: readonly (readonly number[])[];
  readonly rimHit1Buckets: readonly (readonly number[])[];
  readonly rimHit2Buckets: readonly (readonly number[])[];
  readonly maxRimD1: number;
  readonly maxRimEvent2: number;
}

const EVEN_ROW_DIRS: ReadonlyArray<readonly [number, number]> = [
  [-1, -1],
  [-1, 0],
  [0, -1],
  [0, 1],
  [1, -1],
  [1, 0],
];

const ODD_ROW_DIRS: ReadonlyArray<readonly [number, number]> = [
  [-1, 0],
  [-1, 1],
  [0, -1],
  [0, 1],
  [1, 0],
  [1, 1],
];

const topologyCache = new Map<string, BoardTopology>();

export function buildBoardTopology(rows: number, cols: number): BoardTopology {
  const key = `${rows}x${cols}`;
  const cached = topologyCache.get(key);
  if (cached) return cached;

  const size = rows * cols;
  const neighbors = new Int32Array(size * 6).fill(-1);
  const neighborCount = new Uint8Array(size);
  const isBorder = new Uint8Array(size);

  for (let r = 0; r < rows; r++) {
    const dirs = (r & 1) === 0 ? EVEN_ROW_DIRS : ODD_ROW_DIRS;
    for (let c = 0; c < cols; c++) {
      const idx = r * cols + c;
      if (r === 0 || r === rows - 1 || c === 0 || c === cols - 1) {
        isBorder[idx] = 1;
      }
      let cnt = 0;
      const base = idx * 6;
      for (let d = 0; d < 6; d++) {
        const nr = r + dirs[d][0];
        const nc = c + dirs[d][1];
        if (nr >= 0 && nr < rows && nc >= 0 && nc < cols) {
          neighbors[base + cnt] = nr * cols + nc;
          cnt++;
        }
      }
      neighborCount[idx] = cnt;
    }
  }

  const topo: BoardTopology = { rows, cols, size, neighbors, neighborCount, isBorder };
  if (size <= 400) {
    topologyCache.set(key, topo);
  }
  return topo;
}

export function createFieldWorkspace(size: number): FieldWorkspace {
  return {
    dist1: new Int16Array(size),
    routes1: new Uint16Array(size),
    v2: new Int16Array(size),
    firstMin: new Int16Array(size),
    support: new Uint8Array(size),
    hits: new Uint8Array(size),
    queue: new Int32Array(size),
    visited: new Uint32Array(size),
    fromStart: new Uint16Array(size),
    layerCount: new Uint16Array(MAX_DIAL_DIST),
    layerNode: new Int32Array(MAX_DIAL_DIST),
    bucketHead: new Int32Array(MAX_DIAL_DIST).fill(-1),
    bucketNext: new Int32Array(size).fill(-1),
    processed: new Uint32Array(size),
    visitStamp: 1,
    procStamp: 1,
  };
}

/** Standard full-board 1-Cut multi-source reverse BFS. */
export function compute1CutField(
  topo: BoardTopology,
  blocked: Uint8Array,
  ws?: FieldWorkspace,
): EscapeField1Cut {
  const { size, neighbors, neighborCount, isBorder } = topo;
  const dist = ws ? ws.dist1 : new Int16Array(size);
  const routes = ws ? ws.routes1 : new Uint16Array(size);
  const queue = ws ? ws.queue : new Int32Array(size);

  dist.fill(INF);
  routes.fill(0);

  let head = 0;
  let tail = 0;

  for (let i = 0; i < size; i++) {
    if (isBorder[i] === 1 && blocked[i] === 0) {
      dist[i] = 0;
      routes[i] = 1;
      queue[tail++] = i;
    }
  }

  while (head < tail) {
    const u = queue[head++];
    const nextDist = dist[u] + 1;
    const ru = routes[u];
    const base = u * 6;
    const cnt = neighborCount[u];

    for (let k = 0; k < cnt; k++) {
      const nb = neighbors[base + k];
      if (blocked[nb] !== 0) continue;

      const cur = dist[nb];
      if (cur === INF) {
        dist[nb] = nextDist;
        routes[nb] = ru;
        queue[tail++] = nb;
      } else if (cur === nextDist) {
        const sum = routes[nb] + ru;
        routes[nb] = sum > 1000 ? 1000 : sum;
      }
    }
  }

  return { dist, routes };
}

/** Standard full-board O(V) 2-Cut anti-block escape field. */
export function compute2CutField(
  topo: BoardTopology,
  blocked: Uint8Array,
  ws?: FieldWorkspace,
): EscapeField2Cut {
  const { size, neighbors, neighborCount, isBorder } = topo;
  const v2 = ws ? ws.v2 : new Int16Array(size);
  const firstMin = ws ? ws.firstMin : new Int16Array(size);
  const support = ws ? ws.support : new Uint8Array(size);
  const hits = ws ? ws.hits : new Uint8Array(size);
  const queue = ws ? ws.queue : new Int32Array(size);

  v2.fill(INF);
  firstMin.fill(INF);
  support.fill(0);
  hits.fill(0);

  let head = 0;
  let tail = 0;

  for (let i = 0; i < size; i++) {
    if (isBorder[i] === 1 && blocked[i] === 0) {
      v2[i] = 0;
      firstMin[i] = 0;
      queue[tail++] = i;
    }
  }

  while (head < tail) {
    const u = queue[head++];
    const du = v2[u];
    const base = u * 6;
    const cnt = neighborCount[u];

    for (let k = 0; k < cnt; k++) {
      const nb = neighbors[base + k];
      if (blocked[nb] !== 0 || isBorder[nb] === 1) continue;

      const h = hits[nb] + 1;
      hits[nb] = h;

      if (h === 1) {
        firstMin[nb] = du;
        support[nb] = 1;
      } else if (h === 2) {
        v2[nb] = du + 1;
        support[nb] = 2;
        queue[tail++] = nb;
      } else if (du + 1 === v2[nb]) {
        support[nb]++;
      }
    }
  }

  return { v2, firstMin, support };
}

/**
 * Extracts a sound local ROI window of radius `radius` centered at `rootCat`:
 * 1. Temporarily blocks interior I (`hexDist < R` and open), runs 1 global 1-Cut/2-Cut pass;
 * 2. Extracts exact exterior Rim arrival events (`rimD1Buckets`, `rimHit1Buckets`, `rimHit2Buckets`);
 * 3. Restores `fullBlocked` and returns the compact subgraph (|W| <= 217 for R=8).
 */
export function extractRoiWindow(
  fullTopo: BoardTopology,
  fullBlocked: Uint8Array,
  rootCat: number,
  radius = 8,
): RoiContext {
  const { rows, cols, size, neighbors, neighborCount, isBorder } = fullTopo;
  const globalToLocal = new Int32Array(size).fill(-1);
  const localToGlobalList: number[] = [];
  const isRimList: number[] = [];
  const tempBlockedIndices: number[] = [];

  // Bounded BFS extracts hexDist <= radius without scanning all 10,000 cells.
  const qCell: number[] = [rootCat];
  const qDist: number[] = [0];
  globalToLocal[rootCat] = 0;
  localToGlobalList.push(rootCat);
  isRimList.push(0);

  for (let head = 0; head < qCell.length; head++) {
    const g = qCell[head];
    const d = qDist[head];

    if (d < radius && fullBlocked[g] === 0) {
      tempBlockedIndices.push(g);
    }

    if (d >= radius) continue;

    const base = g * 6;
    const cnt = neighborCount[g];
    for (let k = 0; k < cnt; k++) {
      const nb = neighbors[base + k];
      if (globalToLocal[nb] !== -1) continue;
      const nd = d + 1;
      globalToLocal[nb] = localToGlobalList.length;
      localToGlobalList.push(nb);
      isRimList.push(nd === radius && isBorder[nb] === 0 ? 1 : 0);
      qCell.push(nb);
      qDist.push(nd);
    }
  }

  // Temporarily block interior I for exact exterior rim values.
  for (let i = 0; i < tempBlockedIndices.length; i++) {
    fullBlocked[tempBlockedIndices[i]] = 1;
  }

  const fullWs = createFieldWorkspace(size);
  const extF1 = compute1CutField(fullTopo, fullBlocked, fullWs);
  const extF2 = compute2CutField(fullTopo, fullBlocked, fullWs);

  for (let i = 0; i < tempBlockedIndices.length; i++) {
    fullBlocked[tempBlockedIndices[i]] = 0;
  }

  const localSize = localToGlobalList.length;
  const localToGlobal = Int32Array.from(localToGlobalList);
  const localNeighbors = new Int32Array(localSize * 6).fill(-1);
  const localNeighborCount = new Uint8Array(localSize);
  const localIsBorder = new Uint8Array(localSize);
  const localIsRim = new Uint8Array(localSize);
  const localBlocked = new Uint8Array(localSize);
  const rimD1 = new Int16Array(localSize).fill(INF);
  const rimRoutes1 = new Uint16Array(localSize);

  const rimD1Buckets: number[][] = Array.from({ length: MAX_DIAL_DIST }, () => []);
  const rimHit1Buckets: number[][] = Array.from({ length: MAX_DIAL_DIST }, () => []);
  const rimHit2Buckets: number[][] = Array.from({ length: MAX_DIAL_DIST }, () => []);
  let maxRimD1 = 0;
  let maxRimEvent2 = 0;

  const clampD = (d: number) => Math.min(d, MAX_DIAL_DIST - 2);

  for (let l = 0; l < localSize; l++) {
    const g = localToGlobal[l];
    localIsBorder[l] = isBorder[g];
    localIsRim[l] = isRimList[l];
    localBlocked[l] = fullBlocked[g];

    const gBase = g * 6;
    const gCnt = neighborCount[g];
    const lBase = l * 6;
    let lCnt = 0;
    for (let k = 0; k < gCnt; k++) {
      const lNb = globalToLocal[neighbors[gBase + k]];
      if (lNb !== -1) {
        localNeighbors[lBase + lCnt] = lNb;
        lCnt++;
      }
    }
    localNeighborCount[l] = lCnt;

    if (localIsRim[l] === 1 && localBlocked[l] === 0) {
      const d1 = extF1.dist[g];
      if (d1 < INF) {
        const cd1 = clampD(d1);
        rimD1[l] = cd1;
        rimRoutes1[l] = Math.max(1, extF1.routes[g]);
        rimD1Buckets[cd1].push(l);
        if (cd1 > maxRimD1) maxRimD1 = cd1;
      }

      // Exterior 2-Cut arrival events:
      // - firstMin[g]: distance of the 1st best exterior neighbor
      // - v2[g] - 1:   distance of the 2nd best exterior neighbor
      const fm = extF2.firstMin[g];
      const v2g = extF2.v2[g];
      if (fm < INF) {
        const c1 = clampD(fm);
        rimHit1Buckets[c1].push(l);
        if (c1 > maxRimEvent2) maxRimEvent2 = c1;
      }
      if (v2g < INF && v2g >= 1) {
        const c2 = clampD(v2g - 1);
        rimHit2Buckets[c2].push(l);
        if (c2 > maxRimEvent2) maxRimEvent2 = c2;
      }
    }
  }

  return {
    topo: {
      rows,
      cols,
      size: localSize,
      neighbors: localNeighbors,
      neighborCount: localNeighborCount,
      isBorder: localIsBorder,
      isRim: localIsRim,
    },
    blocked: localBlocked,
    cat: 0,
    localToGlobal,
    rimD1,
    rimRoutes1,
    rimD1Buckets,
    rimHit1Buckets,
    rimHit2Buckets,
    maxRimD1,
    maxRimEvent2,
  };
}

/**
 * Exact linear-time ROI local 1-Cut field using zero-allocation intrusive Dial buckets.
 */
export function computeRoi1CutField(
  roi: RoiContext,
  blocked: Uint8Array,
  ws: FieldWorkspace,
): EscapeField1Cut {
  const { topo, rimD1Buckets, rimRoutes1, maxRimD1 } = roi;
  const { size, neighbors, neighborCount, isBorder } = topo;
  const dist = ws.dist1;
  const routes = ws.routes1;
  const bHead = ws.bucketHead;
  const bNext = ws.bucketNext;
  const proc = ws.processed;
  const stamp = ++ws.procStamp;

  dist.fill(INF);
  routes.fill(0);
  bHead.fill(-1);

  let minD = MAX_DIAL_DIST;
  let maxD = -1;

  const pushBucket = (d: number, u: number) => {
    bNext[u] = bHead[d];
    bHead[d] = u;
    if (d < minD) minD = d;
    if (d > maxD) maxD = d;
  };

  for (let i = 0; i < size; i++) {
    if (isBorder[i] === 1 && blocked[i] === 0) {
      dist[i] = 0;
      routes[i] = 1;
      pushBucket(0, i);
    }
  }

  for (let d = 0; d <= maxRimD1; d++) {
    const list = rimD1Buckets[d];
    if (list.length === 0) continue;
    for (let i = 0; i < list.length; i++) {
      const u = list[i];
      if (blocked[u] !== 0) continue;
      if (d < dist[u]) {
        dist[u] = d;
        routes[u] = rimRoutes1[u];
        pushBucket(d, u);
      } else if (d === dist[u]) {
        routes[u] = Math.min(1000, routes[u] + rimRoutes1[u]);
      }
    }
  }

  for (let d = minD; d <= maxD && d < MAX_DIAL_DIST - 1; d++) {
    let u = bHead[d];
    while (u !== -1) {
      const nextU = bNext[u];
      if (proc[u] !== stamp && dist[u] === d) {
        proc[u] = stamp;
        const nextDist = d + 1;
        const ru = routes[u];
        const base = u * 6;
        const cnt = neighborCount[u];

        for (let k = 0; k < cnt; k++) {
          const nb = neighbors[base + k];
          if (blocked[nb] !== 0) continue;
          const cur = dist[nb];
          if (nextDist < cur) {
            dist[nb] = nextDist;
            routes[nb] = ru;
            pushBucket(nextDist, nb);
          } else if (nextDist === cur) {
            const sum = routes[nb] + ru;
            routes[nb] = sum > 1000 ? 1000 : sum;
          }
        }
      }
      u = nextU;
    }
  }

  return { dist, routes };
}

/**
 * Exact linear-time ROI local 2-Cut field using zero-allocation intrusive Dial buckets.
 * Injects exterior 1st/2nd arrival events at their exact distances to compete synchronously
 * with interior waves, matching global `compute2CutField` semantics.
 */
export function computeRoi2CutField(
  roi: RoiContext,
  blocked: Uint8Array,
  ws: FieldWorkspace,
): EscapeField2Cut {
  const { topo, rimHit1Buckets, rimHit2Buckets, maxRimEvent2 } = roi;
  const { size, neighbors, neighborCount, isBorder } = topo;
  const v2 = ws.v2;
  const firstMin = ws.firstMin;
  const support = ws.support;
  const hits = ws.hits;
  const bHead = ws.bucketHead;
  const bNext = ws.bucketNext;

  v2.fill(INF);
  firstMin.fill(INF);
  support.fill(0);
  hits.fill(0);
  bHead.fill(-1);

  let minD = MAX_DIAL_DIST;
  let maxD = maxRimEvent2;

  const pushBucket = (d: number, u: number) => {
    const cd = d >= MAX_DIAL_DIST ? MAX_DIAL_DIST - 1 : d;
    bNext[u] = bHead[cd];
    bHead[cd] = u;
    if (cd < minD) minD = cd;
    if (cd > maxD) maxD = cd;
  };

  const applyHit = (nb: number, du: number) => {
    if (blocked[nb] !== 0 || isBorder[nb] === 1) return;
    const h = hits[nb] + 1;
    hits[nb] = h;
    if (h === 1) {
      firstMin[nb] = du;
      support[nb] = 1;
    } else if (h === 2) {
      const settled = du + 1;
      v2[nb] = settled;
      support[nb] = 2;
      pushBucket(settled, nb);
    } else if (du + 1 === v2[nb]) {
      support[nb]++;
    }
  };

  for (let i = 0; i < size; i++) {
    if (isBorder[i] === 1 && blocked[i] === 0) {
      v2[i] = 0;
      firstMin[i] = 0;
      pushBucket(0, i);
    }
  }

  if (minD > 0) {
    for (let d = 0; d <= maxRimEvent2; d++) {
      if (rimHit1Buckets[d].length > 0 || rimHit2Buckets[d].length > 0) {
        if (d < minD) minD = d;
        break;
      }
    }
  }

  for (let d = minD; d <= maxD && d < MAX_DIAL_DIST - 1; d++) {
    if (d <= maxRimEvent2) {
      const h1 = rimHit1Buckets[d];
      for (let i = 0; i < h1.length; i++) applyHit(h1[i], d);
      const h2 = rimHit2Buckets[d];
      for (let i = 0; i < h2.length; i++) applyHit(h2[i], d);
    }

    let u = bHead[d];
    while (u !== -1) {
      const nextU = bNext[u];
      const base = u * 6;
      const cnt = neighborCount[u];
      for (let k = 0; k < cnt; k++) {
        applyHit(neighbors[base + k], d);
      }
      u = nextU;
    }
  }

  return { v2, firstMin, support };
}

export function countOpenNeighbors(topo: BoardTopology, blocked: Uint8Array, cell: number): number {
  const base = cell * 6;
  const cnt = topo.neighborCount[cell];
  let open = 0;
  for (let k = 0; k < cnt; k++) {
    if (blocked[topo.neighbors[base + k]] === 0) open++;
  }
  return open;
}

export function computeComponentSize(
  topo: BoardTopology,
  blocked: Uint8Array,
  start: number,
  ws: FieldWorkspace,
  cap = 120,
): number {
  const stamp = ++ws.visitStamp;
  const visited = ws.visited;
  const queue = ws.queue;
  const { neighbors, neighborCount } = topo;

  visited[start] = stamp;
  let head = 0;
  let tail = 0;
  queue[tail++] = start;

  while (head < tail && tail < cap) {
    const u = queue[head++];
    const base = u * 6;
    const cnt = neighborCount[u];
    for (let k = 0; k < cnt; k++) {
      const nb = neighbors[base + k];
      if (blocked[nb] === 0 && visited[nb] !== stamp) {
        visited[nb] = stamp;
        queue[tail++] = nb;
        if (tail >= cap) break;
      }
    }
  }
  return tail;
}

export function computeLocal2CutPotential(
  topo: BoardTopology,
  blocked: Uint8Array,
  cat: number,
  f2: EscapeField2Cut,
): number {
  let pot = 0;
  const base = cat * 6;
  const cnt = topo.neighborCount[cat];
  for (let k = 0; k < cnt; k++) {
    const nb = topo.neighbors[base + k];
    if (blocked[nb] !== 0) continue;
    const v = f2.v2[nb];
    if (v < INF) {
      pot += Math.pow(0.52, v) * (1 + Math.min(f2.support[nb], 4) * 0.12);
    } else if (f2.firstMin[nb] < INF) {
      pot += Math.pow(0.52, f2.firstMin[nb] + 2) * 0.25;
    }
  }
  return pot;
}

/**
 * Global open-wedge reachability score (works on both full boards and R=8 ROI windows).
 * Walks strictly decreasing 2-Cut DAG paths up to `maxDepth` layers and scores reachable
 * real border or Rim exits by attenuated distance.
 */
export function computeWedgeReachability(
  topo: BoardTopology,
  blocked: Uint8Array,
  cat: number,
  f2: EscapeField2Cut,
  ws: FieldWorkspace,
  maxDepth = 8,
): number {
  if (f2.v2[cat] === INF) return 0;

  const { neighbors, neighborCount, isBorder, isRim } = topo;
  const stamp = ++ws.visitStamp;
  const visited = ws.visited;
  const q = ws.queue;

  visited[cat] = stamp;
  let head = 0;
  let tail = 0;
  q[tail++] = cat;

  let depth = 0;
  let levelEnd = 1;
  let exitWeight = 0;
  let exitCount = 0;

  while (head < tail && depth <= maxDepth) {
    const u = q[head++];
    const uV2 = f2.v2[u];

    if (u !== cat && (isBorder[u] === 1 || (isRim !== undefined && isRim[u] === 1))) {
      exitCount++;
      exitWeight += Math.pow(0.62, depth + uV2);
    } else if (depth < maxDepth) {
      const base = u * 6;
      const cnt = neighborCount[u];
      for (let k = 0; k < cnt; k++) {
        const nb = neighbors[base + k];
        if (blocked[nb] !== 0 || visited[nb] === stamp) continue;
        if (f2.v2[nb] < uV2) {
          visited[nb] = stamp;
          q[tail++] = nb;
        }
      }
    }

    if (head === levelEnd) {
      depth++;
      levelEnd = tail;
    }
  }

  return exitWeight * 10 + Math.min(exitCount, 18) * 0.45;
}

/**
 * Zero-allocation, depth-unbounded 1-Cut shortest-path choke scanner.
 * - Any distance layer with `layerCount[d] === 1` is a 100% mandatory choke (immune to routes cap).
 * - When `totalRoutes < 1000`, also captures strong chokes covering >= 75% of shortest paths.
 */
export function findShortestPathChokes(
  topo: BoardTopology,
  blocked: Uint8Array,
  start: number,
  f1: EscapeField1Cut,
  ws: FieldWorkspace,
  maxChokes = 4,
): number[] {
  const startDist = f1.dist[start];
  const totalRoutes = f1.routes[start];
  if (startDist === INF || startDist <= 1 || totalRoutes === 0) return [];

  const { neighbors, neighborCount } = topo;
  const stamp = ++ws.visitStamp;
  const visited = ws.visited;
  const q = ws.queue;
  const fromStart = ws.fromStart;
  const layerCount = ws.layerCount;
  const layerNode = ws.layerNode;

  const maxLayer = Math.min(startDist, MAX_DIAL_DIST - 1);
  for (let d = 0; d <= maxLayer; d++) {
    layerCount[d] = 0;
    layerNode[d] = -1;
  }

  visited[start] = stamp;
  fromStart[start] = 1;
  let head = 0;
  let tail = 0;
  q[tail++] = start;

  const heavyCandidates: number[] = [];

  while (head < tail) {
    const u = q[head++];
    const du = f1.dist[u];
    const fu = fromStart[u];

    if (u !== start && du < MAX_DIAL_DIST) {
      layerCount[du]++;
      layerNode[du] = u;
      if (totalRoutes < 1000 && fu * f1.routes[u] * 4 >= totalRoutes * 3) {
        heavyCandidates.push(u);
      }
    }

    if (du <= 0) continue;
    const base = u * 6;
    const cnt = neighborCount[u];
    for (let k = 0; k < cnt; k++) {
      const nb = neighbors[base + k];
      if (blocked[nb] !== 0 || f1.dist[nb] !== du - 1) continue;
      if (visited[nb] !== stamp) {
        visited[nb] = stamp;
        fromStart[nb] = fu;
        q[tail++] = nb;
      } else {
        const sum = fromStart[nb] + fu;
        fromStart[nb] = sum > 1000 ? 1000 : sum;
      }
    }
  }

  const chokes: number[] = [];
  const added = new Set<number>();

  for (let d = maxLayer - 1; d >= 0 && chokes.length < maxChokes; d--) {
    if (layerCount[d] === 1) {
      const u = layerNode[d];
      if (u >= 0 && u !== start && !added.has(u)) {
        added.add(u);
        chokes.push(u);
      }
    }
  }

  for (let i = 0; i < heavyCandidates.length && chokes.length < maxChokes; i++) {
    const u = heavyCandidates[i];
    if (!added.has(u)) {
      added.add(u);
      chokes.push(u);
    }
  }

  return chokes;
}

/**
 * Collects candidate blocking cells (automatically injects depth-unbounded 1-Cut chokes).
 */
export function collectThreatCells(
  topo: BoardTopology,
  blocked: Uint8Array,
  cat: number,
  f1: EscapeField1Cut,
  f2: EscapeField2Cut,
  ws: FieldWorkspace,
  maxDepth: number,
  maxCandidates: number,
  extraCutCells?: readonly number[],
): number[] {
  const { neighbors, neighborCount, isBorder } = topo;

  let borderNeighborCount = 0;
  let singleBorderNeighbor = -1;
  const catBase = cat * 6;
  const catCnt = neighborCount[cat];
  for (let k = 0; k < catCnt; k++) {
    const nb = neighbors[catBase + k];
    if (blocked[nb] === 0 && isBorder[nb] === 1) {
      borderNeighborCount++;
      singleBorderNeighbor = nb;
    }
  }
  if (borderNeighborCount === 1) {
    return [singleBorderNeighbor];
  }

  const chokeCells = findShortestPathChokes(topo, blocked, cat, f1, ws, 4);

  const stamp = ++ws.visitStamp;
  const visited = ws.visited;
  visited[cat] = stamp;

  const scoredCells: number[] = [];
  const scoredVals: number[] = [];

  const pushCandidate = (cell: number, bonus: number) => {
    if (cell === cat || blocked[cell] !== 0 || visited[cell] === stamp) return;
    if (topo.isRim !== undefined && topo.isRim[cell] === 1) return;

    visited[cell] = stamp;
    const v = f2.v2[cell];
    const d = f1.dist[cell];
    const score =
      bonus +
      (v < INF ? (30 - Math.min(v, 30)) * 40 + f2.support[cell] * 12 : 0) +
      (d < INF ? (25 - Math.min(d, 25)) * 18 + Math.min(f1.routes[cell], 40) * 2 : 0);
    scoredCells.push(cell);
    scoredVals.push(score);
  };

  if (extraCutCells) {
    for (let i = 0; i < extraCutCells.length; i++) {
      pushCandidate(extraCutCells[i], 1300);
    }
  }

  for (let i = 0; i < chokeCells.length; i++) {
    pushCandidate(chokeCells[i], 1150 - i * 40);
  }

  for (let k = 0; k < catCnt; k++) {
    const nb = neighbors[catBase + k];
    if (blocked[nb] === 0 && (f2.v2[nb] < INF || f1.dist[nb] < INF)) {
      pushCandidate(nb, 500);
    }
  }

  const bfsCell: number[] = [cat];
  const bfsDepth: number[] = [0];
  const expanded = new Set<number>([cat]);

  for (let head = 0; head < bfsCell.length; head++) {
    const u = bfsCell[head];
    const depth = bfsDepth[head];
    if (depth >= maxDepth) continue;

    const uV2 = f2.v2[u];
    const uD1 = f1.dist[u];
    const base = u * 6;
    const cnt = neighborCount[u];

    for (let k = 0; k < cnt; k++) {
      const nb = neighbors[base + k];
      if (blocked[nb] !== 0 || nb === cat) continue;

      const on2CutDag = f2.v2[nb] < uV2;
      const on1CutDag = uD1 < INF && f1.dist[nb] < uD1;
      if (!on2CutDag && !on1CutDag) continue;

      const depthBonus = (maxDepth - depth) * 90 + (on2CutDag ? 180 : 0) + (on1CutDag ? 80 : 0);
      pushCandidate(nb, depthBonus);

      if (!expanded.has(nb) && isBorder[nb] === 0) {
        expanded.add(nb);
        bfsCell.push(nb);
        bfsDepth.push(depth + 1);
      }
    }
  }

  const outLen = Math.min(maxCandidates, scoredCells.length);
  const result: number[] = Array.from({ length: outLen }, () => 0);
  for (let i = 0; i < outLen; i++) {
    let bestIdx = i;
    let bestVal = scoredVals[i];
    for (let j = i + 1; j < scoredCells.length; j++) {
      if (scoredVals[j] > bestVal) {
        bestVal = scoredVals[j];
        bestIdx = j;
      }
    }
    if (bestIdx !== i) {
      const tc = scoredCells[i];
      scoredCells[i] = scoredCells[bestIdx];
      scoredCells[bestIdx] = tc;
      const tv = scoredVals[i];
      scoredVals[i] = scoredVals[bestIdx];
      scoredVals[bestIdx] = tv;
    }
    result[i] = scoredCells[i];
  }

  return result;
}
