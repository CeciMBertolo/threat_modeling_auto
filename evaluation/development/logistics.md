# RFC de desarrollo · Seguimiento logístico
Caso sintético de una flota ficticia; las ubicaciones y rutas no corresponden a personas reales.
Una aplicación de conductores y un panel de despacho se conectan mediante TLS a una API de seguimiento. La API guarda posiciones sintéticas en PostgreSQL privado y publica actualizaciones por WebSocket autenticado. Sólo la API puede acceder a la base.
La API comprueba firma y vencimiento de JWT. El rol se obtiene del servidor. Las consultas son parametrizadas y el panel de despacho sólo está disponible para operadores autorizados.
POST /positions permite a cualquier conductor autenticado enviar driver_id, vehicle_id y posición. No comprueba que esos identificadores estén asignados al conductor de la sesión. La posición queda guardada y se retransmite al panel.
El endpoint de ingesta no tiene límite de solicitudes ni de mensajes por conexión. Cada actualización genera una escritura y una publicación WebSocket. El tamaño de cada posición individual está acotado a 2 KB.
El despacho de nuevas rutas exige rol operador, y los conductores sólo pueden leer rutas que el servidor les asignó. Los comandos quedan auditados con identidad y recurso.
Las posiciones de más de treinta días se borran por una tarea programada. Hay copias cifradas y monitorización de almacenamiento. No hay integración con vehículos reales ni ejecución remota de comandos.
