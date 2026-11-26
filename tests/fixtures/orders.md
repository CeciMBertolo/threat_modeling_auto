# Portal de pedidos

El navegador web se conecta mediante HTTPS a la API Node.js pública. La API usa una base PostgreSQL privada.
Clientes autenticados con JWT consultan GET /orders/:id. La API verifica la firma JWT pero no comprueba la propiedad del pedido.
Los pedidos contienen nombre, dirección y total del cliente. La base sólo acepta conexiones de la API.
POST /admin/export confía en el rol recibido en el cuerpo JSON y exporta todos los pedidos sin comprobar permisos de servidor.
GET /search concatena q dentro de una consulta SQL con una cuenta de base que puede leer y escribir pedidos.
La API no tiene límite de solicitudes. No se registran las exportaciones en auditoría.
