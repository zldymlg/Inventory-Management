
  # Read File

  This is a code bundle for Read File. The original project is available at https://www.figma.com/design/zPSjtgMk1bY4JcQKUnrxpp/Read-File.

  ## Running the code

  Run `npm i` to install the dependencies.

  Run `npm run dev` to start the development server.

  ## Environment

  Use local mode with the default Postgres fallback, or point the backend at a live Supabase Postgres database by setting:

  - `SUPABASE_DATABASE_URL` or `DATABASE_URL` for the backend database connection
  - `VITE_API_BASE_URL` for the frontend API base URL in local development only
  - `VITE_PUBLIC_SITE_URL` or `PUBLIC_SITE_URL` for the public QR scan domain

  For Vercel deployment, set the app and admin Supabase values with:

  ```bash
  npm run vercel:env
  ```

  That script pushes `VITE_SUPABASE_URL`, `VITE_SUPABASE_ANON_KEY`, `VITE_DEFAULT_ADMIN_EMAIL`, `VITE_PUBLIC_SITE_URL`, `SUPABASE_URL`, `PUBLIC_SITE_URL`, and `SUPABASE_SERVICE_ROLE_KEY` to Vercel, and it validates that the anon and service-role keys belong to the same Supabase project before syncing.
  