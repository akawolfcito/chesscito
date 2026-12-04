# Chesscito Phase 2.2 — Recuperación local y aceptación de release

**Implementación y validación local aceptadas. Variables y preflight de Preview verificados. Despliegue pendiente de confirmar cuota.**

## Preflight remoto inicial de Preview

| Comprobación | Resultado |
| --- | --- |
| Fuente | `feat/chesscito-shared-core` en `18dd3d330a645d77defe42368ec6cdf279baf864`. Vercel enumeró 2.731 entradas de carga y 59.874.722 bytes, por debajo del límite de Hobby de 100 MB. El paquete excluye archivos de entorno local, artefactos Android y dos fixtures con cadenas de conexión de ejemplo. Manifiesto verificado por SHA-256 `a6254a372aaff50e0e9ac80e3b2a3a571883d6b3799106e605ab940431b6a4f0`. |
| Destino | `learn-chess/chesscito-learn`, ID `prj_s7BO914NONrXoK4hniM4ARlkncWG`, raíz `apps/web`, Node remoto 24.x. El equipo está activo y la protección Vercel Authentication cubre los Preview generados. |
| Cuota | Hobby confirmado, sin bloqueo de equipo y con 0 despliegues en las últimas 24 horas. La CLI devolvió que el uso de facturación no estaba disponible y la sesión no pudo abrir el panel web. Pendiente confirmar capacidad restante de Build Execution y Deployment Storage antes de subir la fuente. Hobby restringe el uso a proyectos personales no comerciales. [Plan Hobby](https://vercel.com/docs/plans/hobby) · [Límites](https://vercel.com/docs/limits) |
| Despliegue | Simulación con `--dry` completada. URL exacta y commit desplegado pendientes. Las variables se aplicarán al Preview autorizado y los valores de producción se mantendrán intactos. |
| Supabase Learn | La clave publicable del AAB aprobado funcionó con la API de Learn. La configuración pública confirma Google habilitado, acceso anónimo habilitado y signup abierto. La API administrativa devolvió HTTP 401, por lo que quedan por verificar la vinculación manual, el signup guard y la lista de redirects. |
| Google OAuth | Supabase respondió 302 hacia Google y envió `https://zqzgtkdwhoammgcdoysl.supabase.co/auth/v1/callback` como redirect de proveedor. El redirect de aplicación será `https://<host-exacto-del-preview>/training/auth/callback/<nonce>`. Confirmar el host asignado y comprobar la lista de redirects antes de hacer login. |
| QA con cuentas dedicadas | Pendiente ejecutar en el Preview. Incluye invitado, recarga, login, logout y asociación, coincidencia de IDs y sincronización bidireccional Android/Web, aislamiento, RLS, concurrencia, eliminación descartable, Journey Torre completo, pistas progresivas y BONUS local. |
| MiniPay físico | ADB no detectó un dispositivo conectado. Pendiente el TECNO BG6. Si Vercel Authentication bloquea el WebView, evaluar un enlace compartible limitado al Preview y entregado por un canal privado, o el acceso del propietario si el WebView lo admite. La protección del proyecto se mantiene activa. [Acceso protegido a Preview](https://vercel.com/docs/deployment-protection/methods-to-bypass-deployment-protection) |
| H5 | El código fuerza el modo de prueba. El AAB y los perfiles locales examinados no aportaron un publisher H5 de prueba autorizado. Pendientes la configuración y la verificación con Google. La activación comercial requiere aprobación, consentimiento, privacidad e inventario. [Modo de prueba de Google H5](https://developers.google.com/ad-placement/docs/test) |

Las 126 pruebas dirigidas fueron la ejecución histórica de Work. La aceptación local posterior registró 115 pruebas dirigidas y 36 en las cuatro suites recuperadas de Sharp. Las cifras de Work se conservan como evidencia histórica y no se suman a la validación posterior. El volumen reportó 8,0 GiB disponibles al iniciar este preflight, por debajo del mínimo de 10 GiB para un AAB nuevo. Se conserva Android 1.0.3 (4).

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
5. Consultar el registro privado y la [topología canónica](docs/ops/deployment-topology.md). Usar la fuente aislada del commit consolidado sin archivos locales, credenciales, cachés ni artefactos. El propietario autorizó desplegar solo Preview en el proyecto Learn. Tras confirmar la cuota, comprobar el commit, el estado, la protección y el destino HTTPS. El release de producción sigue el procedimiento manual y parte de `main` una vez aprobada la fase.
6. Con dos cuentas QA, comprobar que Android y Web obtienen el mismo `auth.users.id` y `player_id`, recuperan progreso en ambos sentidos, aíslan cuentas bajo RLS y conservan resultados ante escrituras concurrentes. Verificar eliminación con una cuenta descartable, persistencia local, pistas progresivas, BONUS y Journey Torre completo. Verificar H5 de prueba con Google y MiniPay en dispositivo físico. En MiniPay comprobar rutas, redirecciones, autorización de pistas, saldo e idempotencia sin compras o consumos no autorizados.
7. Si QA exige otro AAB, comprobar primero espacio, disponibilidad del VersionCode y perfil Learn. Usar Node 22.23.2, Corretto 21 y el procedimiento aprobado con la Upload Key existente. Validar integridad, certificado y SHA-256 antes de aceptar el candidato.

El Preview está autorizado y requiere confirmar cuota y completar su configuración. La comprobación remota de Google y Supabase es parcial. RLS, concurrencia, eliminación real y MiniPay físico esperan QA. Este preflight no desplegó ni ejecutó operaciones económicas.

## Higiene de entorno y recuperación de Preview

La consulta inicial de Learn encontró **36 nombres configurados en Production, 0 en Preview y 0 en Development**. Se aplicaron **cinco asignaciones exclusivamente para Preview**, cuatro nombres nuevos y una asignación separada de `NEXT_PUBLIC_CHESSCITO_MODE`. El resultado es **40 nombres distintos y 41 asignaciones**. Los 36 registros de Production conservaron su identidad y fecha de modificación. No se encontraron variables remotas de Learn sin referencias verificables. Los controles de Founder, Inbox, PRO, Coach IA, créditos y ventas siguen bajo sus controles existentes.

El build fallido registró carga de `apps/web/.env` y abortó durante la recolección de `/[locale]/[...slug]`. El perfil local de Web contiene `NEXT_PUBLIC_APP_URL=X`. El layout usa esa variable directamente al crear `metadataBase` con `new URL()`. Como el marcador tiene contenido, evita el fallback y produce `ERR_INVALID_URL`. La configuración efectiva de Production devuelve una URL HTTP(S) válida para ese nombre. El marcador activo en Production es `NEXT_PUBLIC_LITE_PROGRESS_VERSION`. El código lo admite como sufijo del almacenamiento existente, por lo que su retiro o cambio puede ocultar progreso a jugadores anteriores.

El wrapper de build en Vercel rechaza dotenv locales en la raíz y en `apps/web`. Next también valida `NEXT_PUBLIC_APP_URL` después de cargar su entorno, con un diagnóstico que muestra solo el nombre de la variable. El preflight y Vite comparten la validación del proyecto Learn, la URL HTTPS, el tipo de clave y el publisher H5 opcional. Turbo pasa estas variables al build y registra sus cambios para el caché. La secuencia Learn ejecuta Vite primero y Next después. Play conserva su build Next.

### Inventario de los 36 nombres existentes

«Fuera de Preview» se refiere al Preview de Learn Web convencional. Los consumidores de Web3, Landing y Android conservan sus propios perfiles.

| Variable | Consumidores | Motivo de existencia | Decisión | Impacto |
| --- | --- | --- | --- | --- |
| `CELO_RPC_URL` | Clientes Celo de servidor, Hardhat, scripts de seed y atribución | RPC para lecturas e infraestructura Web3 | Operativa y de servidor. Fuera de Preview. | No introduce el proveedor de Production ni su cuota. |
| `CLAIM_IP_HASH_SALT` | Welcome Pack y su persistencia | Seudonimización de IP y control de abuso | Sensible. Conservar. | Evita romper controles de canje. |
| `CONTENT_STAGE` | Catálogo, Exercises y verificación de contenido | Selecciona etapa del catálogo | Operativa. Usar el valor por defecto en Preview. | Conserva la selección existente por entorno. |
| `FOCUS_DAYS_LEDGER_ENABLED` | API Focus Day y estado Season Pass | Controla escrituras y lecturas del ledger histórico | Operativa. Conservar y no copiar. | Protege datos y entitlements históricos. |
| `LOG_SALT` | Logging, rate limit, guardado de puntuaciones y operaciones | Seudonimización de identificadores | Sensible. Conservar. | Evita ruptura de observabilidad y correlación. |
| `NEXT_PUBLIC_APP_URL` | Layout de Next, sitemap, Landing, scripts y guards de origen | URL canónica del producto | Opcional para Preview. Solo usar una URL válida elegida para el destino. | Omitir permite el fallback. El marcador dotenv provocaba el fallo. |
| `NEXT_PUBLIC_ATTEMPT_LANE_ENABLED` | Feature flags y Vite Android | Kill switch del canal de intentos | Operativa. Conservar el default en Preview Learn. | No afecta colas existentes ni su drenado. |
| `NEXT_PUBLIC_CELO_ATTRIBUTION_TAG` | Pagos Web3 y verificación de atribución | Identifica transacciones para atribución | Configuración pública de Web3. Fuera de Preview. | No activa integración ni atribución económica en Learn. |
| `NEXT_PUBLIC_CHAIN_ID` | Contratos, wallet, challenge firmado y scripts | Selecciona la red Celo | Necesaria para perfiles Web3. Fuera de Preview. | Conserva la separación de canales. |
| `NEXT_PUBLIC_CHESSCITO_MODE` | Layout, middleware, rutas, Vite indirecto, Turbo y scripts QA | Selecciona producto Web | Flag selector consolidado. Preview `learn`. | Mantiene Learn separado de Play y Full. |
| `NEXT_PUBLIC_CHESSCITO_SESSION_LIMIT` | Cuota diaria de ejercicios | Controla cupos y UX de sesiones | Operativa. Conservar. | No altera el acceso ni los cupos existentes. |
| `NEXT_PUBLIC_ENABLE_EXERCISE_ROTATION` | Motor de rotación de ejercicios | Permite rollout independiente de la rotación | Operativa. Conservar. | No cambia la asignación de ejercicios. |
| `NEXT_PUBLIC_I18N_ES_READY` | Middleware y traducciones de la superficie Next | Controla exposición de español durante rollout | Operativa. Conservar. | `/training` usa las rutas del adaptador Learn. |
| `NEXT_PUBLIC_LITE_PROGRESS_VERSION` | Claves locales de progreso, Focus y minijuegos | Aísla namespaces de almacenamiento | Compatibilidad. Marcar el placeholder efectivo y conservar hasta un plan de migración. | Cambiarlo puede ocultar progreso aunque la cadena sea válida. |
| `NEXT_PUBLIC_ONBOARDING_FIRST_ACTIVITY_PCT` | Learn Hub y experimento de onboarding | Distribuye cohortes y permite revertir rollout | Operativa. Conservar. | No reasigna usuarios ni reactiva el experimento. |
| `NEXT_PUBLIC_PREVIEW_URL` | Guards de origen, demo signing, PRO, juegos y QA | Origen adicional para operaciones autorizadas | Operativa de seguridad. No copiar desde Production. | Evita ampliar orígenes de confianza. |
| `NEXT_PUBLIC_PRIVY_ENABLED` | Límite de wallet, sesión y proveedor Web | Selecciona la integración de wallet Web | Operativa. Fuera de Preview Learn. | Android y MiniPay conservan sus identidades. |
| `NEXT_PUBLIC_STREAK_NUDGE_ENABLED` | Feature flags de progreso | Kill switch del estímulo de racha | Operativa. Conservar. | Protege comportamiento y datos de la racha. |
| `NEXT_PUBLIC_SUPPORT_EMAIL` | Editorial Web, Landing y build Vinext | Configuración pública de contacto | Opcional. Puede replicarse selectivamente. | Cambia solo el destino de soporte. |
| `NEXT_PUBLIC_TELEMETRY_ENABLED` | Cliente de telemetría y Vite Android | Controla emisión de telemetría | Operativa. No copiar desde Production. | QA evita mezclarse con métricas de clientes. |
| `NEXT_PUBLIC_WEEKLY_LEADERS_ENABLED` | Feature flags, API Leaderboard y CSS | Rollout de clasificación semanal | Operativa. Conservar. | Evita cambiar la vista y tráfico del Leaderboard. |
| `PEONES_SPEND_REQUIRE_SESSION` | Guard de sesión en consumos | Exige sesión en operaciones de Peones | Guard operativo. Conservar. | No se relaja autorización económica. |
| `SUPABASE_SERVICE_ROLE_KEY` | Web, Landing, operaciones, scripts y backend | Acceso privilegiado al backend histórico | Sensible y server-only. No copiar. | Protege la separación entre respaldo Learn y backend Web3. |
| `SUPABASE_URL` | Backend Web, Landing, scripts y validación Vite | Origen del backend histórico | Server-only. No copiar. | Learn usa exclusivamente su origen publicable separado. |
| `TELEMETRY_ACCOUNT_SECRET` | Analítica de cuenta y operaciones de seudonimización | Deriva identificadores opacos | Sensible. Conservar. | Evita romper continuidad y privacidad. |
| `UPSTASH_REDIS_REST_TOKEN` | `Redis.fromEnv()`, Landing y scripts de operaciones | Autoriza el Redis de Production | Sensible. No copiar. | Previene acceso al Redis compartido. |
| `UPSTASH_REDIS_REST_URL` | `Redis.fromEnv()`, Landing y scripts de operaciones | Selecciona endpoint Redis | Necesaria junto al token en esos flujos. No copiar. | Evita tráfico de QA a infraestructura histórica. |
| `CHESSCITO_TREASURY_ADDRESS` | Validación de pagos, canary, Hardhat y smoke de rail | Receptor autoritativo de pagos de servidor | Operativa económica. Conservar. | Mantiene fail-closed de verificación. |
| `NEXT_PUBLIC_CHESSCITO_TREASURY_ADDRESS` | Configuración del rail cliente y smoke de pagos | Receptor público de la interfaz de pagos | Par deliberado de la variable anterior. No consolidar. | Separa información cliente y verificación de servidor. |
| `DRAGON` | Firmador demo mediante lookup dinámico y scripts de cifrado | Material de firma del servidor | Sensible. Conservar y no copiar. | Impide emitir firmas desde Preview. |
| `TORRE_PRINCESA` | Firmador demo mediante lookup dinámico y scripts de cifrado | Material de firma del servidor | Sensible. Conservar y no copiar. | Impide emitir firmas desde Preview. |
| `NEXT_PUBLIC_BADGES_ADDRESS` | Contratos, chains y firmador | Dirección pública del contrato de insignias | Necesaria en su perfil Web3. No copiar. | Respeta la configuración de premios existente. |
| `NEXT_PUBLIC_SCOREBOARD_ADDRESS` | Contratos, chains, firmador, sincronización y seed | Dirección pública de Scoreboard | Necesaria en su perfil Web3. No copiar. | No vincula entrenamiento convencional con el ledger. |
| `NEXT_PUBLIC_USDC_ADDRESS` | Configuración de cadenas | Dirección pública del token | Configuración Web3. No copiar. | Preserva el rail existente. |
| `NEXT_PUBLIC_VICTORY_NFT_ADDRESS` | Chains, Victory, Open Graph, contratos y seed | Dirección pública de Victory NFT | Necesaria en su perfil Web3. No copiar. | No activa emisión de NFTs para Learn. |
| `NEXT_PUBLIC_PRIVY_APP_ID` | Proveedor de wallet Web | ID público de la aplicación Privy | Necesaria solo con Privy habilitado. No copiar. | El Preview convencional mantiene Google sin wallet. |

### Simplificación propuesta para una intervención posterior

| Variable | Consumidores | Motivo de existencia | Decisión | Impacto |
| --- | --- | --- | --- | --- |
| `NEXT_PUBLIC_USE_EXTRACTED_COACH_HOOKS` | Comentario histórico del hook y referencias de desarrollo | Rollout de una extracción ya incorporada | Retirar referencias obsoletas tras aprobación agrupada. | Sin cambio de comportamiento. `COACH_AI_ENABLED` y el guard de Arena conservan la hibernación. |
| `NEXT_PUBLIC_USE_EXTRACTED_MINT_HOOK` | Comentario histórico del hook y referencias de desarrollo | Migración de un hook ya incorporado | Retirar referencias obsoletas tras aprobación agrupada. | Sin cambio a mint, contratos o autorización. |
| `NEXT_PUBLIC_CHESSCITO_LITE_MODE` | Selector histórico de Web, tests y plantilla | Alias anterior al selector de producto | Consolidar en `NEXT_PUBLIC_CHESSCITO_MODE` después de verificar compatibilidad y perfiles de Play/MiniPay. | Requiere mantener acceso de despliegues históricos que dependan del fallback. |

El propietario aprobó esta simplificación para una intervención posterior y un commit independiente. Antes de retirar las referencias, comprobar que los hooks extraídos son las implementaciones definitivas. Antes de consolidar el selector, verificar Learn, Play, MiniPay y los perfiles históricos, incluido `lite.chesscito.com`. Mantener los controles de hibernación, seguridad y economía. Las tres variables están fuera del inventario remoto de Learn. Cualquier eliminación remota requiere autorización propia. Esta limpieza queda fuera del camino crítico de Preview.

El selector de producto, el gate de activación `CHESSCITO_LEARN_WEB_ENABLED`, su valor derivado `NEXT_PUBLIC_CHESSCITO_LEARN_WEB_ENABLED` y el runtime interno de Vite tienen consumidores distintos. Se conservan los flags de Google OAuth, Restore y AdMob de Android, y H5 de Web.

### Configuración mínima efectiva y verificación

| Variable Preview | Consumidores | Motivo y decisión | Impacto |
| --- | --- | --- | --- |
| `NEXT_PUBLIC_CHESSCITO_MODE` | Next, Turbo y selector | `learn`, asignación exclusiva de Preview | Selecciona Learn. |
| `CHESSCITO_LEARN_WEB_ENABLED` | Wrapper, Next y Turbo | `1`, nueva | Activa el bundle Vite y los rewrites bajo `/training`. |
| `CHESSCITO_WEB_SUPABASE_PROJECT_REF` | Vite, preflight y Turbo | `zqzgtkdwhoammgcdoysl`, nueva | Fija el proyecto Android existente. |
| `CHESSCITO_WEB_SUPABASE_URL` | Vite, cuenta Web y Turbo | `https://zqzgtkdwhoammgcdoysl.supabase.co`, nueva | Autoriza el origen HTTPS de Learn. |
| `CHESSCITO_WEB_SUPABASE_PUBLISHABLE_KEY` | Vite, cliente Supabase Learn, preflight y Turbo | Nueva. Recuperada del AAB aprobado y verificada en memoria. | Usa la clave publicable, con autorización de usuarios y RLS en Supabase. |
| `CHESSCITO_WEB_H5_TEST_PUBLISHER` | Vite, CSP y cargador H5 | Diferida hasta disponer de un publisher autorizado. | Sin entrega H5 en este Preview. Se conserva el modo de prueba. |

La ejecución con el entorno real de Preview confirmó los cinco valores, la coincidencia con el AAB, el envío de variables por Turbo y la configuración integrada de Vite y Next. Se probaron seis casos del wrapper con un sustituto de pnpm, incluidos orden Vite → Next, Play solo Next, URL inválida, clave ausente, origen Learn incorrecto y rechazo de dotenv. La simulación del paquete actualizado enumeró 2.732 entradas y 59.877.386 bytes, sin dotenv, artefactos Android ni firmas de credenciales en el manifiesto. Su SHA-256 es `00a251c7d4fe974a5d3f99c2a6f380e74560c318845a3065379062a9ea27f341`. El build completo histórico permanece como evidencia del commit aceptado. Los cambios de preflight de esta revisión están en el árbol local. Quedan pendientes la cuota, el nuevo Preview y la QA real.
