import type { OnboardingMessages } from "./en";

/**
 * Real ES copy for the onboarding slides. Typed against `OnboardingMessages`
 * so it can never silently drift out of shape from the EN source. Branded
 * product names (Season Pass, Chesscito PRO, PRO, Coach, Shields) stay in
 * English; everything else is natural Spanish. No em/en-dashes per the
 * anti-AI-prose rule.
 *
 * ⚠️ Pendiente de revisión del founder en device (2026-07-29). Dos puntos
 * concretos: `slide1.welcomeTo` se eligió corto por espacio, sobre el
 * wordmark, y `slide4.support` es la línea más larga de las cuatro.
 */
const messages: OnboardingMessages = {
  products: {
    metaTitle: "Chesscito | App, libro para colorear y juegos",
    metaDescription: "La app, el libro para colorear y los juegos web de Chesscito, en un solo lugar.",
    tagline: "Todo Chesscito, en un solo lugar.",
    homeLabel: "Ir a la portada de Chesscito",
    seeBack: "Ver contraportada",
    seeFront: "Ver portada",
    backAlt: "Contraportada de {title}",
  },
  onboarding: {
    tagline: "Tu próxima jugada empieza aquí.",
    progress: "{current} de {total}",
    nav: {
      previous: "Diapositiva anterior",
      next: "Diapositiva siguiente",
      regionLabel: "Diapositivas de bienvenida",
    },
    language: {
      label: "Idioma",
      switchTo: "Cambiar a {name}",
    },
    slide1: {
      welcomeTo: "Bienvenido a",
      titleAlt: "Chesscito",
      support: "Entrena tu mente.\nConstruye tu enfoque diario.",
      cta: "SIGUIENTE",
    },
    slide2: {
      // El arte dice APRENDE, no LEARN.
      titleAlt: "Aprende",
      support: "Construye tu enfoque,\nun día a la vez.",
      // El precio salió de esta línea: ahora vive en su propio chip, el mismo
      // que usa el CTA del Hub.
      passLabel: "Season Pass de 21 días",
      passBenefits:
        "Entrenamiento diario · Recompensas por progreso · 3 Shields de bienvenida",
      passPrice: "$0.99",
      cta: "SIGUIENTE",
    },
    slide3: {
      // El arte dice JUEGA.
      titleAlt: "Juega",
      support: "Juega partidas completas.\nAprende de cada jugada.",
      // El precio salió del título y subió al badge de la esquina; la duración
      // se queda, porque es un término del plan y no su precio.
      proTitle: "PRO · 30 días",
      proBenefits: "Play completo · Coach ilimitado · Temas premium",
      proPrice: "$1.99",
      cta: "SIGUIENTE",
    },
    slide4: {
      // El arte dice ELIGE TU CAMINO.
      titleAlt: "Elige tu camino",
      support: "Empieza con entrenamiento o salta a una partida.",
      learnLabel: "Aprender",
      playLabel: "Jugar",
      openingLearn: "Abriendo Entrenar…",
      openingPlay: "Abriendo Jugar…",
      lastUsed: "Última vez",
      switchNote: "Puedes cambiar cuando quieras.",
    },
    legal: {
      privacy: "Privacidad",
      terms: "Términos",
      support: "Soporte",
    },
  },
};

export default messages;
