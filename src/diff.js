// 元の原稿と整形後のテキストの差分。Myers の O(ND) アルゴリズム。

export function diffSeq(a, b, maxD = 4000) {
  const n = a.length;
  const m = b.length;
  const max = Math.min(n + m, maxD);
  const off = max + 1;
  const v = new Int32Array(2 * max + 3);
  const trace = [];
  let found = false;
  for (let d = 0; d <= max; d++) {
    trace.push(v.slice());
    for (let k = -d; k <= d; k += 2) {
      let x = k === -d || (k !== d && v[off + k - 1] < v[off + k + 1]) ? v[off + k + 1] : v[off + k - 1] + 1;
      let y = x - k;
      while (x < n && y < m && a[x] === b[y]) { x++; y++; }
      v[off + k] = x;
      if (x >= n && y >= m) { found = true; break; }
    }
    if (found) break;
  }
  if (!found) return null;
  // 経路を逆にたどる
  const ops = [];
  let x = n;
  let y = m;
  for (let d = trace.length - 1; d >= 0 && (x > 0 || y > 0); d--) {
    const vv = trace[d];
    const k = x - y;
    let prevK;
    if (d === 0) prevK = k;
    else prevK = k === -d || (k !== d && vv[off + k - 1] < vv[off + k + 1]) ? k + 1 : k - 1;
    const prevX = d === 0 ? 0 : vv[off + prevK];
    const prevY = prevX - prevK;
    while (x > prevX && y > prevY) { ops.push(['=', a[x - 1]]); x--; y--; }
    if (d > 0) {
      if (x === prevX) { ops.push(['+', b[y - 1]]); y--; }
      else { ops.push(['-', a[x - 1]]); x--; }
    }
  }
  return ops.reverse();
}

// 整形後の各行を「同じ部分」「変わった部分（元の文字つき）」「消えた部分」に分ける
// 戻り値: 行ごとの配列 [{ t: 'eq'|'chg'|'del', s, from }]
// 整形ルールは文字のある行を分けたり結合したりしないので、行の対応は「空行か否か」の並びだけで取る。
// こうすると全行が書き換わる原稿でも、行の差分は消えた空行の数だけで済む。
export function diffLines(before, after) {
  const A = before.replace(/\r\n?/g, '\n').split('\n');
  const B = after.split('\n');
  const key = (s) => (s.trim() ? 'T' : 'B');
  const ops = diffSeq(A.map(key), B.map(key));
  const rows = [];
  if (!ops) {
    B.forEach((s, j) => rows.push(A[j] === s ? [{ t: 'eq', s }] : charRow(A[j] ?? '', s)));
    return rows;
  }
  let i = 0;
  let j = 0;
  for (const [op] of ops) {
    if (op === '-') { i++; continue; }
    if (op === '+') { rows.push([{ t: 'chg', s: B[j], from: '' }]); j++; continue; }
    const a = A[i++];
    const b = B[j++];
    rows.push(a === b ? [{ t: 'eq', s: b }] : charRow(a, b));
  }
  return rows;
}

function charRow(a, b) {
  if (a.length * b.length > 4e6) return [{ t: 'chg', s: b, from: a }];
  const A = [...a];
  const B = [...b];
  const ops = diffSeq(A, B, 2000);
  if (!ops) return [{ t: 'chg', s: b, from: a }];
  const segs = [];
  let from = '';
  let to = '';
  const push = (t, s, fr) => {
    const last = segs[segs.length - 1];
    if (t === 'eq' && last && last.t === 'eq') last.s += s;
    else segs.push(fr === undefined ? { t, s } : { t, s, from: fr });
  };
  const flush = () => {
    if (to) push('chg', to, from);
    else if (from) push('del', '', from);
    from = '';
    to = '';
  };
  for (const [op, ch] of ops) {
    if (op === '=') { flush(); push('eq', ch); }
    else if (op === '-') from += ch;
    else to += ch;
  }
  flush();
  return segs;
}
