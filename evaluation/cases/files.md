# Servicio de archivos
Una aplicación web permite a clientes autenticados con sesiones firmadas guardar y descargar documentos privados. El navegador se comunica por HTTPS con una API Node.js y la API lee un volumen local de archivos.
GET /download?path= concatena path recibido con /srv/files, sin normalizar la ruta ni comprobar que quede dentro de ese directorio. El proceso API tiene acceso de lectura al directorio /srv y escribe sólo en /srv/files.
GET /documents/:id verifica el propietario antes de devolver metadatos. POST /upload verifica extensión PDF pero no tamaño; lee todo el cuerpo en memoria antes de guardar el archivo. Una cuenta puede repetir subidas sin límite de solicitudes.
La base SQLite guarda propietario, nombre y ruta interna; se accede con consultas parametrizadas. Hay un límite de 2 GB de RAM para el proceso API. El servidor registra usuario y hora de descarga en un archivo sin acceso de escritura para clientes.
No se permite ejecución de archivos subidos. Se desconoce la política de retención de documentos.
