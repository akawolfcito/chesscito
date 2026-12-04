# Chesscito Phase 2.2 — Final Alignment & Acceptance

**Alineación local implementada. Aceptación de release pendiente.**

## Arquitectura

Learn Web convencional usa el Supabase Learn del AAB Android aprobado y los RPC `read_android_backup`, `sync_android_backup` y `delete_android_account`. Se conservó un checkpoint local de la propuesta previa antes de retirar el respaldo paralelo. No se requirió ampliar el esquema.

| Producto y canal | Identidad y datos | Pistas |
| --- | --- | --- |
| Learn Android | UUID local, Supabase Learn y Google. Vinculación anónima y recuperación explícita. | AdMob |
| Learn Web convencional | Invitado en IndexedDB, Google PKCE, caché separada por cuenta y respaldo Learn compartido. | H5 en modo de prueba |
| Learn y Play en MiniPay | Wallet y economía Web3 existentes. PostgreSQL mantiene `peones_ledger`; Celo acredita las transacciones on-chain. | 2 Peones en el flujo Learn existente |
| Play Web | Rutas, persistencia y mecanismos existentes. | Mecanismo existente |

Web conserva el `player_id` canónico y reutiliza la proyección de perfil, mejores estrellas, días Focus y primer gran logro. BONUS, idioma, preferencias y marcas locales permanecen en el dispositivo. Al vincular un invitado nuevo, Web conserva sus registros locales en el mismo navegador. La eliminación se comunica como eliminación de la cuenta Learn compartida con Android y del respaldo. Android conserva su flujo aprobado de restauración explícita.

## Evidencia

| Comprobación | Resultado |
| --- | --- |
| Regresión dirigida | 126 pruebas aprobadas. TypeScript sin errores en la revisión dirigida. |
| Suite completa | 9.561 aprobadas, 6 fallidas y 1 pendiente. Cuatro suites no cargaron por Sharp. Los mismos seis fallos y las mismas cuatro suites se reprodujeron en el baseline d5b56773. |
| Chromium y proveedores simulados | Invitado, recarga, pistas progresivas, BONUS, PKCE, cierre de sesión, restauración con UUID canónico y eliminación. También pasaron el Journey Torre hasta completar el primer laberinto, el aislamiento simulado entre cuentas y el retorno de MiniPay simulado a la entrada existente. Los proveedores se simularon. |
| Next Learn | Compiló el código y generó los rewrites a /training/index.html. La recolección de datos falló por Sharp en Darwin arm64 y la comprobación HTTP local se bloqueó al abrir el listener. |
| AAB Android | El artefacto firmado 1.0.3 (4) conserva el SHA-256 aprobado y el origen Supabase Learn. Smoke del bundle en Chromium aprobado. El espacio libre era inferior a los 10 GiB exigidos para otro candidato. |
| Verificación real | Google y RLS con cuentas QA, restauración cruzada en dispositivo, H5 real y MiniPay físico pendientes. |

## Topología y release

- HOME permanece en www.chesscito.com, Learn en learn.chesscito.com y Play en play.chesscito.com. Lite se mantiene como compatibilidad histórica.
- El build Learn genera estáticos Vite en /training dentro del mismo Next. Con `NEXT_PUBLIC_CHESSCITO_MODE=learn` y `CHESSCITO_LEARN_WEB_ENABLED=1`, Next sirve las rutas convencionales. Ajustes ofrece el acceso sin wallet. La detección MiniPay controla la navegación; la autorización sigue en los contratos de backend.
- Antes de un Preview, confirmar el acceso al proyecto Vercel Learn existente, sus dominios y su comando de build. Configurar el URL, referencia y clave publicable del Supabase Learn mediante las variables Web previstas. Autorizar el callback HTTPS del entorno en Supabase y probar con dos cuentas QA. Consultar la [topología canónica](docs/ops/deployment-topology.md).
- H5 exige aprobación comercial, consentimiento y prueba de entrega. El build disponible fuerza el modo de prueba. Usar el procedimiento de firma existente si se requiere otro AAB y se pasan el preflight y la revisión del código de versión.

## Git

La rama original parte de d5b56773. La copia local de consolidación conserva b2b3196a y 7ebe0a87. El índice de la rama original permanece protegido. El bundle de alineación contiene los commits posteriores a d5b56773, incluido el ajuste de BONUS y este informe. Preservar el árbol de trabajo existente antes de aplicar los commits. No hubo push, merge, despliegue, migración remota ni operación económica.
