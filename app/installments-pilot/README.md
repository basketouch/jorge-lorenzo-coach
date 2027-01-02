# Laboratorio 25/26: piloto de dos cobros
**Sólo entorno aislado. No habilitar ni fusionar para producción todavía.**

## Experiencia y alcance
- Compra directa del Laboratorio 25/26, total 249,99 EUR. Mantiene el pago único y Skool intactos.
- Dos importes fijos: 125,00 EUR al contratar; 124,99 EUR a los 30 días del primer cobro. No se crea una suscripción, ni hay un tercer cobro o renovación. Stripe conserva el método de pago con el consentimiento específico del alumno.
- Se necesita una cuenta de alumno con email verificado en el entorno de pruebas. El acceso es temporal hasta el segundo cobro, con margen de siete días en caso de fallo. Después, acceso permanente. Un reembolso, una disputa o señal de fraude bloquea el plan para revisión; no toca compras independientes.
- Checkout inicial; una única factura de cobro de Stripe Invoicing programada con fecha de finalización. Stripe realiza su intento de cobro y ofrece su página de recuperación para el mismo documento. No se crea otro Checkout para el segundo pago.
- Ruta /cursos/laboratorio-2526/pago-en-dos, botón visible únicamente en el piloto aislado. El webhook de prueba es /api/installments/webhook. El principal ignora el marcador del piloto.
- El descuento AEEB, las compras de Scouting, regalos, mentorías y suscripciones existentes quedan fuera del piloto.

## Configuración de prueba
Con una cuenta de Stripe sandbox (NO la cuenta real) e instancia Supabase desechable, sembrar el curso id=2 y usuarios sintéticos. Aplicar schema.sql sólo allí. El esquema añade un registro por orden y un ledger privado de los dos ingresos; conserva compras previas y no usa compras como pago completo en la primera cuota. No migrar a producción automáticamente.

Variables sensibles únicamente vía la configuración segura del entorno, nunca en Git:
- LAB_INSTALLMENTS_SANDBOX=1
- LAB_INSTALLMENTS_STRIPE_KEY (clave de prueba restringida)
- LAB_INSTALLMENTS_STRIPE_WEBHOOK_SECRET (secreto de endpoint de pruebas)
- LAB_INSTALLMENTS_TEST_PMC (configuración de métodos de pago de sandbox; sólo tarjeta y wallets de tarjeta)
- LAB_INSTALLMENTS_FIRST_PRICE y LAB_INSTALLMENTS_SECOND_PRICE (precios no recurrentes, EUR, 12500 y 12499, IVA incluido, mismo producto de sandbox)
- LAB_INSTALLMENTS_ISOLATED_DB_URL debe coincidir con NEXT_PUBLIC_SUPABASE_URL de la instancia aislada; se rechazan los proyectos reales JLC y Hub. Configurar también las variables habituales de Supabase de esa instancia.

El interruptor exige todos los valores de sandbox y rechaza VERCEL_ENV=production, claves live y los proyectos reales explícitamente. No activar COURSE_TEST_FULFILLMENT contra datos reales. Configurar eventos del webhook del sandbox: checkout.session.completed, checkout.session.async_payment_succeeded, invoice.paid, invoice.payment_failed, invoice.payment_action_required, invoice.finalization_failed, invoice.finalized, invoice.voided, invoice.marked_uncollectible, charge.refunded, charge.dispute.created, radar.early_fraud_warning.created.

## Contabilidad
Un order_id por venta; dos filas de cobro como máximo, deduplicadas por identificación del PaymentIntent. El ledger presenta cobros brutos confirmados, fecha, moneda, orden y señal de revisión. No es un libro de facturas ni calcula IVA ni elimina el efecto de reembolsos (la señal exige conciliar el cargo). Ejemplo: venta del 20 de marzo, 125 EUR marzo; 124,99 EUR 19 abril, una sola orden. No contabilizar dos ventas.
Actualmente la compra directa usa Stripe Tax y facturación de Stripe por cobro. Verificar los registros fiscales activos de la cuenta antes de habilitar el piloto. **Antes de producción hay que decidir y probar el documento fiscal de la venta completa, la fecha de devengo y cómo tratar el documento de cobro de la segunda cuota.** Los documentos de cobro de Stripe no deben contabilizarse dos veces junto a la factura fiscal. Confirmar con gestoría clases de servicios, IVA incluido, reembolsos, OSS si aplica y derecho de desistimiento. No cambiar régimen fiscal ni configuración de Stripe Tax por el piloto.
Finanzas puede consumir el ledger privado mediante servidor autorizado y emparejarlo con una sola factura fiscal cuando se implemente esa parte. No conectar el ledger mock a Finanzas real.

## Pruebas y puerta de salida
- Node: node --test tests/lab-installments.test.mjs tests/lab-installments-routes.test.mjs
- PostgreSQL aislado: PGLITE_MODULE=/ruta/a/pglite/dist/index.js node --test tests/lab-installments-db.test.mjs
- TypeScript: npx tsc --noEmit --incremental false
- No se ha realizado ningún cobro, ni se ha modificado el catálogo, Stripe, Supabase real o producción. La conexión Stripe disponible sólo expone live; las pruebas locales usan respuestas sintéticas y firmas reales del SDK.
- Queda verificar API y Checkout reales en sandbox, incluidos impuesto y total en España; método guardado y SCA/3DS, momento de finalización, dirección fiscal guardada, fracaso de finalización distinto de tarjeta rechazada, pago fallido y recuperación en la misma factura, reintentos de webhooks, concurrencia real, recuperación de configuraciones de cobro incompletas tras una caída >22 h y cancelación de un checkout caducado. Probar reembolso antes y después de ambas cuotas y reconciliación de fondos.
- Probar interfaz responsive con usuario de prueba; comprobar todas vías de acceso a curso y certificados (el piloto usa tiene_acceso; decidir si certificados y mentorías requieren pago completo). Asegurar cancelación de la obligación antes de borrar cuenta.
- Comprueba que un fallo de finalización conserva el acceso mientras se revisa el documento; la gracia se calcula a partir de la fecha de emisión efectiva si es posterior. Verificar también el plazo real de reintentos de Stripe frente a los siete días de gracia, sin modificar los ajustes globales. La prueba de reloj Stripe requiere un cliente creado con reloj, mientras el Checkout crea el suyo. En sandbox ensayar el Checkout real y usar una segunda etapa de prueba acortada e independiente, sin prometer que el reloj acelera el Checkout sin cambios.
- No presentar como integración lista: aún falta disponibilidad del sandbox de Stripe/Supabase y el circuito fiscal/Finanzas. La activación en producción requerirá revisión, migración y aprobación explícita. Aplicar después a ofertas y cursos futuros con catálogo de importes por curso, no copiando IDs ni habilitando descuentos de oficio.

## Comprobaciones adicionales del 2 de enero
- Stripe sandbox independiente: cobros de prueba reales por 12500 y 12499 céntimos con el mismo método guardado, segunda factura programada a 30 días y adelantada manualmente para comprobar el pago. No se esperó 30 días ni se utilizaron fondos reales.
- Stripe Tax en sandbox propio con registro ES de prueba: dos borradores (sin emitir ni cobrar) de los importes exactos, ambos IVA incluido. Con tipo estándar 21% en esa prueba, 2169 céntimos de IVA en cada borrador; desglosar dos documentos puede diferir en un céntimo de la factura única. No implica calificación fiscal del curso ni permite declarar el IVA por fecha de cobro.
- Rama temporal Supabase sin datos productivos: Auth, RPC de acceso, privacidad RLS y ledger comprobados; rama eliminada tras prueba. La definición de tiene_acceso de producción se revisó en solo lectura: preserva el criterio de compra existente; no se ha aplicado el esquema allí.
- Prueba integrada local `PGLITE_MODULE=/ruta/a/pglite/dist/index.js node --test tests/lab-installments-integration.test.mjs`: rutas reales de Checkout y webhook firmadas por SDK, núcleo, cliente Supabase JS y store contra PostgreSQL aislado. Se simulan las respuestas de Stripe y la frontera HTTP PostgREST, no es un webhook remoto end-to-end con el sandbox de Stripe. Reintento, impago, recuperación, certificado solo pagado completo, una orden con dos movimientos y 24999 céntimos sin compras ordinarias duplicadas.
- Mi cuenta muestra el curso con acceso temporal o permanente. Certificados del piloto requieren pago completo o compra anterior independiente. El Checkout convencional bloquea otra compra del curso para un usuario autenticado con plan en el sandbox. Este bloqueo no soluciona una sesión convencional ya abierta, pago anónimo con email coincidente o conflicto con enlaces externos: resolver esas carreras antes de habilitar en producción.
- Vista privada `course_installment_order_reconciliation`: una orden de 24999, cobrado y saldo pendientes, referencia a ambos PaymentIntents y al documento Stripe, estado fiscal pendiente. No publica una factura ni contabiliza un impuesto estimado.
- Propuesta fiscal a decidir: Stripe permite adjuntar varios PaymentIntents a una sola factura mediante `invoices.attachPayment` (https://docs.stripe.com/invoicing/partial-payments). Explorar una factura única con saldo parcial y segundo cobro por un trabajo programado; comprobar primero la compatibilidad con el Checkout/Tax y la recuperación SCA en una cuenta de prueba. La emisión y el devengo fiscal se deben confirmar según el servicio y régimen (LIVA art. 75). No emitir simultáneamente otra factura por la misma venta.
