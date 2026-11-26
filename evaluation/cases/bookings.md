# Reservas de actividades
Una aplicación de reservas expone una API HTTPS, un frontend web y una base PostgreSQL privada. Clientes autenticados con JWT reservan actividades. Un proveedor externo de pagos comunica confirmaciones a POST /payments/webhook.
POST /bookings recibe actividad, cantidad y precioTotal desde el navegador. La API almacena precioTotal recibido sin recalcular el precio desde el catálogo. El proveedor cobra exactamente el total enviado por la API.
POST /payments/webhook confía en bookingId y paid=true del JSON recibido desde Internet; no verifica firma ni consulta el pago al proveedor. Al recibirlo marca la reserva pagada y entrega la entrada.
GET /bookings/:id comprueba pertenencia al cliente en el servidor. Las consultas SQL usan parámetros enlazados. La API verifica el JWT con firma y expiración. El webhook tiene un límite de 10 solicitudes por segundo por IP y logs de recepción protegidos frente a clientes.
La base sólo permite conexiones desde la API. Los datos almacenados incluyen correo, actividad y estado de pago. No se almacenan números de tarjetas. La API reintenta llamadas al proveedor de pagos; no se documenta la gestión de idempotencia.
