const uuid = () => crypto.randomUUID();
export function stamp(row, old) {
  return {
    ...row,
    ...(old?.rev
      ? { ancestors: [old.rev, ...(old.ancestors || [])].slice(0, 24) }
      : {}),
    syncId: old?.syncId || uuid(),
    rev: Math.max(Date.now(), (parseInt(old?.rev) || 0) + 1) + "-" + uuid(),
  };
}
