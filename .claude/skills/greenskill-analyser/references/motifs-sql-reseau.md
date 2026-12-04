# Motifs gourmands : bases de données et réseau (tous langages)

- **`SELECT *`** quand quelques colonnes suffisent : plus d'octets lus, transmis et désérialisés.
- **Requête dans une boucle (N+1).** → Une requête avec `IN (...)` ou une jointure.
- **Pas d'index sur les colonnes filtrées ou jointes** : parcours complet de table. → Index ciblés (vérifier avec `EXPLAIN`).
- **Pagination par `OFFSET` élevé** : la base lit et jette toutes les lignes précédentes. → Pagination par clé (`WHERE id > dernier_id`).
- **Données recalculées à chaque requête** alors qu'elles changent rarement. → Cache avec expiration, vue matérialisée.
- **Réponses non compressées** (pas de gzip / brotli). → Compression côté serveur.
- **Sondage régulier d'une API** pour détecter un changement. → WebSocket, Server-Sent Events, webhooks.
- **Téléchargement de ressources inutilisées** (gros scripts, polices complètes, images non affichées). → Chargement différé, découpage, sous-ensembles de polices.
- **Pas de cache HTTP** sur les fichiers statiques versionnés. → `Cache-Control: max-age` long + noms de fichiers versionnés.
