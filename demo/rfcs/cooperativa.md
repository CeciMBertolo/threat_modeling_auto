# DEMO · Cooperativa financiera
Caso sintético de cuentas y préstamos ficticios; no realiza pagos ni usa identidades reales.
Una aplicación web de socios usa TLS con una API financiera. La API se comunica con un libro contable privado y una base PostgreSQL privada. Ninguna base acepta conexiones de navegadores.
La autenticación usa OAuth2 con verificación de firma, audiencia y vencimiento. Los permisos se obtienen del servidor; importes y límites se validan allí. Las consultas SQL son parametrizadas.
GET /loans/:id exige una sesión de socio, pero no comprueba que el préstamo solicitado pertenezca a ese socio. Devuelve saldo y cronograma sintéticos del préstamo.
POST /transfers comprueba propietario, saldo y límites y escribe ambas partidas en una transacción. No implementa clave de idempotencia ni detecta un reintento idéntico: cada petición válida se procesa como una transferencia nueva.
Los movimientos usan un registro append-only con identidad y fecha. Los webhooks externos validan firma y no pueden cambiar directamente el saldo. Hay límite de solicitudes por cuenta y controles CSRF en la web.
Las copias están cifradas y se ensaya la restauración. Las simulaciones se ejecutan sin conexión con bancos ni proveedores de pagos reales.
