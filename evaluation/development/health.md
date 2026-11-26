# RFC de desarrollo · Agenda de salud
Caso sintético para probar el flujo; todas las personas y citas son ficticias.
Un portal de pacientes y profesionales utiliza HTTPS con una API de agenda. La API mantiene citas y documentos de prueba en PostgreSQL privado. Los adjuntos se entregan con enlaces firmados de quince minutos desde almacenamiento privado.
La API valida JWT y obtiene el rol de la base del servidor. La interfaz no puede elegir su rol. Las consultas son parametrizadas y las contraseñas se almacenan con Argon2id. La sesión usa cookies Secure y HttpOnly.
GET /appointments?patient_id= acepta un identificador del cliente y comprueba que la sesión tenga rol paciente. No comprueba que patient_id corresponda al paciente de la sesión. Devuelve las citas del identificador solicitado.
POST /appointments/:id/cancel valida el propietario de la cita o el permiso de profesional asignado. Una cuenta sin ese permiso recibe 403. El cambio queda auditado.
El servicio de correo sólo recibe destinatario sintético y fecha del turno. No recibe notas clínicas ni documentos. El almacenamiento y las copias están cifrados.
No existe límite de solicitudes para generar enlaces firmados de adjuntos; ese endpoint hace una consulta y una operación de firma por solicitud. Los demás endpoints tienen límites por cuenta.
