# Chesscito Learn 2.2 y 2.2.1

## Preview

- [Learn Web](https://chesscito-learn-pd4254j5h-learn-chess.vercel.app/training)
- [Entrada de Learn para MiniPay](https://chesscito-learn-pd4254j5h-learn-chess.vercel.app/)
- Vercel confirmó `READY` para `03a5aa13befae9e528c92c2dc352cab75183c66d`. Las rutas principal, Web EN y Stage Web ES respondieron HTTP 200.
- Vercel vincula dos Preview históricos al SHA `a6c547dbdfbcdf440c75f51931ff8c625d9e45a7`.
- La pantalla de entrada Learn/Play pertenece al proyecto Landing. Su cambio forma parte del mismo commit y sus regresiones se probaron localmente.

## Economía y currículo

La prueba del propietario acreditó 5 Peones por USD 0,05 en USDT y consumió 5 para proteger la racha. La prueba en PostgreSQL local verificó un solo débito de 1 Peón ante solicitudes concurrentes del mismo intento. MiniPay simulado validó las tres ayudas, su repetición y el saldo resultante en ES/EN a 320, 360 y 390 px. La correlación del recibo histórico sigue pendiente.

El navegador ejecutó los diez ejercicios de Torre en la ruta Next de Learn, incluidos los puestos 6, 7 y 8, y llegó al menú de continuación. La compilación compartida que utiliza Android completó los ocho ejercicios fundamentales y conservó dos BONUS separados con su mecanismo de desbloqueo. Los días de Focus, Daily y las ventanas de minijuegos tienen sus propias reglas de acceso.

## Regresiones y capturas

- Web: 1.668 pruebas aprobadas y una marcada `todo` en 150 suites. TypeScript aprobado.
- Web publicado: HUB, Stage y Daily renderizaron en Chromium en ES/EN a 360 y 390 px, con navegación de invitado y escrituras remotas bloqueadas.
- La prueba del paquete Web local alcanzó HUB y Stage y agotó su espera en Daily. Daily se verificó en el Preview publicado.
- Landing: 365 pruebas aprobadas y tres omitidas. TypeScript aprobado.
- Android empaquetado: Chromium sin red externa validó navegación, persistencia, perfil local, rutas EN/ES y fallo seguro de anuncios no disponibles.
- TECNO BG6: Learn QA `1.0.3-qa` se actualizó sobre la instalación existente con los assets de `03a5aa13`. Se verificaron la firma, el hash del APK instalado y la apertura del HUB actualizado.
- PostgreSQL local: fusión de mejores estrellas, aislamiento RLS y eliminación acotada a una identidad sintética.
- HUB [antes](learn-hub-before.png) y [después](learn-hub-after.png).
- Stage [antes](learn-stage-before.png) y [después](learn-stage-after.png).
- Capturas de Chromium a 390 × 844 de la interfaz compartida con Android, con un perfil invitado creado para la prueba.

## Backlog de aceptación real

- [ ] Usar la misma cuenta Google QA en Web Preview y en el TECNO BG6. Verificar vinculación de invitado, identidad de jugador, recuperación y sincronización en ambos sentidos.
- [ ] Con una segunda cuenta QA, verificar aislamiento y cierre de sesión. Completar la eliminación real con una cuenta descartable.
- [ ] Correlacionar una autorización de pista aprobada por el propietario en MiniPay con el débito y el saldo visibles en el dispositivo.
- [ ] Verificar recompensa H5 en modo prueba con un publisher autorizado. Esta dependencia externa queda fuera del camino crítico del siguiente ciclo.

## Commits

- `077b454e` · Estabilización de partidas y packs de pistas.
- `03a5aa13` · Home, HUB, Stage y Share.
