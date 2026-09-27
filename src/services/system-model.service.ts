import { SystemInputSchema, type SystemInput } from "@/domain/threat-model/schemas";
export class SystemModelService {
  normalize(input: unknown): SystemInput {
    const parsed = SystemInputSchema.parse(input);
    return { ...parsed, name: parsed.name.replace(/\s+/g, " "), description: parsed.description.replace(/\s+/g, " "), components: parsed.components.replace(/\s+/g, " ") };
  }

  fromRfc(rfc: SystemInput["rfc"]): SystemInput {
    const text = rfc.content;
    const lower = text.toLowerCase();
    const filename = rfc.name.replace(/\.(pdf|md|markdown)$/i, "").replace(/[-_]+/g, " ").trim();
    const surface: SystemInput["surface"] = /\b(llm|ia generativa|inteligencia artificial|modelo de lenguaje|prompt|rag)\b/i.test(text)
      ? "llm"
      : /\b(android|ios|m[oó]vil|mobile)\b/i.test(text)
        ? "mobile"
        : /\b(api|webhook|microservicio|servicio)\b/i.test(text)
          ? "api"
          : /\b(interno|intranet|backoffice)\b/i.test(text)
            ? "internal"
            : "web";
    const dataClassification: SystemInput["dataClassification"] = /\b(restringid[oa]|pci|phi|secreto|credencial)\b/i.test(text)
      ? "restricted"
      : /\b(confidencial|pii|dato personal|pago|contrato)\b/i.test(text)
        ? "confidential"
        : /\b(p[uú]blico|open data)\b/i.test(text)
          ? "public"
          : "internal";
    const authentication = ["OIDC", "OAuth", "JWT", "SAML", "MFA", "Passkey"]
      .filter((term) => lower.includes(term.toLowerCase()))
      .join(", ") || "No especificado en el RFC";
    const technologies = ["Next.js", "React", "Node.js", "Turso", "PostgreSQL", "REST", "GraphQL", "Kafka", "Redis", "AWS", "Azure", "GCP", "Kubernetes", "Docker", "LangChain"]
      .filter((term) => lower.includes(term.toLowerCase()));

    return this.normalize({
      name: (filename || "Sistema descrito por RFC").slice(0, 80),
      description: text.slice(0, 800),
      surface,
      dataClassification,
      internetExposed: /\b(internet|p[uú]blico|extern[oa]|cliente|customer|partner|tercero)\b/i.test(text),
      authentication,
      components: technologies.length ? technologies.join(", ") : "Componentes y límites de confianza descritos en el RFC",
      rfc,
    });
  }
}
