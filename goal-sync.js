// Manual transfer of targets only. No reading events, searches, notes or counters.
function goals(row, id) {
  if (
    row?.library !== id ||
    row.version !== 1 ||
    ![row.daily, row.annual].every(Number.isSafeInteger) ||
    row.daily < 0 ||
    row.daily > 9999 ||
    row.annual < 0 ||
    row.annual > 9999999
  )
    throw Error("Invalid goals");
  return { daily: row.daily, annual: row.annual };
}
export async function transfer(client, id, value, check, approve) {
  const name = "riwaq-goals-v1-" + id;
  check();
  const old = await client.asset(name);
  check();
  if (old && (!Number.isSafeInteger(old.size) || old.size > 2048))
    throw Error("Invalid goals size");
  const remote = old
    ? goals(JSON.parse(await (await old.read()).text()), id)
    : null;
  check();
  if (!value) return remote;
  const payload = {
    version: 1,
    library: id,
    daily: value.daily,
    annual: value.annual,
  };
  const next = goals(payload, id);
  if (!approve(remote, next)) return;
  check();
  await client.putAsset(
    new File([JSON.stringify(payload)], name, {
      type: "application/octet-stream",
    }),
    old,
  );
  check();
  return next;
}
export function goalButtons(host, id, t, current, get, apply) {
  const box = document.createElement("div");
  box.className = "goalTransfer";
  const message = document.createElement("span");
  message.setAttribute("role", "status");
  const display = (g) => (g ? g.daily + " / " + g.annual : "—");
  for (const upload of [true, false]) {
    const btn = document.createElement("button");
    btn.type = "button";
    btn.id = upload ? "sendGoals" : "getGoals";
    btn.textContent = t(
      upload ? "رفع الهدفين|Upload goals" : "استعادة الهدفين|Restore goals",
    );
    btn.onclick = async () => {
      const client = current();
      if (!client) {
        message.textContent =
          t("ملفات القراءة|Reading files") + " · " + t("غير متاح|Unavailable");
        return;
      }
      const check = () => {
        if (!host.isConnected || client !== current())
          throw Error("disconnected");
      };
      const local = get();
      if (!local) {
        message.textContent = t("حفظ|Save");
        return;
      }
      const approve = (from, to) =>
        confirm(
          [
            btn.textContent,
            client.user,
            t("هدف اليوم بالصفحات|Daily page goal") +
              " / " +
              t("هدف السنة بالصفحات|Annual page goal"),
            display(from) + " → " + display(to),
          ].join("\n"),
        );
      for (const b of box.querySelectorAll("button")) b.disabled = true;
      message.textContent = "…";
      try {
        const result = await transfer(
          client,
          id,
          upload ? local : null,
          check,
          approve,
        );
        check();
        if (!result) {
          message.textContent = upload ? "" : t("لا نتائج|No results");
          return;
        }
        if (!upload) {
          if (!approve(local, result)) {
            message.textContent = "";
            return;
          }
          check();
          apply(result);
        }
        message.textContent = "✓ " + display(result);
      } catch {
        message.textContent = t("تعذّر الحفظ|Save failed");
      } finally {
        for (const b of box.querySelectorAll("button")) b.disabled = false;
      }
    };
    box.append(btn);
  }
  box.append(message);
  host.append(box);
}
