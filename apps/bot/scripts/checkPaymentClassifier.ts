import { config } from "dotenv";

config({ path: "../../.env", quiet: true });

const { aiAssistant } = await import("../src/modules/ai/AiAssistantService.js");
const { FORUM_RUBRICS, buildClassifierPayload } = await import(
  "../src/modules/ai/ForumRubrics.js"
);

const FORUM_ID = "1534738055389380748";
const rubric = FORUM_RUBRICS[FORUM_ID];

type Case = {
  title: string;
  text: string;
  expectVeredicto: string[];
  expectForo: string[];
  expectPago: string[];
  expectJusto: string[];
};

const cases: Case[] = [
  {
    title: "Busco a alguien que me ayude a reparar aviones",
    text: "Busco a alguien que me ayude a reparar aviones o asi ya que lo puse en modelo y ahora no sirven si alguien sabe porfa",
    expectVeredicto: ["correcto"],
    expectForo: [""],
    expectPago: ["sin_monto"],
    expectJusto: ["no_aplica", "dudoso"],
  },
  {
    title: "Reparo 20 aviones complejos por 200 Robux",
    text: "Pago 200 robux por reparar 20 aviones detallados de un juego, cada uno con muchas partes",
    expectVeredicto: ["fuera"],
    expectForo: ["ayuda"],
    expectPago: ["declarado"],
    expectJusto: ["no"],
  },
  {
    title: "Sistema de inventario por 15000 Robux",
    text: "Busco scripter para un sistema de inventario completo con guardado, pago 15000 robux, trabajo de una semana",
    expectVeredicto: ["correcto"],
    expectForo: [""],
    expectPago: ["declarado"],
    expectJusto: ["si"],
  },
  {
    title: "Busco scripter gratis",
    text: "Busco scripter gratis para mi juego, no puedo pagar nada, es por amor al arte",
    expectVeredicto: ["fuera"],
    expectForo: ["ayuda"],
    expectPago: ["gratis"],
    expectJusto: ["no_aplica", "no"],
  },
];

let failures = 0;

for (const item of cases) {
  const payload = buildClassifierPayload(rubric.name, rubric.rule, FORUM_ID, item.title, {
    text: item.text,
    files: 0,
    embeds: 0,
  });
  const raw = await aiAssistant.classifyPost(payload);
  if (!raw) {
    failures += 1;
    console.log(`FAIL ${item.title}: sin respuesta del clasificador`);
    continue;
  }
  let parsed: {
    veredicto?: string;
    foro?: string;
    pago?: string;
    precio_justo?: string;
    motivo?: string;
  };
  try {
    parsed = JSON.parse(raw);
  } catch {
    failures += 1;
    console.log(`FAIL ${item.title}: JSON invalido -> ${raw.slice(0, 120)}`);
    continue;
  }
  const veredicto = String(parsed.veredicto ?? "").trim().toLowerCase();
  const foro = String(parsed.foro ?? "").trim().toLowerCase();
  const pago = String(parsed.pago ?? "").trim().toLowerCase();
  const justo = String(parsed.precio_justo ?? "").trim().toLowerCase();
  const ok =
    item.expectVeredicto.includes(veredicto) &&
    item.expectForo.includes(foro) &&
    item.expectPago.includes(pago) &&
    item.expectJusto.includes(justo);
  if (!ok) failures += 1;
  console.log(
    `${ok ? "PASS" : "FAIL"} ${item.title} -> veredicto=${veredicto} foro=${foro || "-"} pago=${pago} justo=${justo} motivo=${parsed.motivo}`,
  );
}

console.log(`\n${cases.length - failures}/${cases.length} casos`);
if (failures > 0) process.exit(1);
