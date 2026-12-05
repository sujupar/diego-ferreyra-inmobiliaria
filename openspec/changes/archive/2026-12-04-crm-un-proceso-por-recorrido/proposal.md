# crm-un-proceso-por-recorrido

## Por qué
Una persona que pidió una tasación debe tener UN proceso que recorre todas las etapas: solicitud → coordinada →
realizada → entregada → seguimiento/captada. Así se mide de verdad: cuándo entró, qué anuncio la trajo, cuánto
tardó cada paso y en cuánto se tasó. Hoy hay recorridos partidos por dos causas:
1. Antes del PR #125, "Coordinar" creaba un proceso NUEVO en vez de convertir la solicitud. La solicitud (con la
   fecha de entrada y el anuncio) quedaba aparte y la tasación en otro proceso.
2. La landing crea un proceso nuevo CADA VEZ que alguien completa el formulario, aunque ya tenga uno abierto
   (una persona llegó a tener 7 solicitudes).
Efecto: las métricas por cohorte cuentan a la misma persona varias veces como solicitud, el tiempo
solicitud→coordinación sale mal y el valor tasado no queda ligado a la primera entrada.

Es la práctica estándar de los CRM: HubSpot, al unir duplicados, conserva la fecha de creación más vieja y la
fuente de tráfico original; Salesforce permite convertir un lead en una oportunidad existente para no duplicarla;
Odoo sugiere unir cuando ya hay una oportunidad abierta del mismo cliente. Una persona puede tener VARIOS procesos
solo si son propiedades distintas.

## Qué cambia
- Datos (una vez): `scripts/fusionar-recorridos.ts` une cada recorrido partido en un solo proceso. Queda el más
  avanzado (el que tiene la tasación, la visita y el valor), con la fecha de entrada y la atribución de la primera
  solicitud; tareas, actividades, historial, envíos del formulario y notas pasan a él. El absorbido se guarda
  entero en `crm_fusion` y se borra. Se puede deshacer por lote.
- Landing: si la persona ya tiene un proceso de tasación ABIERTO, un nuevo envío del formulario NO crea otro: queda
  como actividad ("Volvió a completar el formulario") en el que existe. Píxel y CAPI siguen igual.
- Métricas: "Precio tasado promedio" por semana en /metrics, desde las tasaciones ligadas a procesos (`finalValue`).
