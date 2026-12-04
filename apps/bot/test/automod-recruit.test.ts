import assert from "node:assert/strict";
import test from "node:test";
import { matchesRecruitPhrase, normalizeAutomodContent } from "../src/modules/automod/AutomodService";

const serverMessages: Array<[string, boolean]> = [
  ["busco algun scripter para colaborar", true],
  ["Busco scripters para mi fnaf td y %", true],
  ["Busco scripters", true],
  ["busco un equipo para hacer un juego", true],
  ["Buenos dias, busco guionista pago en robux", true],
  [
    "Hola amigos busco un equipo que me ayude a terminar mi trabajo , tengo un juego el cual será estilo tower defense",
    true
  ],
  ["busco 2 scripters para mi juego", true],
  ["BUSCO ALGUN PROGRAMADOR", true],
  ["busco un diseñador para mi juego", true],
  ["se busca un desarrollador", true],
  ["necesito saber si hay alguien para un proyecto", true],
  ["chicos aquí puedo decir que busco devs", true]
];

const innocentMessages: Array<[string, boolean]> = [
  ["hola", false],
  ["suena aburrido, sin dopamina", false],
  ["Que hacen gente", false],
  ["vendo cuenta de roblox", false],
  ["busco ayuda con un bug", false],
  ["Busco", false],
  ["alguien sabe como se hace un skill de vfx", false],
  ["mi equipo de trabajo ya esta completo", false]
];

for (const [content, expected] of serverMessages) {
  test(`detecta: ${content}`, () => {
    assert.equal(matchesRecruitPhrase(content, null), expected);
  });
}

for (const [content, expected] of innocentMessages) {
  test(`no detecta: ${content}`, () => {
    assert.equal(matchesRecruitPhrase(content, null), expected);
  });
}

test("usa el pattern del dashboard cuando existe", () => {
  assert.equal(matchesRecruitPhrase("necesito un artista ya", "necesito artista"), true);
  assert.equal(matchesRecruitPhrase("busco devs", "necesito artista"), false);
});

test("normaliza acentos, mayusculas y signos", () => {
  assert.equal(normalizeAutomodContent("  ¡Busco   EQUIPO, ya!  "), "busco equipo ya");
  assert.equal(matchesRecruitPhrase("¡BUSCO EQUIPO!", null), true);
});
