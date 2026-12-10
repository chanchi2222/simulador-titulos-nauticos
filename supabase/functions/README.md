# Edge Functions: inventario y despliegue

Todas las funciones viven en `supabase/functions/<slug>/index.ts` y se despliegan
con la CLI de Supabase. Este directorio es la fuente de verdad: ninguna función
debe existir solo en el panel de Supabase.

## Inventario

| Función | Estado en Git | `verify_jwt` | Variables de entorno |
|---|---|---:|---|
| `stripe-checkout` | Sí | `true` | `STRIPE_SECRET_KEY`, `STRIPE_PRICE_ID`, `SITE_URL`, `SUPABASE_URL`, `SUPABASE_SERVICE_ROLE_KEY` |
| `stripe-webhook` | Sí | `true` | `STRIPE_SECRET_KEY`, `STRIPE_WEBHOOK_SECRET`, `SUPABASE_URL`, `SUPABASE_SERVICE_ROLE_KEY` |
| `send-welcome-email` | Sí | `true` | `RESEND_API_KEY` (o proveedor equivalente), `SUPABASE_URL`, `SUPABASE_SERVICE_ROLE_KEY` |
| `send-streak-reminder` | Sí | `true` | igual que `send-welcome-email` |
| `admin-users` | **Recuperada el 2026-12-10** (v2) | `true` | `SUPABASE_URL`, `SUPABASE_SERVICE_ROLE_KEY` |
| `nautica-document-upload` | **Recuperada el 2026-12-10** (v4) | `false` | `SUPABASE_URL`, `SUPABASE_SERVICE_ROLE_KEY`, `NAUTICA_UPLOAD_TOKEN` |

`admin-users` y `nautica-document-upload` se descargaron del proyecto
`lizdcgchdwoejgvsywnn` con `supabase functions download` y se incorporaron al
repositorio sin cambios de código.

## Notas de seguridad

- `admin-users` valida el JWT del usuario y comprueba `profiles.is_admin` **en el
  servidor**. La `service_role` nunca sale al frontend. CORS limitado a
  `https://nauticarecreoespana.es`.
- `nautica-document-upload` tiene `verify_jwt = false` **a propósito**: no usa el
  JWT de Supabase, sino un token propio (`NAUTICA_UPLOAD_TOKEN`) comparado en
  tiempo constante. Sin ese token responde `401`. El token no se versiona.
- El token de subida está hoy en el servidor en
  `/var/www/simulador/.nautica-upload-token` (permisos `600`). Debe trasladarse a
  una variable de entorno del servicio o a un gestor de secretos; no debe vivir
  dentro del directorio del repositorio.

## Despliegue

```bash
# Funciones con JWT normal
supabase functions deploy admin-users --project-ref lizdcgchdwoejgvsywnn

# Función con token propio: conservar verify_jwt=false
supabase functions deploy nautica-document-upload --no-verify-jwt \
  --project-ref lizdcgchdwoejgvsywnn
```

Antes de desplegar, comparar con la versión remota (`supabase functions download`)
para no revertir cambios hechos desde el panel.
