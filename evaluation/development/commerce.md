# RFC de desarrollo · Comercio de pedidos
Caso sintético para probar el flujo; no representa a una empresa ni contiene datos personales reales.
Un navegador de compradores y operadores se conecta por HTTPS a una API Node.js. La API accede a PostgreSQL privado; el navegador no puede conectarse a la base. La cuenta SQL sólo opera las tablas de pedidos.
La API valida firmas JWT, vencimiento y audiencia. Las contraseñas están hasheadas. Las consultas SQL son parametrizadas. Los roles de operador se obtienen en el servidor.
GET /orders/:id comprueba que exista un JWT válido, pero no comprueba que el pedido pertenezca al solicitante. Devuelve productos, importe y dirección sintética de entrega.
POST /admin/export exige sesión, pero usa el campo role del JSON del cliente para decidir si exporta todos los pedidos. No aplica la comprobación de roles del resto de la API.
El proveedor de pagos envía webhooks con HMAC validado por la API. El importe y la moneda se contrastan con el pedido guardado. No se almacenan datos de tarjetas.
Se registran exportaciones y cambios de estado con identidad, fecha y recurso. Hay límite global de solicitudes por cuenta, copia diaria cifrada y restauraciones trimestrales probadas.
