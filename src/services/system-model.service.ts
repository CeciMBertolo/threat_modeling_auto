import { SystemInputSchema, type SystemInput } from "@/domain/threat-model/schemas";
export class SystemModelService {
  normalize(input: unknown): SystemInput {
    const parsed = SystemInputSchema.parse(input);
    return { ...parsed, name: parsed.name.replace(/\s+/g, " "), description: parsed.description.replace(/\s+/g, " "), components: parsed.components.replace(/\s+/g, " ") };
  }
}
