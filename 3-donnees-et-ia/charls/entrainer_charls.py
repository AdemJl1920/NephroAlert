# entrainer_charls.py : apprend le modèle de NéphroAlert sur CHARLS, le valide sur Tawam
# Entrée : cohorte_charls.csv (construire_cohorte.py) + cohorte_tawam.csv   Sortie : modele_charls.json
import json
import numpy as np
import pandas as pd
from sklearn.linear_model import LogisticRegression
from sklearn.metrics import roc_auc_score
from sklearn.model_selection import RepeatedStratifiedKFold, cross_val_score, train_test_split

# 5 variables : toutes ont un effet dans le sens attendu (voir la comparaison des jeux de variables)
X = ['age', 'homme', 'diabete', 'hta', 'dfg']

c = pd.read_csv('cohorte_charls.csv', dtype={'ID': str}).dropna(subset=X)

# 1. Découpage stratifié 70 / 30 : le jeu de test n'est jamais vu pendant l'apprentissage
app, test = train_test_split(c, test_size=0.3, stratify=c.mrc, random_state=42)
modele = LogisticRegression(max_iter=5000).fit(app[X], app.mrc)
p_app = modele.predict_proba(app[X])[:, 1]
p_test = modele.predict_proba(test[X])[:, 1]

# 2. Seuil d'alerte : 4 %, soit le taux moyen de MRC à 4 ans dans CHARLS (choix validé par l'équipe).
#    Comparé à 2,2 % (76 % des malades repérés mais 1 patient sur 2 alerté) et 7,2 % (54 % repérés).
seuil = 0.04

def au_seuil(y, p):
    y = np.asarray(y); alerte = p >= seuil
    return {'alertes': int(alerte.sum()), 'vp': int((alerte & (y == 1)).sum()), 'fn': int((~alerte & (y == 1)).sum()),
            'fp': int((alerte & (y == 0)).sum()), 'vn': int((~alerte & (y == 0)).sum()),
            'sensibilite': round(float((alerte & (y == 1)).sum() / (y == 1).sum()), 3),
            'specificite': round(float((~alerte & (y == 0)).sum() / (y == 0).sum()), 3)}

# 3. Robustesse : validation croisée répétée (5 plis x 20) et intervalle de confiance bootstrap
cv = cross_val_score(LogisticRegression(max_iter=5000), c[X], c.mrc,
                     cv=RepeatedStratifiedKFold(n_splits=5, n_repeats=20, random_state=1), scoring='roc_auc')
rng = np.random.default_rng(0)
yt = test.mrc.to_numpy()
boot = [roc_auc_score(yt[i], p_test[i]) for i in (rng.integers(0, len(yt), len(yt)) for _ in range(2000)) if yt[i].min() != yt[i].max()]

# 4. Validation externe sur Tawam (autre pays, suivi ~8 ans au lieu de 4)
t = pd.read_csv('../tawam-etape3/cohorte_tawam.csv')
t['homme'] = (t.sexe == 'H').astype(int)
for col in ['diabete', 'hta', 'mrc']:
    t[col] = t[col].astype(str).str.lower().eq('true').astype(int)
p_tawam = modele.predict_proba(t[X])[:, 1]

resultat = {
    'modele': 'Régression logistique (cohorte CHARLS, Chine)',
    'variables': X,
    'coefficients': {v: round(float(k), 4) for v, k in zip(X, modele.coef_[0])},
    'intercept': round(float(modele.intercept_[0]), 4),
    'moyennes_apprentissage': {v: round(float(app[v].mean()), 2) for v in X},
    'seuil_alerte': round(float(seuil), 3),
    'horizon': '4 ans (2011 -> 2015)',
    'n_apprentissage': len(app), 'cas_apprentissage': int(app.mrc.sum()),
    'n_test': len(test), 'cas_test': int(test.mrc.sum()),
    'auc_test': round(roc_auc_score(test.mrc, p_test), 3),
    'auc_test_ic95': [round(float(np.percentile(boot, 2.5)), 3), round(float(np.percentile(boot, 97.5)), 3)],
    'auc_validation_croisee': round(float(cv.mean()), 3),
    'test_au_seuil': au_seuil(test.mrc, p_test),
    'tawam_auc': round(roc_auc_score(t.mrc, p_tawam), 3),
    'tawam_au_seuil': au_seuil(t.mrc, p_tawam),
}
json.dump(resultat, open('modele_charls.json', 'w'), ensure_ascii=False, indent=2)
print(json.dumps(resultat, ensure_ascii=False, indent=2))
