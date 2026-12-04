# Chesscito Phase 2.2 — Recuperación local y aceptación de release

**Build y validación local aprobados. Aceptación del release pendiente de Preview y QA real.**

## Producto y datos

| Superficie | Identidad y datos | Pistas |
| --- | --- | --- |
| Learn Android | Supabase Learn, Google y restauración explícita del perfil. | AdMob |
| Learn Web convencional | Invitado en IndexedDB, Google PKCE, almacenamiento por cuenta y respaldo compartido con Android. | H5 en modo de prueba |
| MiniPay | Wallet, autorización y economía Web3 existentes. | Flujo existente |
| Play Web | Flujos y persistencia existentes. | Flujo existente |

Learn Web sirve en `/training` dentro del proyecto Learn. HOME y el router corresponden a `www.chesscito.com`, Learn a `learn.chesscito.com` y Play a `play.chesscito.com`. Lite se conserva para compatibilidad histórica.

Android y Web convencional usan el proyecto Learn `zqzgtkdwhoammgcdoysl` y los contratos existentes `read_android_backup`, `sync_android_backup` y `delete_android_account`. Web recupera el `player_id` canónico con el perfil, mejores estrellas, días Focus y primer gran logro. BONUS y las preferencias se conservan en el dispositivo. El nuevo caso de regresión comprueba que asociar a Google un invitado nuevo mantiene el `player_id` y el BONUS en ese navegador. La proyección compartida excluye BONUS y la economía Web3.

## Recuperación Git

La rama `feat/chesscito-shared-core` partió de `d5b56773fcc44545502d6612eed075a6814583c0`. Los commits de Work estaban en `.cache/phase-2.2/alignment/chesscito-phase-2.2.bundle`. Git verificó el bundle contra su base y los 50 archivos de su delta coincidieron byte por byte con el árbol local.

| Commit recuperado | Cambio |
| --- | --- |
| `b2b3196a88220b3fec5fb535df0ce2280359a5ac` | Acceso localizado a Daily Focus |
| `7ebe0a87eaecb2862bfd58a79f27ab8755ffbfa2` | Respaldo común Android y Web |
| `5b4f5bfd9f41894d7637fcf316c877713d46f475` | Conservación de registros locales del invitado al vincular Google |
| `b9528b25d2bcd57d08b8cf73f594fa7f92457d43` | Informe de alineación |
| `c7c444aad62658fd6686b1d26e4dc7219f44004f` | Evidencia del fixture de navegador |
| `1e589a3e5783f6a945e8bb35c99e2fe3e3b4bba1` | Regresión local del BONUS al vincular Google |

El respaldo previo a la consolidación está en `.cache/phase-2.2/recovery-fjdu1ti0/owner-tree.tar.gz`. Contiene el commit base, un parche binario, los archivos sin seguimiento y un manifiesto de 52 huellas. Pesa 55.021 bytes. Su SHA-256 es `432bd5f5341e5cbbb09a0e5d7adc99ea76ce087aa5386089f199451f8946645f`. Se restauraron y verificaron los 52 archivos en una recuperación aislada. Para repetirla, verificar el archivo con su sidecar SHA-256, partir del commit de `base.txt`, aplicar `tracked.patch`, copiar los archivos de `untracked/` y comprobar `sha256.txt`. Los informes locales de Phase 2.1.3 y 2.1.4 quedaron fuera del índice y dentro del respaldo.

## Almacenamiento y entorno

| Ruta autorizada y limpiada | Tamaño medido | Cómo se regenera |
| --- | ---: | --- |
| `.cache/phase-2.2/alignment/qa/apps/web/.next` | 1,35 GiB | Build Next de QA |
| `.cache/phase-2.2/alignment/fixture` | 58,77 MiB | Build Vite Web con variables de fixture |
| `.cache/phase-2.2/fixture-dist` | 54,49 MiB | Build Vite Web con variables de fixture |
| `.cache/chesscito-learn-android/native-build/gradle/caches` | 1,04 GiB | Gradle resuelve dependencias en su directorio aislado |
| `.cache/chesscito-learn-android/native-build/gradle/wrapper/dists` | 488,09 MiB | El wrapper descarga Gradle 8.14.3 |

Las rutas sumaban 2,98 GiB medidos. El espacio disponible pasó de 9,61 a 11,52 GiB tras la limpieza. El AAB aprobado, el bundle Git, el checkpoint, el respaldo y el log histórico de navegador conservaron sus huellas. Las cinco rutas estuvieron acotadas al repositorio y se comprobó que no contenían elementos protegidos antes de la limpieza.

Para una limpieza posterior, requieren autorización las salidas locales de Vite (`apps/web/android-dist`, 56,50 MiB y `apps/web/learn-web-dist`, 52,62 MiB), los intermedios Android (`apps/web/android/app/build/intermediates`, 229,03 MiB) y los originales de QA de fases previas. Entre estos últimos, `.cache/phase-2.1.4/next-preview-d5b56773` ocupa 75,84 MiB y requiere verificar su procedencia. La copia histórica Android tiene 27,20 MiB en `.cache/chesscito-learn-android/workspace/apps/web/node_modules` y se debe comprobar que ningún proceso la usa antes de limpiar. El `node_modules` activo ocupa 2,74 GiB y se necesita para compilar. La selección Java 21 usa Corretto en `/Library/Java/JavaVirtualMachines/amazon-corretto-21.jdk`. La segunda instalación Corretto 21.0.8 ocupa unos 335 MiB. Queda pendiente comprobar referencias de otros proyectos a esa instalación y a las demás versiones de Java.

Sharp fallaba en Node 22.23.2 ARM64 porque dos enlaces del almacén virtual pnpm apuntaban a paquetes ausentes. Se repusieron exclusivamente `@img/sharp-darwin-arm64@0.34.5` y `@img/sharp-libvips-darwin-arm64@1.2.4`. Se verificó el SHA-512 de cada tarball contra `pnpm-lock.yaml` antes de extraerlo en su ruta existente de `node_modules/.pnpm` y enlazar el paquete Sharp con su dependencia libvips. La prueba nativa de generación de PNG pasó y el lockfile conservó su contenido.

## Evidencia de QA

| Comprobación | Resultado |
| --- | --- |
| Regresión local con Node 22.23.2 y pnpm 8.10.0 | 115 pruebas en 18 suites, incluida la nueva prueba de BONUS, con Google y Supabase simulados. |
| Suites bloqueadas por Sharp | 36 pruebas aprobadas en las cuatro suites tras la reparación. |
| Historial de Work | 126 dirigidas aprobadas. La suite completa registró 9.561 aprobadas, 6 fallidas y 1 pendiente. Work reprodujo los seis fallos y las cuatro suites bloqueadas por Sharp en el baseline. La suite completa no se repitió después de reparar Sharp. |
| Chromium anterior con fixtures | Invitado, recarga, pistas progresivas, BONUS, PKCE, cierre de sesión, restauración con UUID canónico, eliminación y aislamiento. Journey Torre hasta completar el primer laberinto y retorno simulado de MiniPay a su entrada existente. Evidencia simulada conservada. |
| Build integrado | `pnpm run build` con el modo Learn y `CHESSCITO_LEARN_WEB_ENABLED=1` generó el bundle Vite, compiló Next, comprobó tipos y generó las 120 páginas estáticas. Se ejecutó desde una copia de fuentes versionadas sin credenciales. |
| HTTP local real | `/training`, entrada y ejercicios en español, Daily Focus, callback y JavaScript estático devolvieron 200. Una ruta desconocida devolvió 404. El callback sirvió la aplicación; la autenticación con Google está pendiente. |
| Android 1.0.3 (4) | Artefacto aprobado conservado. SHA-256 verificado `8a98558f693651253fe268c1c96d8fc3aadcadf1a0637c7000d11ea16ef8d687`. Smoke simulado anterior conservado. |

La evidencia local nueva quedó en `.cache/phase-2.2/acceptance-MyY7E5/`. La evidencia anterior se conserva bajo `.cache/phase-2.2/alignment/`. El espacio libre medido después del build fue 7,67 GiB. Para un nuevo AAB se exige medir de nuevo y cumplir los 10 GiB mínimos. Phase 2.2 utiliza el artefacto Android aprobado.

## Preview y release

1. Usar el proyecto existente `learn-chess/chesscito-learn`, ID `prj_s7BO914NONrXoK4hniM4ARlkncWG`, raíz `apps/web`, Next.js y Node remoto 24.x. Vercel CLI 65.2.0 confirmó el proyecto, Vercel Authentication habilitado y acceso a fuentes fuera de la raíz de la aplicación. El proyecto no tiene un override de build en el panel. `apps/web/vercel.json` ejecuta el build Web con Turbo. La vinculación de la raíz del repositorio es la de Learn. El enlace bajo `apps/web` corresponde a otro proyecto.
2. Aprovisionar únicamente Preview. El listado general y el de `feat/chesscito-shared-core` volvieron vacíos. Se requieren `NEXT_PUBLIC_CHESSCITO_MODE=learn`, `CHESSCITO_LEARN_WEB_ENABLED=1`, `CHESSCITO_WEB_SUPABASE_PROJECT_REF`, `CHESSCITO_WEB_SUPABASE_URL` y `CHESSCITO_WEB_SUPABASE_PUBLISHABLE_KEY` del Learn existente. Para probar H5 con Google configurar `CHESSCITO_WEB_H5_TEST_PUBLISHER`. El cargador activa el modo de prueba. Los secretos de servicio permanecen en el servidor.
3. Confirmar protección de Preview y acceso QA desde ambos dispositivos. Verificar en Google el redirect HTTPS de Supabase y en Supabase la lista de redirecciones para el origin de Preview y su callback bajo `/training/auth/callback/`. Confirmar Google, vinculación manual y acceso anónimo requeridos por el flujo. Preview puede compartir los datos persistentes de Learn, por lo que las operaciones de QA se limitan a cuentas dedicadas.
4. Confirmar el uso permitido y la cuota disponible en Hobby. Un Preview consume cuota de build, almacenamiento y tráfico, y la QA consume las cuotas de autenticación y base de datos de Supabase Learn. Mantener anuncios de prueba y verificar aprobación comercial, consentimiento, privacidad e inventario real antes de activar anuncios comerciales. [Plan Hobby de Vercel](https://vercel.com/docs/plans/hobby) · [Redirecciones de Supabase](https://supabase.com/docs/guides/auth/redirect-urls)
5. Consultar el registro privado y la [topología canónica](docs/ops/deployment-topology.md). Preparar una fuente de upload del commit consolidado sin archivos locales, credenciales, cachés ni artefactos. Solicitar autorización puntual para desplegar solo Preview. Comprobar el commit, el estado, la protección y el destino HTTPS. El release de producción sigue el procedimiento manual y parte de `main` una vez aprobada la fase.
6. Con dos cuentas QA, comprobar que Android y Web obtienen el mismo `auth.users.id` y `player_id`, recuperan progreso en ambos sentidos, aíslan cuentas bajo RLS y conservan resultados ante escrituras concurrentes. Verificar eliminación con una cuenta descartable, persistencia local, pistas progresivas, BONUS y Journey Torre completo. Verificar H5 de prueba con Google y MiniPay en dispositivo físico. En MiniPay comprobar rutas, redirecciones, autorización de pistas, saldo e idempotencia sin compras o consumos no autorizados.
7. Si QA exige otro AAB, comprobar primero espacio, disponibilidad del VersionCode y perfil Learn. Usar Node 22.23.2, Corretto 21 y el procedimiento aprobado con la Upload Key existente. Validar integridad, certificado y SHA-256 antes de aceptar el candidato.

El Preview requiere configuración y autorización. Google, Supabase, RLS, concurrencia, eliminación real y MiniPay físico permanecen pendientes. La rama recuperada es local y la validación realizada no desplegó ni ejecutó operaciones económicas.
