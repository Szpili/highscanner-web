import { premiumMode } from "../../../premium/config";
const root = "https://api.highscanner.pl/api/premium/orders";
const reply = (status: number, data: unknown = {}) =>
  Response.json(data, {
    status,
    headers: { "Cache-Control": "private, no-store" },
  });
function pick(obj: Record<string, unknown>, keys: string) {
  return Object.fromEntries(keys.split(" ").map((k) => [k, obj[k]]));
}
async function orders(req: Request) {
  if (premiumMode() !== "live") return reply(404);
  const create = req.method === "POST";
  const token = req.headers
    .get("Authorization")
    ?.match(/^Bearer ([A-Za-z0-9._~-]{1,256})$/)?.[1];
  if (!create && (!token || /^\.+$/.test(token))) return reply(400);
  let body;
  if (create) {
    if (!req.headers.get("content-type")?.startsWith("application/json"))
      return reply(415);
    const x = await req.json().catch(() => null);
    if (
      !x ||
      typeof x.strain !== "string" ||
      !x.strain.trim() ||
      typeof x.city !== "string" ||
      !x.city.trim() ||
      !Number.isInteger(x.grams) ||
      x.grams < 1 ||
      x.grams > 100 ||
      typeof x.reserve !== "boolean" ||
      x.has_prescription !== true ||
      x.consent !== true ||
      (x.recording_consent != null &&
        typeof x.recording_consent !== "boolean") ||
      (x.max_price != null &&
        !(typeof x.max_price === "number" && x.max_price > 0)) ||
      (x.contact != null && typeof x.contact !== "string") ||
      (x.reserve &&
        (typeof x.reserve_name !== "string" ||
          !/^([\p{L} -]){1,30}$/u.test(x.reserve_name) ||
          !/\p{L}/u.test(x.reserve_name)))
    )
      return reply(400);
    body = JSON.stringify(
      pick(
        x,
        "strain city grams max_price reserve contact has_prescription consent recording_consent" +
          (x.reserve ? " reserve_name" : ""),
      ),
    );
  }
  try {
    const res = await fetch(create ? root : root + "/" + token, {
      method: req.method,
      body,
      headers: { "Content-Type": "application/json" },
      signal: AbortSignal.timeout(8000),
      redirect: "error",
      cache: "no-store",
    });
    if (!res.ok)
      return reply(
        [400, 404, 409, 422, 429].includes(res.status) ? res.status : 502,
      );
    const o = await res.json();
    if (req.method === "DELETE") return reply(200, pick(o, "status"));
    if (
      !["nowe", "oplacone", "zakonczone", "anulowane"].includes(o.status) ||
      o.price_pln == null ||
      !Number.isFinite(Number(o.price_pln))
    )
      return reply(502);
    if (create)
      return o.token && o.pay_code
        ? reply(200, pick(o, "token status pay_code price_pln"))
        : reply(502);
    return reply(200, {
      ...pick(
        o,
        "status strain city grams reserve pay_code price_pln created_at next_call_from max_calls",
      ),
      calling: o.calling ? pick(o.calling, "pharmacy address since") : null,
      calls: o.calls.map((c: Record<string, unknown>) =>
        pick(
          c,
          "pharmacy address product phone called_at answered available price_per_g price_note expiry reserved reserved_until rx_data_required needs_human",
        ),
      ),
    });
  } catch {
    return reply(502);
  }
}
export { orders as GET, orders as POST, orders as DELETE };
