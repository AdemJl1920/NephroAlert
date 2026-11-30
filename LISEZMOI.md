# NéphroAlert : code complet du projet

Projet de TP Santé numérique (ISTMT), Mohamed Adem Jleli et Meriem Jlassi, novembre 2026.
Site en ligne : https://nephroalert.vercel.app

La feuille de route complète (étapes, décisions, problèmes, carte du code) est dans le doc
« NéphroAlert : la feuille de route du projet, de zéro à la démo ».

## Contenu

| Dossier | Contenu |
| --- | --- |
| 1-application | Le site React + Vite, tel qu'il est en ligne au 28/11/2026 (plus l'onglet CHARLS, local seulement) |
| 2-base-de-donnees | Les 7 migrations Supabase (SQL), dans l'ordre d'application |
| 3-donnees-et-ia | Scripts Python : modèle Tawam (étape 3), cohorte et modèle CHARLS (étape 4) |
| 4-patients-demo | Les 12 patients fictifs ajoutés le 27/11 et leur SQL d'insertion |
| 5-historique | Code retiré : fonction serveur Gemini (étape 3), premier moteur à points (étape 2) |
| 6-outils | Test des écrans sur téléphone simulé, données fictives de test, générateur du PDF de spécification |

## Ce qui n'est pas dans l'archive, et pourquoi

- **Le fichier .env** (adresse et clé du projet Supabase) : modèle dans 1-application/.env.exemple.
- **Les données individuelles CHARLS** (fichiers Stata, base_2011.csv, cohorte_charls.csv) : licence de
  l'université de Pékin, redistribution interdite. Seules les statistiques agrégées (charlsResume.json)
  et les coefficients du modèle sont inclus.
- **Le fichier Tawam** : public, à télécharger avec l'article d'Al-Shamsi et al., PLOS ONE 2018
  (doi:10.1371/journal.pone.0199920), puis à placer dans 3-donnees-et-ia/tawam-etape3/tawam.xlsx.
- **node_modules** : recréé par `npm install`.

## Lancer l'application en local

```bash
cd 1-application
cp .env.exemple .env      # puis remplir l'URL et la clé publique Supabase
npm install
npm run dev
```

## Réapprendre le modèle

```bash
pip install pandas numpy scikit-learn pyreadstat openpyxl
cd 3-donnees-et-ia/tawam-etape3 && python entrainer.py
cd ../charls && python preparer_2011.py && python construire_cohorte.py && python entrainer_charls.py
```

Deux chemins ont été adaptés à cette arborescence : `tawam-etape3/entrainer.py` lit `tawam.xlsx` dans son
dossier, et `charls/entrainer_charls.py` lit `../tawam-etape3/cohorte_tawam.csv`. Les scripts de 6-outils
gardent les chemins de l'environnement où ils ont tourné (/tmp, /home/claude) : à adapter avant usage.
