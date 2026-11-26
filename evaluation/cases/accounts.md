# API de cuentas
Un frontend web público consume una API HTTPS con una base PostgreSQL privada. La API mantiene clientes y empleados como roles de servidor. Los clientes acceden mediante contraseña y una sesión firmada con expiración.
GET /accounts/:id devuelve correo y saldo al cliente autenticado indicado por la sesión, pero no verifica que id pertenezca a ese cliente. POST /accounts/:id/contact sí verifica propietario y usa validación de formato y SQL parametrizado.
POST /login no tiene límite de solicitudes ni bloqueo; responde usuario inexistente para correos desconocidos y contraseña incorrecta para usuarios existentes. Los empleados disponen de MFA. No se documenta MFA para clientes.
Las sesiones usan cookies HttpOnly y Secure. Los eventos de login se registran con resultado, usuario e IP en un sistema separado de sólo lectura para la API. El tráfico a PostgreSQL queda limitado por firewall a la API.
POST /password/reset envía un token aleatorio de un uso al correo registrado y expira a los 15 minutos. No se documenta política de revocación de sesiones después del cambio de contraseña.
