const uuid = () => crypto.randomUUID();
export function stamp(row, old) {
  return {
    ...row,
    syncId: old?.syncId || uuid(),
    rev: Math.max(Date.now(), (parseInt(old?.rev) || 0) + 1) + "-" + uuid(),
  };
}
