import type { Order, Stop } from "./route-view";
import { fee } from "./config";
export const scenes = [
  "Start",
  "Formularz",
  "Płatność",
  "Trasa",
  "Po godzinach",
  "Bez rozmów",
  "Odłożone",
  "Bez terminu",
  "Brak leku",
  "Nie odebrano",
  "Bez ceny",
  "Dane recepty",
  "Odłożone, recepta",
  "Do sprawdzenia",
  "Nie ustalono",
  "Długa nazwa",
  "Anulowane",
  "404",
  "502",
  "429",
  "Błędny link",
];
function stop(n: number): Stop {
  return {
    pharmacy: "Apteka przykładowa " + n,
    address: "ul. Przykładowa " + n,
    called_at: "2026-12-28T10:" + (10 + n * 3) + ":00Z",
    answered: 1,
    available: 0,
    reserved: 0,
  };
}
export function sample(s: string): Order {
  const calls: Stop[] = [
    stop(1),
    { ...stop(2), answered: 0, available: null, reserved: null },
    { ...stop(3), available: 1, price_per_g: 34.5 },
  ];
  const o: Order = {
    status: "zakonczone",
    strain: "Odmiana przykładowa",
    city: "Warszawa",
    grams: 10,
    reserve: true,
    pay_code: "HS-DEMO",
    price_pln: fee,
    max_calls: 5,
    calls,
  };
  const hit = {
    ...stop(4),
    available: 1 as const,
    reserved: 1 as const,
    price_per_g: 32,
    expiry: "do końca maja",
    reserved_until: "do jutra do 12",
  };
  switch (s) {
    case "Płatność":
      return { ...o, status: "nowe", calls: [] };
    case "Anulowane":
      return { ...o, status: "anulowane", calls: [] };
    case "Po godzinach":
      return {
        ...o,
        status: "oplacone",
        calls: [],
        next_call_from: "2026-12-29T08:00:00Z",
      };
    case "Bez rozmów":
      return { ...o, status: "oplacone", calls: [] };
    case "Trasa":
    case "Długa nazwa":
      return {
        ...o,
        status: "oplacone",
        calling: {
          pharmacy:
            s === "Trasa"
              ? hit.pharmacy
              : "Apteka przykładowa " + "Nazwa".repeat(18),
          address: hit.address,
          since: "2026-12-28T10:22:00Z",
        },
      };
    case "Brak leku":
      return { ...o, calls: [1, 2, 3, 4, 5].map(stop) };
    case "Nie odebrano":
      return { ...o, calls: [calls[1]] };
    case "Bez ceny":
      return {
        ...o,
        calls: [{ ...calls[2], price_per_g: null, reserved: null }],
      };
    case "Dane recepty":
    case "Do sprawdzenia":
    case "Nie ustalono":
      return {
        ...o,
        calls: [
          {
            ...stop(1),
            available: null,
            reserved: null,
            rx_data_required: s === "Dane recepty",
            needs_human: s === "Do sprawdzenia",
          },
        ],
      };
    case "Odłożone, recepta":
      return { ...o, calls: [{ ...hit, rx_data_required: 1 }] };
    default:
      return {
        ...o,
        calls: [
          ...calls,
          {
            ...hit,
            reserved_until:
              s === "Bez terminu" ? undefined : hit.reserved_until,
          },
        ],
      };
  }
}
