# resume_charls.py : calcule des résultats AGRÉGÉS sur CHARLS pour l'onglet "Cohorte CHARLS"
# Aucune ligne individuelle ne sort de ce script (les conditions de CHARLS interdisent de redistribuer les données).
# Sortie : ../app/src/charlsResume.json
import json
import numpy as np
import pandas as pd
from sklearn.model_selection import train_test_split

base = pd.read_csv('base_2011.csv', dtype={'ID': str})
c = pd.read_csv('cohorte_charls.csv', dtype={'ID': str}).dropna(subset=['age', 'homme', 'diabete', 'hta', 'dfg'])
m = json.load(open('modele_charls.json'))

complet = base.dropna(subset=['age', 'creatinine', 'systolique'])
complet45 = complet[complet.age >= 45]

def taux(g):  # nombre de personnes, nombre de MRC, pourcentage
    return {'n': int(len(g)), 'cas': int(g.mrc.sum()), 'taux': round(float(g.mrc.mean() * 100), 1)}

def groupes(serie, bornes, noms):
    cat = pd.cut(serie, bornes, right=False, labels=noms)
    return [{'groupe': nom, **taux(c[cat == nom])} for nom in noms]

# Étalonnage : sur le jeu de test, risque prédit moyen vs taux observé, par cinquième de risque
_, test = train_test_split(c, test_size=0.3, stratify=c.mrc, random_state=42)
z = m['intercept'] + sum(m['coefficients'][v] * test[v] for v in m['variables'])
test = test.assign(p=1 / (1 + np.exp(-z)))
test['quintile'] = pd.qcut(test.p, 5, labels=False)
etalonnage = [{'groupe': f'{q + 1}', 'predit': round(float(g.p.mean() * 100), 1), 'observe': round(float(g.mrc.mean() * 100), 1), 'n': int(len(g))}
              for q, g in test.groupby('quintile')]

resume = {
    'flux': [
        {'etape': 'Prise de sang en 2011', 'n': int(len(base))},
        {'etape': '45 ans et plus, avec créatinine et tension', 'n': int(len(complet45))},
        {'etape': 'Rein encore normal en 2011 (DFG ≥ 60)', 'n': int((complet45.dfg >= 60).sum())},
        {'etape': 'Revus avec une prise de sang en 2015', 'n': int(len(c))},
        {'etape': 'MRC apparue entre 2011 et 2015', 'n': int(c.mrc.sum())},
    ],
    'exclus_mrc_2011': int((complet45.dfg < 60).sum()),
    'caracteristiques': {
        'age_moyen': round(float(c.age.mean()), 1), 'age_et': round(float(c.age.std()), 1),
        'hommes': round(float(c.homme.mean() * 100), 1), 'diabete': round(float(c.diabete.mean() * 100), 1),
        'hta': round(float(c.hta.mean() * 100), 1), 'dfg_moyen': round(float(c.dfg.mean()), 1),
    },
    'par_terrain': [
        {'groupe': 'Diabète et HTA', **taux(c[(c.diabete == 1) & (c.hta == 1)])},
        {'groupe': 'Diabète seul', **taux(c[(c.diabete == 1) & (c.hta == 0)])},
        {'groupe': 'HTA seule', **taux(c[(c.diabete == 0) & (c.hta == 1)])},
        {'groupe': 'Ni l\'un ni l\'autre', **taux(c[(c.diabete == 0) & (c.hta == 0)])},
    ],
    'par_age': groupes(c.age, [45, 55, 65, 75, 200], ['45 – 54 ans', '55 – 64 ans', '65 – 74 ans', '75 ans et plus']),
    'par_dfg': groupes(c.dfg, [60, 75, 90, 105, 400], ['60 – 74', '75 – 89', '90 – 104', '105 et plus']),
    'etalonnage': etalonnage,
    'mesures': {'creatinine_2011': round(float(c.creatinine.median()), 3), 'creatinine_2015': round(float(c.creatinine_2015.median()), 3)},
}
json.dump(resume, open('../app/src/charlsResume.json', 'w'), ensure_ascii=False, indent=2)
print(json.dumps(resume, ensure_ascii=False, indent=1))
