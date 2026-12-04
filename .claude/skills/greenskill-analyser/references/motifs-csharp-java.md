# Motifs gourmands : C# et Java

- **Concaténation de chaînes dans une boucle** (`s += x` en C#, `s = s + x` en Java) : une nouvelle chaîne à chaque tour. → `StringBuilder` (C# et Java).
- **Appel de service web ou de base dans une boucle.** → Un appel groupé, ou un cache local pour la durée du traitement.
- **`new HttpClient()` par requête (C#).** Épuise les sockets et coûte une poignée de main TLS à chaque fois. → `IHttpClientFactory` ou une instance partagée.
- **LINQ / Streams évalués plusieurs fois.** `requete.Count()` puis `foreach` sur la même requête (C#), `stream()` recréé. → Matérialiser une fois (`ToList()`), ou `Any()` au lieu de `Count() > 0`.
- **ORM en N+1** (Entity Framework, Hibernate) : charger une liste puis une requête par élément. → `Include` (EF), `JOIN FETCH` (JPA), projection.
- **Boxing / conversions dans les boucles serrées** (`List<object>`, `ArrayList` d'entiers). → Collections génériques typées, `Span<T>` en C#.
- **Exceptions utilisées comme contrôle de flux** dans un chemin chaud. → `TryParse`, tests préalables.
- **Journalisation coûteuse** (`log.Debug($"…{gros objet}")` évalué même si le niveau est coupé). → Messages structurés, garde `IsEnabled`.
- **Ressources non libérées** (`IDisposable` sans `using`, flux Java sans try-with-resources) → fuites, connexions gardées ouvertes.
- **Sondage avec `Thread.Sleep` / `Task.Delay` courts.** → Événements, files, `async`.
