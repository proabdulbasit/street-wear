# StreetWear

Catalogue en ligne privé : le client choisit, commande, puis envoie un message WhatsApp prérempli.

## Développement

```sh
bun install
bun run dev
bun run test
```

## Variables d'environnement

Serveur (secrets de l'hébergeur, jamais dans le dépôt) : `SUPABASE_URL`, `SUPABASE_PUBLISHABLE_KEY`, `SUPABASE_SERVICE_ROLE_KEY`.

Construction : `VITE_SUPABASE_URL`, `VITE_SUPABASE_PUBLISHABLE_KEY`, `VITE_SUPABASE_PROJECT_ID`.
