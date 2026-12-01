import { DAILY_TACTIC_PUZZLES, type DailyTacticData } from "@/lib/daily/daily-puzzles";

const copy: Record<string, readonly [string, string]> = {
  "dt-rook-1": ["Torre · Por la fila", "La torre avanza por las filas. Sigue una línea recta hasta la estrella."],
  "dt-rook-2": ["Torre · Por la columna", "La torre también avanza por columnas. Sube en línea recta."],
  "dt-rook-3": ["Torre · Dos esquinas", "Estas esquinas no comparten fila ni columna. Necesitas dos movimientos."],
  "dt-rook-4": ["Torre · Captura por la columna", "Sube por la columna a y captura la pieza en un movimiento."],
  "dt-rook-5": ["Torre · La esquina opuesta", "La torre no cruza en diagonal. Gira por a1 o h8."],
  "dt-bishop-1": ["Alfil · La diagonal larga", "El alfil permanece en un mismo color. Sigue la diagonal hasta la estrella."],
  "dt-bishop-2": ["Alfil · La otra diagonal", "Mismo color, otra diagonal. Ve de h1 a a8 en un movimiento."],
  "dt-bishop-3": ["Alfil · Un giro hacia el fondo", "a1 y g1 tienen el mismo color, pero no comparten diagonal. Gira por d4."],
  "dt-bishop-4": ["Alfil · Captura diagonal", "Desde c1, sube por la diagonal hacia la derecha y captura en g5."],
  "dt-knight-1": ["Caballo · La primera L", "Dos casillas hacia delante y una al lado. El caballo puede saltar otras piezas."],
  "dt-knight-2": ["Caballo · Salto desde la esquina", "Desde la esquina, el caballo alcanza dos casillas. Esta es una de ellas."],
  "dt-knight-3": ["Caballo · Dos saltos", "No llegas con una sola L. Une dos saltos: a1→b3→d4."],
  "dt-knight-4": ["Caballo · Tres saltos", "Planea tres saltos: a1→c2→e1→g2."],
  "dt-knight-5": ["Caballo · Captura en L", "Dos casillas hacia delante y una al lado. Captura en f5."],
  "dt-pawn-1": ["Peón · Un paso", "El peón avanza una casilla cada vez."],
  "dt-pawn-2": ["Peón · El paso doble", "Desde su fila inicial, el peón puede avanzar dos casillas."],
  "dt-pawn-3": ["Peón · Captura diagonal", "El peón captura una casilla en diagonal hacia delante."],
  "dt-pawn-4": ["Peón · Captura y avanza", "Primero captura en diagonal en b3; después avanza a b4. Dos movimientos."],
  "dt-pawn-5": ["Peón · Dos avances", "Desde la fila inicial, avanza dos casillas hasta c4 y luego una hasta c5."],
  "dt-queen-1": ["Dama · Por la diagonal", "La dama combina los movimientos de torre y alfil. Sigue esta diagonal."],
  "dt-queen-2": ["Dama · Por la columna", "Sube por la columna a. Aquí la dama se mueve como una torre."],
  "dt-queen-3": ["Dama · Llega en dos", "a1 y h5 no se conectan en un solo movimiento. Ve primero por la fila y luego por la columna."],
  "dt-queen-4": ["Dama · Por la primera fila", "Recorre la fila 1 en línea recta. Aquí la dama se mueve como una torre."],
  "dt-queen-5": ["Dama · Gira hacia un lado", "c5 no comparte fila, columna ni diagonal con d1. Empieza en diagonal hacia c2."],
  "dt-king-1": ["Rey · Rodea la roca", "e5 está bloqueada. Pasa en diagonal por f5 o d5 y luego sube."],
  "dt-king-2": ["Rey · Captura diagonal", "Dos pasos en diagonal hacia arriba y a la derecha. Captura en g6."],
  "dt-king-3": ["Rey · Escapa del muro", "e3 y d2 están bloqueadas. Rodea por f3 para llegar a e1."],
  "dt-king-4": ["Rey · La esquina cerrada", "b3 está bloqueada. Rodea por c3→b4→a4."],
  "dt-king-5": ["Rey · El pasillo estrecho", "Tres obstáculos cierran la columna d. Pasa por f6 o b6 y vuelve hacia el objetivo."],
  "dt-king-6": ["Rey · Rodea y captura", "d5 está bloqueada. Pasa por d4 o e5 y después captura en c6."],
  "dt-rook-6": ["Torre · La última fila", "Recorre la fila 8 de esquina a esquina en un movimiento recto."],
  "dt-rook-7": ["Torre · La L larga", "h1 y a7 no comparten fila ni columna. Gira por h7."],
  "dt-bishop-5": ["Alfil · La diagonal corta", "Tres casillas en diagonal hacia arriba y a la derecha. Llega en un movimiento."],
  "dt-bishop-6": ["Alfil · Diagonales paralelas", "b2 y h2 comparten color, pero no diagonal. Gira por e5."],
  "dt-knight-6": ["Caballo · Salto desde el centro", "Desde el centro: dos casillas hacia delante y una al lado. Una L."],
  "dt-knight-7": ["Caballo · Sal desde la esquina", "No llegas de h8 a e5 con una sola L. Prueba h8→g6→e5."],
  "dt-pawn-6": ["Peón · Avanza desde el centro", "El peón que ya salió de su fila inicial avanza una casilla cada vez."],
  "dt-pawn-7": ["Peón · Captura al lado", "El peón captura en diagonal: una casilla hacia delante y a la derecha."],
  "dt-queen-6": ["Dama · Diagonal desde el centro", "Recorre cuatro casillas en diagonal hacia arriba y a la derecha en un movimiento."],
  "dt-queen-7": ["Dama · Llega con un giro", "f3 no comparte fila, columna ni diagonal con e1. Ve en dos pasos: e1→e3→f3."],
};
const baseline = new Map(DAILY_TACTIC_PUZZLES.map(puzzle => [puzzle.id, puzzle]));

/** Presentation only; preserve authored overrides and all puzzle mechanics. */
export function localizedDailyCopy(puzzle: DailyTacticData, locale: string) {
  const translated = locale === "es" ? copy[puzzle.id] : undefined;
  const original = baseline.get(puzzle.id);
  return {
    name: translated && original?.name === puzzle.name ? translated[0] : puzzle.name,
    hint: translated && original?.hint === puzzle.hint ? translated[1] : puzzle.hint,
  };
}
