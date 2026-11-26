# DEMO · Campus educativo
Caso sintético con estudiantes, cursos y calificaciones inventados.
Un portal de estudiantes y docentes llama mediante HTTPS a una API académica. La API accede a PostgreSQL privado. La interfaz no tiene credenciales de la base y todas las consultas usan parámetros.
Las sesiones usan cookies Secure, HttpOnly y SameSite. Hay token CSRF para formularios y las contraseñas están hasheadas con scrypt. La API valida la sesión y obtiene el usuario desde el servidor.
POST /grades/:id exige rol docente y comprueba que el curso esté asignado a ese docente. Registra valor anterior, valor nuevo, fecha y autor en un log de auditoría protegido.
GET /reports/export exige sesión válida, pero usa el parámetro role de la URL para habilitar la exportación administrativa de todas las notas. No consulta el rol guardado en el servidor para esta operación.
Las descargas individuales de trabajos verifican curso y matrícula. Los archivos son privados, tienen límite de 4 MB y se sirven con enlaces de duración acotada.
Hay límite de peticiones por cuenta y copias de restauración probadas. El sistema no integra datos de ninguna universidad real.
