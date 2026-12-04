# Proposal
## Why
"Trabados +30 días" decía 262 el 2026-12-04, pero 136 eran clases gratuitas y 6 compradores,
que no están en el tablero. Y Diego necesita poder descartar desde "¿De quién eran estas tasaciones?".
## What Changes
- El número "Trabados +30 días" y su filtro cuentan solo las etapas del embudo.
- "Completar clientes" suma "Descartar" con motivo.
## Impact
`lib/crm/cartera.ts`, `lib/crm/cartera-tablero.ts`, `lib/crm/completar-clientes.ts`,
`lib/supabase/completar-clientes.ts`, `components/crm/completar/CompletarClientes.tsx`. Sin base.
