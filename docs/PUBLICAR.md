# Publicar la app (HU-01)

Guía paso a paso para dejar la app en internet: la base en **Neon**, el backend en **Render** y el
frontend en **Vercel**, todo en planes gratuitos (RNF-12). Se hace una sola vez; después cada push a `main`
se publica solo.

**Orden:** Neon → Render → `vercel.json` → Vercel → volver a Render (CORS) → crear a María → probar.
Hay que ir en ese orden porque cada paso usa un dato del anterior.

Antes de empezar:

- Un mail del local para las tres cuentas (RNF-12: van a nombre del local, no al tuyo).
- Tu cuenta de GitHub (`jazminnrey`): Render y Vercel la piden para leer el repo, que es privado.
- Un lugar seguro donde ir anotando lo que copies (por ejemplo, un gestor de contraseñas). **Nada de esto
  va al repo ni a un chat.**

---

## 1. Neon (la base de datos)

1. Entrá a [neon.com](https://neon.com) y creá la cuenta con el mail del local.
2. Creá un proyecto:
   - **Nombre:** `chicas-bonitas`.
   - **Postgres:** 16 o más nuevo.
   - **Región:** AWS **US West 2 (Oregon)**, la misma que usa Render por defecto. Así la API y la base
     quedan cerca y responde más rápido.
3. En el proyecto, tocá **Connect**. Copiá la connection string **directa**: la que **no** tiene
   `-pooler` en el host. Tiene esta forma:

   ```text
   postgresql://USUARIO:CONTRASEÑA@ep-algo-123456.us-west-2.aws.neon.tech/neondb?sslmode=require
   ```

   Usamos la directa porque las migraciones de Prisma la necesitan, y para un local con 3 usuarias alcanza
   para todo.
4. Anotala como **DATABASE_URL de producción**.

---

## 2. Render (el backend)

1. Entrá a [render.com](https://render.com) y creá la cuenta con el mail del local.
2. Cuando te pida conectar GitHub, entrá con **tu** GitHub y dale acceso **solo** al repo
   `sistema-stock-ventas`.
3. **New → Blueprint** y elegí el repo. Render lee `render.yaml` y te muestra el servicio
   `stock-ventas-api` (plan Free).
4. Te pide dos variables:
   - `DATABASE_URL`: la de Neon (paso 1.4).
   - `CORS_ORIGIN`: todavía no la sabés. Poné `http://localhost:5173` por ahora; la cambiás en el paso 5.
5. **Apply**. El build instala, compila y aplica las migraciones en Neon (`prisma migrate deploy`).
   Tarda unos minutos.
6. Cuando diga **Live**, copiá la URL del servicio (algo como `https://stock-ventas-api.onrender.com`) y
   abrí `https://…onrender.com/api/health`. Tiene que mostrar:

   ```json
   { "status": "ok", "database": "up" }
   ```

   Si dice `down`, revisá la `DATABASE_URL`.

> **Ojo con el plan gratis de Render:** el servicio se duerme a los 15 minutos sin uso y tarda cerca de un
> minuto en despertar. Además, el plan gratis **no tiene Shell**: por eso a María la creamos desde tu
> compu (paso 6).

---

## 3. `vercel.json` (decirle al front dónde está la API)

En `frontend/vercel.json`, reemplazá `CAMBIAR-POR-EL-SERVICIO.onrender.com` por el host de Render, **sin**
`https://` ni barra final:

```json
{ "source": "/api/:path*", "destination": "https://stock-ventas-api.onrender.com/api/:path*" }
```

Commit en una rama (`chore: HU-01 host de Render en vercel.json`), PR y merge a `main`.

¿Por qué así? El front llama a `/api` en su propio dominio y Vercel lo reenvía a Render. Así la cookie de la
sesión es del mismo sitio y el login funciona en Safari y en el celular.

---

## 4. Vercel (el frontend)

1. Entrá a [vercel.com](https://vercel.com) y creá la cuenta con el mail del local (plan **Hobby**).
2. Conectá GitHub con tu cuenta y dale acceso solo a `sistema-stock-ventas`.
3. **Add New → Project**, importá el repo y en **Root Directory** elegí `frontend`. Vercel detecta Vite solo
   (build `npm run build`, salida `dist`). No hace falta ninguna variable de entorno.
4. **Deploy**. Copiá la URL que te da (algo como `https://sistema-stock-ventas.vercel.app`).

> **Revisá las condiciones del plan Hobby** antes de usarlo en el local: Vercel lo pensó para uso personal y
> no comercial. Si no lo permite para un comercio, las alternativas gratuitas para un front estático son
> Cloudflare Pages o Netlify. Avisame y adapto el `vercel.json`.

---

## 5. Volver a Render: CORS

En Render → `stock-ventas-api` → **Environment**, cambiá `CORS_ORIGIN` por la URL de Vercel, **sin** barra
final (por ejemplo `https://sistema-stock-ventas.vercel.app`). Guardá: Render redeploya solo.

---

## 6. Crear a María (la jefa) en la base de producción

Se corre **una sola vez**, desde tu compu, en la carpeta `backend`. Es el seed de siempre, pero apuntando a
Neon. María tiene que estar con vos para escribir su contraseña (8 a 72 caracteres); **no la anotes en
ningún lado**.

En **PowerShell** (VS Code → Terminal):

```powershell
cd backend
$env:DATABASE_URL = "PEGÁ-ACÁ-LA-URL-DE-NEON"
$env:NODE_ENV = "production"
$env:BCRYPT_COST = "10"
$env:SEED_OWNER_NAME = "María"
$env:SEED_OWNER_USERNAME = "maria"
$env:SEED_OWNER_PASSWORD = Read-Host "Contraseña de María"
$env:SEED_DEMO_DATA = "false"
npm run db:seed
```

Tiene que decir `Seed listo`. Después **cerrá esa terminal**: las variables quedan solo en ella y así no se
mezclan con tu base local.

- El seed también carga los talles y la configuración (35% de recargo, mínimo 2).
- Con `NODE_ENV=production` el seed se niega a cargar datos de prueba.
- Si lo corrés dos veces no duplica nada.

---

## 7. Probar (CA-01.5)

1. Abrí la URL de Vercel en la compu y en el celular. La primera vez puede tardar un minuto (Render se
   despierta).
2. Entrá con `maria` y su contraseña.
3. Desde **Usuarios**, María crea a Zoe y a Angy con rol empleada.
4. Entrá con una empleada y fijate que no ve la pantalla de usuarios.

Si todo anda, en Jira quedan hechas de verdad CB-28 (cuentas) y CB-30 (publicar).

---

## Problemas comunes

| Qué pasa | Qué revisar |
|---|---|
| `/api/health` dice `database: down` | La `DATABASE_URL` de Render: que sea la directa (sin `-pooler`) y termine en `?sslmode=require` |
| El build de Render falla en `prisma migrate deploy` | Lo mismo: la URL directa de Neon |
| El login da error de red en la página de Vercel | El host en `frontend/vercel.json` (paso 3) |
| El login anda pero se cierra la sesión al recargar | Que el front llame a `/api` relativo y no a la URL de Render |
| Tarda un minuto en abrir | Render estaba dormido. Se puede programar un ping cada 14 minutos más adelante |
