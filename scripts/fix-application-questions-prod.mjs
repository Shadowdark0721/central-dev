import { readFileSync } from "node:fs";
import { resolve } from "node:path";

const envPath = resolve("C:/Central Dev/.env");
const envText = readFileSync(envPath, "utf8");
const tokenLine = envText
  .split("\n")
  .find((line) => line.startsWith("SUPABASE_ACCESS_TOKEN="));
const token = tokenLine?.slice("SUPABASE_ACCESS_TOKEN=".length).trim();
if (!token) {
  console.error("NO_TOKEN");
  process.exit(1);
}

const GUILD_ID = "1485419548571336737";

const questions = [
  { label: "01 - Nombre / Alias", placeholder: "Tu nombre o alias", required: true, maxLength: 100 },
  { label: "01 - Usuario de Discord", placeholder: "Tu usuario de Discord", required: true, maxLength: 100 },
  { label: "01 - ID de Discord", placeholder: "Tu ID de Discord", required: true, maxLength: 30 },
  { label: "01 - Edad", placeholder: "Tu edad", required: true, maxLength: 10 },
  { label: "01 - Pais / Zona horaria", placeholder: "Pais y zona horaria", required: true, maxLength: 120 },
  { label: "01 - Tiempo en Central Dev", placeholder: "Cuanto tiempo llevas formando parte de Central Dev", required: true, maxLength: 200 },
  { label: "02 - Por que quieres ser Staff de Soporte?", placeholder: "Por que quieres formar parte del Staff de Soporte de Central Dev?", required: true, maxLength: 1024 },
  { label: "02 - Que puedes aportar al equipo?", placeholder: "Que consideras que puedes aportar al equipo de soporte?", required: true, maxLength: 1024 },
  { label: "02 - Que significa ser Staff?", placeholder: "Que significa para ti ser Staff dentro de una comunidad?", required: true, maxLength: 1024 },
  { label: "03 - Miembro insultando", placeholder: "Un miembro llega molesto y comienza a insultar. Como actuarias?", required: true, maxLength: 1024 },
  { label: "03 - Pregunta que no sabes", placeholder: "Un usuario realiza una pregunta que no sabes responder. Que harias?", required: true, maxLength: 1024 },
  { label: "03 - Dos miembros a la vez", placeholder: "Dos miembros solicitan ayuda al mismo tiempo. Como organizarias la situacion?", required: true, maxLength: 1024 },
  { label: "03 - Beneficio que no corresponde", placeholder: "Un usuario insiste en recibir un beneficio que no le corresponde. Como responderias?", required: true, maxLength: 1024 },
  { label: "03 - Error propio", placeholder: "Si cometes un error al atender a un usuario, como procederias?", required: true, maxLength: 1024 },
  { label: "04 - Tiempo diario", placeholder: "Cuanto tiempo puedes dedicar a Central Dev diariamente?", required: true, maxLength: 200 },
  { label: "04 - Horarios disponibles", placeholder: "En que horarios sueles estar disponible?", required: true, maxLength: 200 },
  { label: "04 - Seguir normas internas", placeholder: "Estas dispuesto a seguir las normas y procedimientos internos del Staff?", required: true, maxLength: 200 },
  { label: "04 - Recibir correcciones", placeholder: "Estas dispuesto a recibir correcciones por parte de la administracion?", required: true, maxLength: 200 },
  { label: "05 - Amigo incumpliendo norma", placeholder: "Que harias si un amigo tuyo solicita ayuda y sabes que esta incumpliendo una norma?", required: true, maxLength: 1024 },
  { label: "05 - Otro Staff actuando mal", placeholder: "Que harias si consideras que otro Staff esta actuando incorrectamente?", required: true, maxLength: 1024 },
  { label: "05 - Manejo de info interna", placeholder: "Como manejarias informacion interna del equipo de Staff?", required: true, maxLength: 1024 },
  { label: "06 - Por que seleccionarte", placeholder: "Por que deberiamos seleccionarte para el equipo de Soporte?", required: true, maxLength: 1024 },
  { label: "06 - Algo mas que anadir", placeholder: "Hay algo mas que quieras anadir a tu postulacion?", required: false, maxLength: 1024 },
  { label: "Declaracion: Confirmo mi postulacion", placeholder: "Confirmo que la informacion es verdadera y acepto las normas", required: true, maxLength: 200 },
];

const jsonArray = JSON.stringify(questions);
const escaped = jsonArray.replace(/'/g, "''");

const query = `UPDATE "Guild" SET "applicationQuestions" = '${escaped}'::jsonb WHERE "id" = '${GUILD_ID}';`;

console.log("QUERY length:", query.length);

const response = await fetch(
  "https://api.supabase.com/v1/projects/lljiyafofhjqlwkssbdt/database/query",
  {
    method: "POST",
    headers: {
      Authorization: `Bearer ${token}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({ query }),
  },
);

const body = await response.text();
console.log("STATUS:", response.status);
console.log("BODY:", body.slice(0, 500));

if (response.ok) {
  console.log("OK_FORM_FIXED", { guildId: GUILD_ID, questions: questions.length });
} else {
  console.error("FAIL");
  process.exit(1);
}
