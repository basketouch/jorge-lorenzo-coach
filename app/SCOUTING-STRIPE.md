# Scouting: límites nativos de Stripe

Esta alternativa reemplaza la PR #104. No introduce tablas, reservas ni migraciones. Stripe es la única fuente del límite de pagos; la web consulta el estado de los dos Payment Links. Los links son específicos de esta edición y no se reutilizan para otras ediciones.

## Configuración
1. Crear **dos Payment Links** sobre los dos precios ya existentes (un pago, EUR, IVA incluido según revisión fiscal). Cantidad fija 1, sin descuentos, solo tarjeta (incluye wallets basados en tarjeta si Stripe los admite), dirección de facturación y NIF de empresa opcional. **No activar factura PDF de Stripe**: Jorge emite las facturas desde su software de empresa, evitando duplicidades.
2. En cada enlace, seleccionar Limit the number of payments: preventa 10; ordinario 20. Configurar redirección después del pago a `https://www.jorgelorenzo.coach/gracias?session_id={CHECKOUT_SESSION_ID}`. No compartir los enlaces; desactivarlos hasta tener el webhook desplegado y verificado.
3. Los enlaces reales ya están creados y asociados en el código: preventa `plink_1UpmMDHNhJoaZt9R5une2LLB` y ordinario `plink_1UpmVtHNhJoaZt9RySPGnz4D`. En entorno aislado, configurar SCOUTING_EARLY_LINK_ID, SCOUTING_REGULAR_LINK_ID, SCOUTING_EARLY_PRICE_ID y SCOUTING_REGULAR_PRICE_ID con identificadores de prueba; no usar la base de producción. Confirmar que los enlaces reales estén desactivados hasta el lanzamiento. Los métodos de pago son actualmente dinámicos, por lo que hay que ajustar los dos enlaces individualmente mediante la API de Stripe (payment_method_types=['card']), sin tocar otras configuraciones. Verificar los datos de facturación y emitir facturas con el software de empresa.
4. Stripe webhook firmado: checkout.session.completed. La compra se concede únicamente con el ID de enlace esperado, sesión pagada, importe exacto y una unidad del precio correspondiente. No se crea una reserva en la web. El checkout genérico no vende este curso.
5. Tras validar, activar ambos enlaces sin divulgarlos, abrir venta de la ficha. La web muestra el primero activo; solo muestra el segundo cuando el primero está inactivo y 10 sesiones han sido pagadas. Si se pausa manualmente un enlace, no se interpreta como agotado sin consultar pagos. Si se cambia el precio durante la navegación, se vuelve a la ficha.
6. Al terminar el plazo o suspender ventas, desactivar los dos links también en Stripe; cerrar solo la ficha no cierra un enlace previamente compartido. Si se devuelve un pago, revisar manualmente el límite de Stripe y la concesión del acceso; no reactivar plazas automáticamente.

## Validación antes de publicar
- Prueba en Stripe sandbox y Supabase aislado. No exponer claves ni secretos en chat.
- Validar 1 unidad, importe final, método de pago inmediato, límite exacto, estado del link tras alcanzar el límite, pagos simultáneos en la última plaza, 11.º/31.º intento. Comprobar qué sucede con checkouts ya abiertos cuando un link se desactiva.
- Chequear repetición/concurrencia webhook, altas de usuario y acceso existente, confirmación y recuperación de contraseña, datos de facturación, acceso a cada clase/grabación. Verificar que pruebas no desencadenan emails/reportes reales.
- No se garantiza aún que el aforo sea estricto con sesiones de pago concurrentes; depende del comportamiento real del límite de Stripe, que debe verificarse. En caso de exceder cupo, revisar y resolver antes de abrir ventas.

Documentación: https://docs.stripe.com/payment-links/customize y https://docs.stripe.com/checkout/fulfillment?ui=full-page .
