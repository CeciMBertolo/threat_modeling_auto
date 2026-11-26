import test from "node:test";
import assert from "node:assert/strict";
import type { Analysis } from "../src/shared/schemas";
import { serializeCsv, strideCsvTable } from "../src/shared/stride-csv";

function fixture(): Analysis {
  return {
    id: "fixture",
    title: "Portal",
    status: "completed",
    phase: "analyze",
    createdAt: "2026-11-26T12:00:00Z",
    updatedAt: "2026-11-26T12:00:00Z",
    documentHash: "hash",
    fingerprint: "test",
    config: { strategy: "debate", rounds: 1 },
    chunks: [{ id: "D1", text: "Descripción del sistema", offset: 0 }],
    architecture: null,
    architectureVersion: 1,
    threats: [
      {
        id: "T1",
        title: "Hallazgo original",
        category: "Information Disclosure",
        componentIds: ["C1"],
        evidenceIds: ["D1"],
        sourceIds: [],
        scenario: "Una descripción",
        prerequisites: ["Una cuenta"],
        impact: "Exposición",
        mitigation: "Control original",
        assumptions: [],
        dread: {
          damage: 5,
          reproducibility: 5,
          exploitability: 5,
          affectedUsers: 5,
          discoverability: 5,
        },
      },
    ],
    synthesis: {
      summary: "Resumen",
      decisions: [
        {
          threatId: "T1",
          decision: "reject",
          reasoning: "Sin sustento",
          mitigation: "Control de síntesis",
        },
      ],
    },
    debates: [],
    knowledge: [],
    error: null,
    steps: [],
    reviews: [],
  };
}
test("STRIDE CSV retains rejected findings and applies the latest review without changing original evidence", () => {
  const a = fixture();
  a.reviews = [
    {
      threatId: "T1",
      decision: "confirmed",
      title: "Anterior",
      reason: "Anterior",
      createdAt: a.createdAt,
    },
    {
      threatId: "T1",
      decision: "rejected",
      classification: "false_positive",
      title: "Revisado",
      category: "Spoofing",
      mitigation: "Control revisado",
      reason: "Contradice D1",
      evaluationMethod: "codex_development",
      createdAt: a.createdAt,
    },
  ];
  const t = strideCsvTable(a);
  const row = Object.fromEntries(t.columns.map((c, i) => [c, t.rows[0][i]]));
  assert.equal(t.rows.length, 1);
  assert.equal(row.STRIDE, "Spoofing");
  assert.equal(row.Hallazgo, "Revisado");
  assert.equal(row.Mitigación, "Control revisado");
  assert.equal(row.Síntesis, "Descartar");
  assert.equal(row.Clasificación, "FP");
  assert.equal(row["Método de revisión"], "Codex (desarrollo)");
  assert.equal(row.Evidencia, "D1 · Descripción del sistema");
  assert.equal(a.threats[0].title, "Hallazgo original");
});
test("CSV encodes UTF-8 BOM, quoted commas, doubled quotes, multiline text and CRLF records", () => {
  assert.equal(
    serializeCsv({
      columns: ["Hallazgo", "Escenario"],
      rows: [["María, Ana", 'Dijo "hola"\ny salió']],
    }),
    '\uFEFF"Hallazgo","Escenario"\r\n"María, Ana","Dijo ""hola""\ny salió"\r\n',
  );
});
test("preview and download neutralize spreadsheet formulas including leading whitespace", () => {
  const a = fixture();
  a.threats[0].title = '  =HYPERLINK("https://invalid.example")';
  a.threats[0].scenario = "\t+SUM(1,1)";
  const table = strideCsvTable(a);
  assert.equal(table.rows[0][2], "'" + a.threats[0].title);
  assert.equal(table.rows[0][4], "'" + a.threats[0].scenario);
  assert.ok(
    serializeCsv(table).includes(
      '"\'  =HYPERLINK(""https://invalid.example"")"',
    ),
  );
  assert.equal(strideCsvTable(fixture()).rows[0][14], "Sin revisión");
});
test("an empty report exports headers without inventing findings", () => {
  const a = fixture();
  a.threats = [];
  const table = strideCsvTable(a);
  assert.equal(table.rows.length, 0);
  assert.equal(serializeCsv(table).split("\r\n").length, 2);
});
