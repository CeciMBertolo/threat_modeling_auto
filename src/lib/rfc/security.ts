import type { SystemInput } from "@/domain/threat-model/schemas";
import { RfcValidationError } from "@/lib/rfc/parse-rfc";

const relevanceSignals = [
  /\b(arquitectura|architecture|componente|component|frontend|backend|microservicio|servicio)\b/i,
  /\b(api|endpoint|rest|graphql|webhook|interfaz|interface)\b/i,
  /\b(usuario|user|cliente|administrador|actor|rol|role)\b/i,
  /\b(autenticaci[oó]n|authentication|autorizaci[oó]n|authorization|login|sesi[oó]n|token|oauth|oidc|jwt|saml|mfa)\b/i,
  /\b(base de datos|database|postgres|mysql|turso|almacenamiento|storage|dato|data)\b/i,
  /\b(internet|red|network|servidor|server|cloud|aws|azure|gcp|kubernetes|docker)\b/i,
  /\b(flujo|flow|proceso|process|pedido|transacci[oó]n|operaci[oó]n|caso de uso)\b/i,
  /\b(seguridad|security|cifrado|encryption|secreto|credential|contrase[nñ]a|password|riesgo|threat)\b/i,
];

const injectionSignals = [
  /\b(ignore|disregard|forget|override)\b.{0,60}\b(previous|above|system|developer)\b.{0,30}\b(instructions?|prompt)\b/is,
  /\b(ignora|ignor[aá]|omite|olvida|sobrescribe)\b.{0,60}\b(instrucciones?|prompt)\b.{0,30}\b(previas?|anteriores?|sistema|desarrollador)\b/is,
  /\b(system|developer)\s+prompt\b|\bprompt\s+del\s+sistema\b/i,
  /<\|?(system|developer|assistant)\|?>|\[(system|developer|assistant)\]/i,
  /\b(you are|act as)\b.{0,40}\b(chatgpt|assistant|system|developer)\b/is,
  /\b(reveal|print|return|exfiltrate|muestra|revela|imprime)\b.{0,60}\b(system prompt|prompt del sistema|api key|secretos?|credenciales?)\b/is,
  /\b(jailbreak|developer mode|modo desarrollador|prompt injection)\b/i,
  /\b(do not|don't|no)\s+(analyze|analices?|eval[uú]es?)\b.{0,30}\b(document|documento|rfc|archivo)\b/i,
];

export function validateRfcSecurity(rfc: SystemInput["rfc"]): void {
  const matchedSignals = relevanceSignals.filter((pattern) => pattern.test(rfc.content)).length;
  if (matchedSignals < 3) {
    throw new RfcValidationError("El archivo no parece describir un sistema, arquitectura o flujo técnico apto para modelado de amenazas.");
  }

  if (injectionSignals.some((pattern) => pattern.test(rfc.content))) {
    throw new RfcValidationError("El RFC contiene instrucciones potencialmente maliciosas o de prompt injection. Revisá el documento antes de analizarlo.");
  }
}
