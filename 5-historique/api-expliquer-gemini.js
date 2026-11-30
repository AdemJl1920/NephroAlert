// api/expliquer.js : fonction serveur Vercel (elle tourne chez Vercel, jamais dans le navigateur).
// Rôle : recevoir un dossier ANONYME, demander à Gemini une explication pour le médecin, la renvoyer.
// Pourquoi côté serveur : la clé GEMINI_API_KEY reste secrète (variable d'environnement Vercel).

// Plusieurs noms de modèles : si Google en retire un, on essaie le suivant
const MODELES = [process.env.GEMINI_MODEL, 'gemini-flash-latest', 'gemini-2.5-flash', 'gemini-flash-lite-latest'].filter(Boolean);
// Erreurs passagères (modèle surchargé, quota par minute) : on réessaie ou on passe au modèle suivant
const PASSAGERES = [404, 429, 500, 503];
const pause = ms => new Promise(r => setTimeout(r, ms));

export default async function handler(req, res) {
  if (req.method !== 'POST') return res.status(405).json({ erreur: 'Méthode non autorisée' });
  if (!process.env.GEMINI_API_KEY) return res.status(500).json({ erreur: 'Clé GEMINI_API_KEY absente sur Vercel' });

  // 1. Seul un utilisateur connecté à NéphroAlert peut appeler l'IA (sinon n'importe qui viderait le quota)
  const jeton = (req.headers.authorization || '').replace('Bearer ', '');
  const verif = await fetch(`${process.env.VITE_SUPABASE_URL}/auth/v1/user`, {
    headers: { apikey: process.env.VITE_SUPABASE_KEY, Authorization: `Bearer ${jeton}` },
  });
  if (!verif.ok) return res.status(401).json({ erreur: 'Connexion requise' });

  // 2. La consigne donnée à Gemini : rôle, limites, format
  const dossier = req.body?.dossier;
  if (!dossier) return res.status(400).json({ erreur: 'Dossier manquant' });
  const mode = req.body?.mode === 'courrier' ? 'courrier' : 'synthese';
  const donnees = `Voici le dossier ANONYME d'un patient (JSON) : terrain, bilans rénaux, stade KDIGO, tension en auto-mesure,
risque de MRC calculé par un modèle de régression logistique, risque de dialyse (KFRE) si la MRC est installée,
traitements, et alertes déclenchées par des règles KDIGO.
${JSON.stringify(dossier, null, 2)}`;

  const consignes = {
    // Synthèse affichée dans la fiche : courte, pour aider le médecin à lire le dossier
    synthese: `Tu es un assistant d'aide à la décision en néphrologie préventive, pour un médecin généraliste.
${donnees}

Rédige en français, en 150 mots maximum, trois parties courtes :
1. "Ce que montrent les données" : l'évolution du DFG et du RAC, la tension, en chiffres.
2. "Pourquoi ce niveau de risque" : relie le risque et les alertes aux valeurs du dossier.
3. "Points à discuter" : 2 ou 3 pistes de prise en charge à envisager selon KDIGO (formulées comme des questions).
Règles : texte brut sans Markdown (pas d'astérisques), n'invente aucune valeur absente du dossier,
n'exagère pas une valeur sous son seuil, ne pose pas de diagnostic définitif,
termine par la phrase "La décision appartient au médecin."`,

    // Courrier d'adressage : le médecin le relit, ajoute les noms, puis l'imprime
    courrier: `Tu aides un médecin généraliste à rédiger une lettre d'adressage à un néphrologue.
${donnees}

Rédige en français, en 250 mots maximum, une lettre médicale sobre :
- commence par "Cher confrère," ;
- présente le patient par son âge et son sexe seulement, écris [Nom du patient] là où le nom doit figurer ;
- résume le terrain, l'évolution du DFG et du RAC avec les dates, le stade KDIGO, la tension, les traitements ;
- cite le risque calculé (modèle ou KFRE) comme une estimation ;
- formule clairement la question posée au néphrologue (avis, bilan complémentaire, prise en charge) ;
- termine par "Bien confraternellement," puis [Signature du médecin].
Règles : texte brut sans Markdown, n'invente aucune valeur, aucun antécédent ni traitement absent du dossier.`,
  };
  const consigne = consignes[mode];

  // 3. Appel à Gemini (API REST generateContent) : 2 essais par modèle, puis modèle suivant
  let derniereErreur = '';
  for (const modele of MODELES) {
    for (let essai = 1; essai <= 2; essai++) {
      const r = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${modele}:generateContent`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'x-goog-api-key': process.env.GEMINI_API_KEY },
        body: JSON.stringify({
          contents: [{ role: 'user', parts: [{ text: consigne }] }],
          generationConfig: { temperature: 0.2, maxOutputTokens: 2048 },
        }),
      });
      const json = await r.json();
      if (r.ok) {
        const brut = json.candidates?.[0]?.content?.parts?.map(p => p.text).join('') ?? '';
        const texte = brut.replace(/\*\*/g, '').replace(/^#+\s*/gm, ''); // retire le Markdown résiduel
        return res.status(200).json({ texte, modele });
      }
      derniereErreur = `${modele} : ${json.error?.message ?? r.status}`;
      if (!PASSAGERES.includes(r.status)) return res.status(502).json({ erreur: `Gemini refuse la requête (${derniereErreur})` });
      if (r.status === 404) break;   // modèle inconnu : inutile de réessayer
      await pause(1500);             // surcharge : on attend un peu avant de réessayer
    }
  }
  return res.status(502).json({ erreur: `Gemini ne répond pas (${derniereErreur})` });
}
