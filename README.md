# GateTimer

Cronometro per **sprint** e **navetta** che usa la webcam come fotocellula virtuale: due linee sullo schermo rilevano il passaggio dell'atleta e avviano/fermano il tempo.

**Apri l'app:** https://enzocaravano-gk.github.io/gatetimer/

## Come si usa
1. Apri il link da tablet, telefono o computer e consenti l'accesso alla camera.
2. Metti il dispositivo fermo su un cavalletto, di lato alla corsia, con tutto il percorso in vista.
3. Trascina START e STOP dove vuoi far partire e fermare il tempo. Ogni linea si muove da sola.
4. Se servono intertempi premi **+ Intertempo**: compare una linea in più da trascinare; la sua distanza si cambia nel pannello.
5. Scrivi la distanza totale e si parte: il tempo scatta quando il corpo raggiunge la linea.

## Funzioni
- **Sprint:** START → intertempi (fino a 6) → STOP.
- **Navetta:** START → CONO (tempo di andata) → ritorno su START, con intertempi facoltativi (fino a 3) presi sia all'andata sia al ritorno.
- **Dal vivo o da un video:** apri una ripresa già fatta (camera ferma, anche al rallentatore), sistema le linee e premi Analizza.
- **Specchia:** con la camera frontale l'immagine è a specchio, con quella posteriore no; la scelta viene ricordata.
- Tempo interpolato tra i fotogrammi, con contatore fps.
- Le linee reagiscono a chiunque le attraversi, anche dietro la corsia: tieni libero lo sfondo. Se la camera è molto di sbieco la precisione cala.
- Bip sonori e vibrazione a ogni passaggio (altoparlante nell'intestazione).
- Tema chiaro ad alto contrasto per l'uso all'aperto (sole nell'intestazione).
- Sessioni con nome, report PDF con anteprima e storico delle sessioni.
- Anagrafica atleti e squadre con un record per ogni prova e distanza, importazione da Excel/CSV.

I dati restano solo sul dispositivo su cui vengono registrati (memoria del browser).

## Sviluppo
Nessun passaggio di build: `index.html` (app), `linee.js` (rilevamento), `stile.css` (aspetto, in linea con SPORTHUB+) e `fonts/` (Bebas Neue, DM Sans, JetBrains Mono, licenza SIL OFL). Per provarlo in locale serve un server (la camera richiede `localhost` o `https`):

```bash
python3 -m http.server 8765
```

poi apri http://localhost:8765.
