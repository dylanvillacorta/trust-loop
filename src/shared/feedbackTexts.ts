export interface FeedbackCatalog {
  cooperation: {
    high: string;
    medium: string;
    low: string;
  };
  trustWithCooperators: {
    high: string;
    low: string;
  };
  betrayalResponse: {
    none: string;
    mostlyCooperated: string;
    mostlyProtected: string;
    tied: string;
  };
  switcherAdjustment: {
    adapted: string;
    notAdapted: string;
  };
}

export const FEEDBACK_TEXTS: FeedbackCatalog = {
  cooperation: {
    high: 'Cooperaste en la mayoría de las rondas. Mira en la tabla con qué compañeros eso sumó puntos para ambos y con cuáles no fue correspondido.',
    medium: 'Alternaste entre cooperar y protegerte a lo largo de la partida. Mira en la tabla con qué compañeros te convino cada decisión.',
    low: 'Te protegiste en la mayoría de las rondas. Observa con qué compañeros cooperar habría sumado más puntos para ambos.',
  },
  trustWithCooperators: {
    high: 'Con {names}, que respondían a la cooperación, la sostuviste casi siempre: así el grupo sumó más puntos.',
    low: 'Con {names}, que respondían a la cooperación, te protegiste en varias rondas. Observa cuántos puntos grupales se dejaron de sumar en esos encuentros.',
  },
  betrayalResponse: {
    none: 'No hubo traiciones con respuesta en esta partida. Observa cómo tus decisiones iniciales influyeron en el desarrollo de cada encuentro.',
    mostlyCooperated: 'Después de una traición, volviste a cooperar {cooperated} de {total} veces. Observa con qué compañeros volver a cooperar ayudó a retomar puntos para ambos.',
    mostlyProtected: 'Después de una traición, volviste a cooperar {cooperated} de {total} veces y te protegiste las demás. Observa qué respuesta cambió la conducta de cada compañero.',
    tied: 'Después de una traición, volviste a cooperar {cooperated} de {total} veces y te protegiste en la otra mitad. Observa qué respuesta funcionó mejor con cada compañero.',
  },
  switcherAdjustment: {
    adapted: 'Con {name} cooperaste más en las primeras rondas y te protegiste más hacia el final: notaste que cambió a mitad del encuentro.',
    notAdapted: 'Con {name} mantuviste o aumentaste tu cooperación hacia el final del encuentro. Revisa sus decisiones ronda a ronda para notar en qué momento cambió.',
  },
};

export function interpolateFeedbackTemplate(
  template: string,
  vars: Record<string, string | number>,
): string {
  return template.replace(/\{(\w+)\}/g, (match, key: string) => {
    return Object.prototype.hasOwnProperty.call(vars, key) ? String(vars[key]) : match;
  });
}
