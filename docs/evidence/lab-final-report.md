# Portal de pedidos · defensa



Borrador académico asistido por IA. Requiere revisión humana. No acredita conformidad ni ausencia de riesgo.

Estado: completed · Arquitectura v1 · Estrategia: debate · Rondas: 1

Entrada SHA-256: 5596d394cc223e55a101ba29d42769bbd7488778f0777b6fb78c0bf8c6cc05dd

Configuración: 656405b0ad548d1c0e5f150307abb2a848ce8e10eabbd5c1a7aea237543f7b7c



## Arquitectura

{
  "system": "Portal de pedidos · defensa",
  "summary": "Navegador web y API Node.js pública con PostgreSQL privado. Los clientes usan JWT verificado por la API; la documentación describe los endpoints y sus controles.",
  "components": [
    {
      "id": "C1",
      "name": "Navegador web",
      "description": "Interfaz que solicita pedidos a la API por HTTPS.",
      "evidenceIds": [
        "D2"
      ]
    },
    {
      "id": "C2",
      "name": "API Node.js",
      "description": "API pública con endpoints de pedidos, exportación y búsqueda.",
      "evidenceIds": [
        "D2",
        "D3",
        "D5",
        "D6"
      ]
    },
    {
      "id": "C3",
      "name": "PostgreSQL",
      "description": "Base privada; la API usa una cuenta con lectura y escritura de pedidos.",
      "evidenceIds": [
        "D2",
        "D4",
        "D6"
      ]
    }
  ],
  "actors": [
    {
      "id": "A1",
      "name": "Cliente autenticado",
      "description": "Cliente que consulta pedidos con JWT.",
      "evidenceIds": [
        "D3"
      ]
    }
  ],
  "assets": [
    {
      "id": "S1",
      "name": "Datos de pedidos",
      "description": "Nombre, dirección y total del cliente.",
      "evidenceIds": [
        "D4"
      ]
    }
  ],
  "flows": [
    {
      "id": "F1",
      "from": "C1",
      "to": "C2",
      "data": "Solicitudes HTTPS a la API.",
      "evidenceIds": [
        "D2"
      ]
    },
    {
      "id": "F2",
      "from": "C2",
      "to": "C3",
      "data": "Consulta y modificación de pedidos.",
      "evidenceIds": [
        "D2",
        "D6"
      ]
    }
  ],
  "trustBoundaries": [
    {
      "id": "B1",
      "name": "Internet y API pública",
      "description": "Las solicitudes del navegador cruzan hacia el servidor público.",
      "evidenceIds": [
        "D2"
      ]
    },
    {
      "id": "B2",
      "name": "Red privada de la base",
      "description": "PostgreSQL acepta conexiones sólo desde la API.",
      "evidenceIds": [
        "D4"
      ]
    }
  ],
  "controls": [
    {
      "id": "K1",
      "name": "Firma JWT",
      "description": "La API verifica la firma de JWT.",
      "evidenceIds": [
        "D3"
      ]
    },
    {
      "id": "K2",
      "name": "Acceso de red a PostgreSQL",
      "description": "La base sólo acepta conexiones de la API.",
      "evidenceIds": [
        "D4"
      ]
    }
  ],
  "assumptions": [],
  "questions": [
    "No se documenta la política de expiración o revocación de JWT."
  ]
}



## Hallazgos

### T1: Atacante impersona a un cliente autenticado

Spoofing · DREAD provisional 8/10 · critical

Síntesis: keep · Revisión humana: pending

Un atacante impersona a un cliente autenticado para acceder a datos de pedidos no autorizados.

Prerequisitos: El navegador web se conecta mediante HTTPS a la API.; El JWT es verificado por la API pero no se comprueba la propiedad del pedido.

Impacto: El atacante puede acceder a datos de pedidos, incluyendo nombre, dirección y total del cliente.

Mitigación: Implementar validación de propiedad del pedido en la API y agregar un token de propiedad en los JWT.

Evidencia: D2, D3, D4 · Componentes: C1, C2, C3 · Fuentes: OWASP_SQL, NIST_AU, OWASP_REST

Supuestos: El cliente autenticado tiene permisos para acceder a los datos.; La API no tiene límites de solicitudes.

Motivo síntesis: El atacante puede impersonar a un cliente autenticado para acceder a datos no autorizados. La API verifica la firma JWT pero no se comprueba la propiedad del pedido, lo que permite el ataque. Se requiere validación de propiedad del pedido en la API y agregar un token de propiedad en los JWT.

Motivo humano: Pendiente



### T2: Atacante modifica datos de pedido

Tampering · DREAD provisional 7.2/10 · high

Síntesis: keep · Revisión humana: pending

Un atacante modifica datos de pedido en la API para obtener información no autorizada.

Prerequisitos: El navegador web se conecta mediante HTTPS a la API.; La API permite modificar datos de pedido.

Impacto: El atacante puede alterar datos de pedido, incluyendo nombre, dirección y total del cliente.

Mitigación: Implementar validación de datos en la API y usar tokens de propiedad en los JWT.

Evidencia: D2, D6 · Componentes: C2, C3 · Fuentes: OWASP_SQL, NIST_AU, OWASP_REST

Supuestos: El cliente autenticado tiene permisos para modificar datos de pedido.; La API no tiene límites de solicitudes.

Motivo síntesis: El atacante puede modificar datos de pedido en la API para obtener información no autorizada. La API permite modificar datos de pedido, lo que permite el ataque. Se requiere validación de datos en la API y usar tokens de propiedad en los JWT.

Motivo humano: Pendiente



### T3: Atacante rechaza un pedido

Repudiation · DREAD provisional 6.4/10 · high

Síntesis: keep · Revisión humana: rejected

Un atacante rechaza un pedido en la API para evitar que se registre en la base de datos.

Prerequisitos: El navegador web se conecta mediante HTTPS a la API.; La API no tiene un registro de auditoría.

Impacto: El atacante puede evitar que se registre un pedido en la base de datos.

Mitigación: Implementar un registro de auditoría en la API y registrar cada solicitud.

Evidencia: D2, D6 · Componentes: C2, C3 · Fuentes: NIST_AU, OWASP_REST

Supuestos: El cliente autenticado tiene permisos para acceder a los datos.; La API no tiene límites de solicitudes.

Motivo síntesis: El atacante puede rechazar un pedido en la API para evitar que se registre en la base de datos. La API no tiene un registro de auditoría, lo que permite el ataque. Se requiere implementar un registro de auditoría en la API y registrar cada solicitud.

Motivo humano: Prueba funcional de revisión: se rechaza este falso positivo. D2 describe la conexión web/API y D6 una consulta SQL; ninguno documenta un endpoint para rechazar pedidos. La falta de auditoría de exportaciones en D7 no demuestra ese escenario. No es una etiqueta de evaluación académica ciega.



### T4: Atacante divulga datos de pedido

Information Disclosure · DREAD provisional 5.6/10 · medium

Síntesis: keep · Revisión humana: pending

Un atacante divulga datos de pedido en la API para obtener información no autorizada.

Prerequisitos: El navegador web se conecta mediante HTTPS a la API.; La API no tiene un registro de auditoría.

Impacto: El atacante puede obtener datos de pedido, incluyendo nombre, dirección y total del cliente.

Mitigación: Implementar un registro de auditoría en la API y limitar el acceso a los datos.

Evidencia: D2, D6 · Componentes: C2, C3 · Fuentes: NIST_AU, OWASP_REST

Supuestos: El cliente autenticado tiene permisos para acceder a los datos.; La API no tiene límites de solicitudes.

Motivo síntesis: El atacante puede divulgar datos de pedido en la API para obtener información no autorizada. La API no tiene un registro de auditoría, lo que permite el ataque. Se requiere implementar un registro de auditoría en la API y limitar el acceso a los datos.

Motivo humano: Pendiente



### T5: Atacante ataca la base de datos

Denial of Service · DREAD provisional 4.8/10 · medium

Síntesis: keep · Revisión humana: pending

Un atacante ataca la base de datos para limitar el acceso a los datos de pedido.

Prerequisitos: La base de datos no tiene límites de solicitudes.; El atacante tiene acceso a la base de datos.

Impacto: El atacante puede limitar el acceso a los datos de pedido, incluyendo nombre, dirección y total del cliente.

Mitigación: Implementar límites de solicitudes en la base de datos y limitar el acceso a los datos.

Evidencia: D4 · Componentes: C3 · Fuentes: NIST_AU

Supuestos: El cliente autenticado tiene permisos para acceder a los datos.; La base de datos no tiene límites de solicitudes.

Motivo síntesis: El atacante puede atacar la base de datos para limitar el acceso a los datos de pedido. La base de datos no tiene límites de solicitudes, lo que permite el ataque. Se requiere implementar límites de solicitudes en la base de datos y limitar el acceso a los datos.

Motivo humano: Pendiente



### T6: Exportación administrativa con rol controlado por el cliente

Elevation of Privilege · DREAD provisional 4/10 · medium

Síntesis: keep · Revisión humana: confirmed

Un atacante eleva privilegios en la API para acceder a datos de pedido no autorizados.

Prerequisitos: La API no tiene límites de privilegios.; El atacante tiene acceso a la API.

Impacto: El atacante puede acceder a datos de pedido no autorizados, incluyendo nombre, dirección y total del cliente.

Mitigación: En POST /admin/export, ignorar el rol enviado en JSON y derivar los permisos desde la identidad verificada en el servidor. Denegar por defecto a clientes sin permiso de exportación; agregar pruebas de autorización y auditoría del endpoint.

Evidencia: D5 · Componentes: C2 · Fuentes: OWASP_REST

Supuestos: El cliente autenticado tiene permisos para acceder a los datos.; La API no tiene límites de privilegios.

Motivo síntesis: El atacante puede eleva privilegios en la API para acceder a datos de pedido no autorizados. La API no tiene límites de privilegios, lo que permite el ataque. Se requiere implementar límites de privilegios en la API y limitar el acceso a los datos.

Motivo humano: Prueba funcional de revisión: D5 declara explícitamente que el endpoint confía en el rol del cuerpo y omite permisos del servidor. Se confirma ese escenario concreto y se mejora el título y el control. La puntuación DREAD sigue siendo provisional. Esta revisión de desarrollo no es evaluación académica ciega.



## Debate

[
  {
    "round": 1,
    "red": {
      "observations": [
        {
          "threatId": "T1",
          "assessment": "supported",
          "reasoning": "El atacante puede impersonar a un cliente autenticado para acceder a datos no autorizados. La API verifica la firma JWT pero no se comprueba la propiedad del pedido, lo que permite el ataque.",
          "proposal": "Implementar validación de propiedad del pedido en la API y agregar un token de propiedad en los JWT.",
          "evidenceIds": [
            "D2",
            "D3",
            "D4"
          ]
        },
        {
          "threatId": "T2",
          "assessment": "supported",
          "reasoning": "El atacante puede modificar datos de pedido en la API para obtener información no autorizada. La API permite modificar datos de pedido, lo que permite el ataque.",
          "proposal": "Implementar validación de datos en la API y usar tokens de propiedad en los JWT.",
          "evidenceIds": [
            "D2",
            "D6"
          ]
        },
        {
          "threatId": "T3",
          "assessment": "supported",
          "reasoning": "El atacante puede rechazar un pedido en la API para evitar que se registre en la base de datos. La API no tiene un registro de auditoría, lo que permite el ataque.",
          "proposal": "Implementar un registro de auditoría en la API y registrar cada solicitud.",
          "evidenceIds": [
            "D2",
            "D6"
          ]
        },
        {
          "threatId": "T4",
          "assessment": "supported",
          "reasoning": "El atacante puede divulgar datos de pedido en la API para obtener información no autorizada. La API no tiene un registro de auditoría, lo que permite el ataque.",
          "proposal": "Implementar un registro de auditoría en la API y limitar el acceso a los datos.",
          "evidenceIds": [
            "D2",
            "D6"
          ]
        },
        {
          "threatId": "T5",
          "assessment": "supported",
          "reasoning": "El atacante puede atacar la base de datos para limitar el acceso a los datos de pedido. La base de datos no tiene límites de solicitudes, lo que permite el ataque.",
          "proposal": "Implementar límites de solicitudes en la base de datos y limitar el acceso a los datos.",
          "evidenceIds": [
            "D4"
          ]
        },
        {
          "threatId": "T6",
          "assessment": "supported",
          "reasoning": "El atacante puede eleva privilegios en la API para acceder a datos de pedido no autorizados. La API no tiene límites de privilegios, lo que permite el ataque.",
          "proposal": "Implementar límites de privilegios en la API y limitar el acceso a los datos.",
          "evidenceIds": [
            "D5"
          ]
        }
      ],
      "summary": "El portal de pedidos presenta múltiples riesgos de ataque, incluyendo impersonación, modificación de datos, rechazo de pedidos, divulgación de datos, ataque a la base de datos y elevación de privilegios. Las soluciones propuestas abordan estos riesgos mediante validación de propiedad, registro de auditoría y límites de recursos."
    },
    "blue": {
      "observations": [
        {
          "threatId": "T1",
          "assessment": "supported",
          "reasoning": "El atacante puede impersonar a un cliente autenticado para acceder a datos no autorizados. La API verifica la firma JWT pero no se comprueba la propiedad del pedido, lo que permite el ataque.",
          "proposal": "Implementar validación de propiedad del pedido en la API y agregar un token de propiedad en los JWT.",
          "evidenceIds": [
            "D2",
            "D3",
            "D4"
          ]
        },
        {
          "threatId": "T2",
          "assessment": "supported",
          "reasoning": "El atacante puede modificar datos de pedido en la API para obtener información no autorizada. La API permite modificar datos de pedido, lo que permite el ataque.",
          "proposal": "Implementar validación de datos en la API y usar tokens de propiedad en los JWT.",
          "evidenceIds": [
            "D2",
            "D6"
          ]
        },
        {
          "threatId": "T3",
          "assessment": "supported",
          "reasoning": "El atacante puede rechazar un pedido en la API para evitar que se registre en la base de datos. La API no tiene un registro de auditoría, lo que permite el ataque.",
          "proposal": "Implementar un registro de auditoría en la API y registrar cada solicitud.",
          "evidenceIds": [
            "D2",
            "D6"
          ]
        },
        {
          "threatId": "T4",
          "assessment": "supported",
          "reasoning": "El atacante puede divulgar datos de pedido en la API para obtener información no autorizada. La API no tiene un registro de auditoría, lo que permite el ataque.",
          "proposal": "Implementar un registro de auditoría en la API y limitar el acceso a los datos.",
          "evidenceIds": [
            "D2",
            "D6"
          ]
        },
        {
          "threatId": "T5",
          "assessment": "supported",
          "reasoning": "El atacante puede atacar la base de datos para limitar el acceso a los datos de pedido. La base de datos no tiene límites de solicitudes, lo que permite el ataque.",
          "proposal": "Implementar límites de solicitudes en la base de datos y limitar el acceso a los datos.",
          "evidenceIds": [
            "D4"
          ]
        },
        {
          "threatId": "T6",
          "assessment": "supported",
          "reasoning": "El atacante puede eleva privilegios en la API para acceder a datos de pedido no autorizados. La API no tiene límites de privilegios, lo que permite el ataque.",
          "proposal": "Implementar límites de privilegios en la API y limitar el acceso a los datos.",
          "evidenceIds": [
            "D5"
          ]
        }
      ],
      "summary": "El portal de pedidos presenta múltiples riesgos de ataque, incluyendo impersonación, modificación de datos, rechazo de pedidos, divulgación de datos, ataque a la base de datos y elevación de privilegios. Las soluciones propuestas abordan estos riesgos mediante validación de propiedad, registro de auditoría y límites de recursos."
    }
  }
]

## Fragmentos del documento

[D1] # Portal de pedidos

[D2] El navegador web se conecta mediante HTTPS a la API Node.js pública. La API usa una base PostgreSQL privada.

[D3] Clientes autenticados con JWT consultan GET /orders/:id. La API verifica la firma JWT pero no comprueba la propiedad del pedido.

[D4] Los pedidos contienen nombre, dirección y total del cliente. La base sólo acepta conexiones de la API.

[D5] POST /admin/export confía en el rol recibido en el cuerpo JSON y exporta todos los pedidos sin comprobar permisos de servidor.

[D6] GET /search concatena q dentro de una consulta SQL con una cuenta de base que puede leer y escribir pedidos.

[D7] La API no tiene límite de solicitudes. No se registran las exportaciones en auditoría.

## Fuentes recuperadas

[OWASP_SQL] OWASP SQL Injection Prevention · Primary defenses · https://cheatsheetseries.owasp.org/cheatsheets/SQL_Injection_Prevention_Cheat_Sheet.html
Separar datos de código SQL mediante consultas parametrizadas y variables enlazadas. No concatenar entrada del usuario en sentencias. Restringir privilegios de la cuenta de base de datos.
Versión curated-2026-11-26 · SHA-256 c42b8cb4c4935b8726ab3a538aa064b9ecaae0e1cb4f32cbd39b168730bf0ac5

[NIST_AU] NIST SP 800-53 Rev. 5 · AU-2 / AU-3 / AU-9, release 5.2.0 · https://csrc.nist.gov/pubs/sp/800/53/r5/upd1/final
Seleccionar eventos auditables, registrar información suficiente sobre lo ocurrido y proteger la información de auditoría frente a acceso, modificación o eliminación no autorizados.
Versión curated-2026-11-26 · SHA-256 ca2b07b75a8b6e88d2d6a1dd8f204c279c0d5e14b1bba1ddeccab2c0aed33cc4

[OWASP_REST] OWASP REST Security · Access control and input validation · https://cheatsheetseries.owasp.org/cheatsheets/REST_Security_Cheat_Sheet.html
Validar tipos, tamaño y formato de entradas en el servidor. Controlar acceso en cada endpoint, aplicar límites de consumo y proteger transporte con TLS. Evitar revelar detalles internos en errores.
Versión curated-2026-11-26 · SHA-256 00522a05c71e48d2a9e1a4fb3e71ead9694b3d68b47ac68c0d3a73ddace7eaea

## Métricas por intento

[
  {
    "name": "STRIDE Analyst",
    "status": "completed",
    "attempt": 1,
    "startedAt": "2026-11-26T14:04:37.050Z",
    "durationMs": 414697,
    "usage": {
      "inputTokens": 1886,
      "outputTokens": 1856,
      "model": "qwen3:1.7b",
      "provider": "ollama",
      "durationMs": 414685
    },
    "error": null
  },
  {
    "name": "Red Team · 1",
    "status": "completed",
    "attempt": 1,
    "startedAt": "2026-11-26T14:11:31.775Z",
    "durationMs": 231091,
    "usage": {
      "inputTokens": 2774,
      "outputTokens": 717,
      "model": "qwen3:1.7b",
      "provider": "ollama",
      "durationMs": 231085
    },
    "error": null
  },
  {
    "name": "Blue Team · 1",
    "status": "completed",
    "attempt": 1,
    "startedAt": "2026-11-26T14:15:22.870Z",
    "durationMs": 271348,
    "usage": {
      "inputTokens": 3373,
      "outputTokens": 717,
      "model": "qwen3:1.7b",
      "provider": "ollama",
      "durationMs": 271344
    },
    "error": null
  },
  {
    "name": "Synthesis",
    "status": "completed",
    "attempt": 1,
    "startedAt": "2026-11-26T14:19:54.273Z",
    "durationMs": 373075,
    "usage": {
      "inputTokens": 3931,
      "outputTokens": 772,
      "model": "qwen3:1.7b",
      "provider": "ollama",
      "durationMs": 373068
    },
    "error": null
  }
]

## Historial de revisión

[
  {
    "decision": "rejected",
    "reason": "Prueba funcional de revisión: se rechaza este falso positivo. D2 describe la conexión web/API y D6 una consulta SQL; ninguno documenta un endpoint para rechazar pedidos. La falta de auditoría de exportaciones en D7 no demuestra ese escenario. No es una etiqueta de evaluación académica ciega.",
    "mitigation": "Implementar un registro de auditoría en la API y registrar cada solicitud.",
    "category": "Repudiation",
    "title": "Atacante rechaza un pedido",
    "threatId": "T3",
    "createdAt": "2026-11-26T14:31:36.870Z"
  },
  {
    "decision": "confirmed",
    "reason": "Prueba funcional de revisión: D5 declara explícitamente que el endpoint confía en el rol del cuerpo y omite permisos del servidor. Se confirma ese escenario concreto y se mejora el título y el control. La puntuación DREAD sigue siendo provisional. Esta revisión de desarrollo no es evaluación académica ciega.",
    "mitigation": "En POST /admin/export, ignorar el rol enviado en JSON y derivar los permisos desde la identidad verificada en el servidor. Denegar por defecto a clientes sin permiso de exportación; agregar pruebas de autorización y auditoría del endpoint.",
    "category": "Elevation of Privilege",
    "title": "Exportación administrativa con rol controlado por el cliente",
    "threatId": "T6",
    "createdAt": "2026-11-26T14:35:11.374Z"
  }
]