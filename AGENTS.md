# Project rules

- Manage theme state with the app-wide next-themes provider and semantic CSS tokens; shared controls must not maintain independent theme state, so preferences persist across every entry route.
- Use public/manifest.webmanifest as the single PWA manifest source and disable VitePWA manifest generation; preview and production must expose the same branded install metadata.
- Use browser timer return types and schema-derived update payloads in frontend code to avoid Node-only globals and excess database properties.
- Create checkout orders atomically from server-side cart prices; keep payment records service-writable only and reconcile Nyole through the connector gateway, never trust redirects or notification payloads as payment evidence.
- Keep partner preparation screens accessible before approval, but guard commercial actions in both the UI and database so onboarding does not bypass activation.
- Group carts use authenticated, membership-checked RPCs and serialize mutations on the group row; only the organizer locks and checks out, preventing late edits and duplicate orders.