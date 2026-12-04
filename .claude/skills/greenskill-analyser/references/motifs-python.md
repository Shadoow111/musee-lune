# Motifs gourmands : Python

- **Concaténation de chaînes en boucle** (`s += morceau`) : chaque tour recopie toute la chaîne. → `''.join(liste)` ou `io.StringIO`.
- **`x in liste` dans une boucle** : recherche linéaire, O(n²) au total. → `set` construit une fois.
- **`for i in range(len(l))` + `l[i]`.** → `for x in l` / `enumerate`. (Gain faible, lisibilité forte.)
- **Boucles Python sur des tableaux numériques.** → Opérations vectorisées NumPy / pandas.
- **`df.iterrows()` / `df.apply` ligne à ligne** sur de gros DataFrames. → Colonnes vectorisées, `merge`, `groupby`.
- **`re.compile` ou motif recréé dans la boucle.** → Compiler une fois hors de la boucle.
- **Requêtes HTTP ou SQL dans une boucle** (`requests.get` par élément, N+1 ORM). → Session réutilisée, requêtes groupées, `select_related` / `prefetch_related` (Django).
- **Lecture complète en mémoire** (`f.read()`, `list(...)` d'un gros générateur) quand un parcours suffit. → Itérer ligne à ligne, générateurs.
- **Copies inutiles** (`list(x)`, `copy.deepcopy`) dans un chemin chaud.
- **Calcul répété avec les mêmes arguments.** → `functools.lru_cache`.
- **Attente active** (`while not pret: pass` ou `sleep` très court). → Événements, `queue`, `asyncio`.
