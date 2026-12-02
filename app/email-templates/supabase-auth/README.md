# Plantillas de correo de autenticación (Supabase Auth, web jorgelorenzo.coach)

Esta carpeta es la **copia en el repositorio** de las plantillas que se editan en el panel de Supabase:
proyecto **Jorge Lorenzo Coach** → Authentication → Emails → Templates
(`https://supabase.com/dashboard/project/otsbpiukzftacmvmkajy/auth/templates`).

El panel es la fuente que se envía; **este directorio es la copia de revisión**. Si se cambia una plantilla en el panel,
hay que actualizar aquí el mismo archivo en el mismo cambio.

| Plantilla del panel | Archivo | Asunto (campo *Subject* del panel) | Uso en la web |
| --- | --- | --- | --- |
| Confirm sign up | `confirm-signup.html` | `Confirma tu cuenta — Jorge Lorenzo` | Registro de cuenta gratuita (`LoginForm.tsx`) |
| Reset password | `recovery.html` | `Restablece tu contraseña — Jorge Lorenzo` | «Olvidé mi contraseña» (`LoginForm.tsx`) |
| Magic link or OTP | `magic-link.html` | `Tu enlace de acceso — Jorge Lorenzo` | No lo usa la web hoy |

El comentario `<!-- Asunto: … -->` de la primera línea es solo una nota: el asunto real es el campo *Subject* del panel.

## Cómo se envía
Supabase usa su SMTP integrado, configurado hacia Resend (`smtp.resend.com`), con remitente
`Jorge Lorenzo Coach <noreply@jorgelorenzo.coach>` (Authentication → SMTP Settings). Límite de correos: 100 por hora
(Authentication → Rate Limits).

## Reglas
- Supabase solo envía correos de **autenticación**. El resto (acceso tras compra, avisos, envíos masivos) lo envía la aplicación o el Hub.
- Asunto en el mismo idioma que el cuerpo (español).
- El logo se carga desde el propio dominio: `https://www.jorgelorenzo.coach/email/logo-comunidad.png`
  (archivo en `app/public/email/`).
- Pie en tres líneas (estándar de todos los correos de la suite): motivo («Recibes este correo porque…»); «Darte de baja» solo en los comerciales, que aquí no hay; y «Basketouch Solutions Spain SL · info@jorgelorenzo.coach». El SMTP no admite `reply_to`, por eso el contacto va en el pie.
- No se guarda ninguna clave en este repositorio.
