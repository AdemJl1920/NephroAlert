# entrainer.py : apprend le score de risque NéphroAlert sur la cohorte de Tawam (Émirats)
import json, numpy as np, pandas as pd
from sklearn.linear_model import LogisticRegression
from sklearn.model_selection import train_test_split
from sklearn.metrics import roc_auc_score

df = pd.read_excel('tawam.xlsx')  # fichier public (Al-Shamsi et al., PLOS ONE 2018), à placer dans ce dossier
df.columns = [c.strip() for c in df.columns]

# 1. Harmonisation : DFG recalculé avec CKD-EPI 2021 (sans facteur ethnique)
def dfg_2021(creat_umol, age, femme):
    scr = creat_umol / 88.4
    k, a = (0.7, -0.241) if femme else (0.9, -0.302)
    v = 142 * min(scr / k, 1) ** a * max(scr / k, 1) ** -1.200 * 0.9938 ** age
    return v * 1.012 if femme else v

d = pd.DataFrame({
    'id': df.StudyID,
    'sexe': np.where(df.Gender == 1, 'H', 'F'),          # 0 = femme, 1 = homme (vérifié)
    'age': df.AgeBaseline,
    'diabete': df.HistoryDiabetes.astype(bool),
    'hta': df.HistoryHTN.astype(bool),
    'hba1c': df.HgbA1C,
    'creatinine': df.CreatnineBaseline,                    # µmol/L
    'dfg': [round(dfg_2021(c, a, g == 0), 1) for c, a, g in zip(df.CreatnineBaseline, df.AgeBaseline, df.Gender)],
    'systolique': df.sBPBaseline,
    'diastolique': df.dBPBaseline,
    'suivi_mois': df.TimeToEventMonths,
    'mrc': df.EventCKD35.astype(bool),
})

# 2. Seules les variables que l'app connaît pour un patient servent au modèle
VARS = ['age', 'homme', 'diabete', 'hta', 'hba1c', 'dfg', 'systolique']
X = pd.DataFrame({
    'age': d.age, 'homme': (d.sexe == 'H').astype(int),
    'diabete': d.diabete.astype(int), 'hta': d.hta.astype(int),
    'hba1c': d.hba1c, 'dfg': d.dfg, 'systolique': d.systolique,
})
y = d.mrc.astype(int)

# 3. Découpage 70 % apprentissage / 30 % test, en gardant la même proportion de malades
idx_app, idx_test = train_test_split(d.index, test_size=0.30, stratify=y, random_state=42)
d['groupe'] = np.where(d.index.isin(idx_test), 'test', 'apprentissage')

# HbA1c manquante : remplacée par la médiane de l'apprentissage (jamais celle du test)
med_hba1c = X.loc[idx_app, 'hba1c'].median()
X['hba1c'] = X.hba1c.fillna(med_hba1c)

modele = LogisticRegression(max_iter=5000, C=1.0)
modele.fit(X.loc[idx_app], y.loc[idx_app])

proba_app = modele.predict_proba(X.loc[idx_app])[:, 1]
proba_test = modele.predict_proba(X.loc[idx_test])[:, 1]

# 4. Seuil d'alerte choisi sur l'apprentissage seulement : sensibilité visée ≥ 80 %
seuils = np.sort(proba_app)
seuil = max(s for s in seuils if (proba_app[y.loc[idx_app] == 1] >= s).mean() >= 0.80)

def stats(proba, vrai, s):
    alerte = proba >= s
    vp = (alerte & (vrai == 1)).sum(); fp = (alerte & (vrai == 0)).sum()
    return dict(signales=int(alerte.sum()), total=int(len(vrai)), malades=int(vrai.sum()),
                malades_reperes=int(vp), sensibilite=round(vp / vrai.sum(), 3),
                specificite=round(1 - fp / (vrai == 0).sum(), 3))

# Score fait main (actuel) sur le même jeu de test, pour comparer
main = (10 * X.diabete + 10 * X.hta + 10 * (X.age >= 60) + 10 * (X.hba1c > 8)
        + 10 * (d.systolique >= 135)).astype(float)

res = {
    'modele': 'Régression logistique',
    'variables': VARS,
    'coefficients': {v: round(float(c), 4) for v, c in zip(VARS, modele.coef_[0])},
    'intercept': round(float(modele.intercept_[0]), 4),
    'mediane_hba1c': float(med_hba1c),
    'seuil_alerte': round(float(seuil), 3),
    'n_apprentissage': int(len(idx_app)), 'n_test': int(len(idx_test)),
    'auc_test': round(roc_auc_score(y.loc[idx_test], proba_test), 3),
    'auc_test_score_fait_main': round(roc_auc_score(y.loc[idx_test], main.loc[idx_test]), 3),
    'test_au_seuil': stats(proba_test, y.loc[idx_test].values, seuil),
}
json.dump(res, open('modele.json', 'w'), ensure_ascii=False, indent=2)
d.to_csv('cohorte_tawam.csv', index=False)
print(json.dumps(res, ensure_ascii=False, indent=2))
print('Suivi < 24 mois sans MRC :', int(((d.suivi_mois < 24) & ~d.mrc).sum()))
