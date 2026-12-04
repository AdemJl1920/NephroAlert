// Icones.jsx : les petites icônes de l'interface (style « trait », 24 × 24).
// Une seule fonction : <Icone nom="maison" />. La couleur suit le texte autour (currentColor).
// Pour ajouter une icône : ajouter une ligne dans TRACES avec ses chemins SVG.

const TRACES = {
  oeil: <><path d="M2 12s3.6-7 10-7 10 7 10 7-3.6 7-10 7S2 12 2 12z" /><circle cx="12" cy="12" r="3" /></>,
  oeilBarre: <><path d="M10.6 5.1A10.6 10.6 0 0 1 12 5c6.4 0 10 7 10 7a17.6 17.6 0 0 1-2.6 3.5M6.6 6.6C3.8 8.4 2 12 2 12s3.6 7 10 7a10 10 0 0 0 5.4-1.6" /><path d="M9.9 9.9a3 3 0 0 0 4.2 4.2" /><path d="M3 3l18 18" /></>,
  maison: <path d="M3 10.5 12 3l9 7.5V20a1 1 0 0 1-1 1h-5v-6H9v6H4a1 1 0 0 1-1-1z" />,
  patients: <><circle cx="9" cy="8" r="4" /><path d="M3 20c0-3.3 2.7-6 6-6s6 2.7 6 6" /><path d="M16 4a4 4 0 0 1 0 8" /><path d="M21 20c0-2.6-1.6-4.8-4-5.6" /></>,
  cloche: <><path d="M6 8a6 6 0 1 1 12 0c0 7 3 9 3 9H3s3-2 3-9" /><path d="M10 21h4" /></>,
  journal: <><rect x="4" y="3" width="16" height="18" rx="2" /><path d="M8 8h8M8 12h8M8 16h5" /></>,
  envoyer: <path d="M4 12 20 4l-6 16-3-7z" />,
  importer: <path d="M12 15V4M7 9l5-5 5 5M4 20h16" />,
  graphique: <path d="M4 20V10M10 20V4M16 20v-7M2 20h20" />,
  regles: <><path d="M12 3v18M5 7h14" /><path d="M5 7l-3 7a4 4 0 0 0 6 0zM19 7l-3 7a4 4 0 0 0 6 0z" /></>,
  base: <><ellipse cx="12" cy="6" rx="8" ry="3" /><path d="M4 6v12c0 1.7 3.6 3 8 3s8-1.3 8-3V6" /><path d="M4 12c0 1.7 3.6 3 8 3s8-1.3 8-3" /></>,
  globe: <><circle cx="12" cy="12" r="9" /><path d="M3 12h18M12 3a14 14 0 0 1 0 18M12 3a14 14 0 0 0 0 18" /></>,
  activite: <path d="M3 12h4l3-8 4 16 3-8h4" />,
  message: <path d="M4 5h16v11H8l-4 4z" />,
  utilisateur: <><circle cx="12" cy="8" r="4" /><path d="M4 21c0-4 4-7 8-7s8 3 8 7" /></>,
  recherche: <><circle cx="11" cy="11" r="7" /><path d="m20 20-4-4" /></>,
  alerte: <><path d="M12 3 2 20h20z" /><path d="M12 10v4M12 17h.01" /></>,
  coche: <path d="m5 12 5 5 9-10" />,
  horloge: <><circle cx="12" cy="12" r="9" /><path d="M12 7v5l3 2" /></>,
  calendrier: <><rect x="3" y="5" width="18" height="16" rx="2" /><path d="M3 10h18M8 3v4M16 3v4" /></>,
  goutte: <path d="M12 3s6 6.5 6 11a6 6 0 0 1-12 0c0-4.5 6-11 6-11z" />,
  coeur: <path d="M12 20s-7-4.5-7-10a4 4 0 0 1 7-2.6A4 4 0 0 1 19 10c0 5.5-7 10-7 10z" />,
  gauche: <path d="m15 6-6 6 6 6" />,
  droite: <path d="m9 6 6 6-6 6" />,
  sortie: <path d="M15 4h4a1 1 0 0 1 1 1v14a1 1 0 0 1-1 1h-4M10 16l-4-4 4-4M6 12h10" />,
  telephone: <><rect x="7" y="2" width="10" height="20" rx="2" /><path d="M11 18h2" /></>,
  pilule: <><rect x="3" y="9" width="18" height="7" rx="3.5" transform="rotate(-45 12 12.5)" /><path d="m9.5 10 5 5" /></>,
  balance: <><rect x="4" y="4" width="16" height="16" rx="4" /><path d="M9 9.5a4 4 0 0 1 6 0M12 9.5l1-1.5" /></>,
  bouclier: <path d="M12 3 4 6v6c0 5 3.5 8 8 9 4.5-1 8-4 8-9V6z" />,
};

export function Icone({ nom, taille = 20 }) {
  return (
    <svg className="icone" width={taille} height={taille} viewBox="0 0 24 24" fill="none" stroke="currentColor"
      strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      {TRACES[nom]}
    </svg>
  );
}
