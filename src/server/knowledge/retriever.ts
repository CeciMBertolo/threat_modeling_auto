import corpus from "../../knowledge/curated/corpus.json";
import { db } from "../repositories/sqlite";
import { hash } from "../domain/rules";
import type { Knowledge } from "../../shared/schemas";
export const corpusVersion = hash(corpus);
let indexing: Promise<void> | undefined;
export async function indexCorpus() {
  return (indexing ??= (async () => {
    const c = await db();
    const statements: { sql: string; args: string[] }[] = [
      { sql: "DELETE FROM knowledge", args: [] },
      { sql: "DELETE FROM knowledge_fts", args: [] },
    ];
    for (const item of corpus) {
      if (hash(item.text) !== item.hash || !item.url.startsWith("https://"))
        throw new Error("Invalid knowledge provenance.");
      statements.push({
        sql: "INSERT INTO knowledge VALUES (?,?)",
        args: [item.id, JSON.stringify(item)],
      });
      statements.push({
        sql: "INSERT INTO knowledge_fts(id,content) VALUES (?,?)",
        args: [
          item.id,
          `${item.title} ${item.keywords.join(" ")} ${item.text}`,
        ],
      });
    }
    await c.batch(statements, "write");
  })());
}
const stop = new Set(
  "the and with from that this para como del las los una uno con que por sistema system application arquitectura architecture".split(
    " ",
  ),
);
export async function retrieve(query: string): Promise<Knowledge[]> {
  await indexCorpus();
  const terms = [
    ...new Set(query.toLowerCase().match(/[\p{L}\p{N}_]{3,}/gu) || []),
  ]
    .filter((t) => !stop.has(t))
    .slice(0, 48);
  if (!terms.length) return [];
  const c = await db();
  const rows = await c.execute({
    sql: "SELECT k.payload FROM knowledge_fts JOIN knowledge k ON k.id=knowledge_fts.id WHERE knowledge_fts MATCH ? ORDER BY bm25(knowledge_fts),k.id LIMIT 3",
    args: [terms.map((t) => `"${t}"`).join(" OR ")],
  });
  let budget = 3000;
  return rows.rows
    .map((r) => JSON.parse(String(r.payload)) as Knowledge)
    .filter((item) => {
      budget -= item.text.length;
      return budget >= 0;
    });
}
