const PREFIX = "est_";

export function get(key) {
  try {
    const raw = localStorage.getItem(PREFIX + key);
    return raw ? JSON.parse(raw) : null;
  } catch {
    return null;
  }
}

export function set(key, value) {
  try {
    localStorage.setItem(PREFIX + key, JSON.stringify(value));
  } catch {}
}

export function getBest(testKey) {
  return get("best_" + testKey);
}

export function setBest(testKey, value, lowerIsBetter = false) {
  const current = getBest(testKey);
  if (current === null) {
    set("best_" + testKey, value);
    return true;
  }
  const better = lowerIsBetter ? value < current : value > current;
  if (better) {
    set("best_" + testKey, value);
    return true;
  }
  return false;
}

export function pushHistory(testKey, record) {
  const key = "hist_" + testKey;
  const arr = get(key) || [];
  arr.push({ t: Date.now(), v: record });
  if (arr.length > 20) arr.shift();
  set(key, arr);
}
