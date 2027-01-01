# GateTimer

Cronometro per **sprint** e **navetta** che usa la webcam come fotocellula virtuale: due linee sullo schermo rilevano il passaggio dell'atleta e avviano/fermano il tempo.

**Apri l'app:** https://enzocaravano-gk.github.io/gatetimer/

## Come si usa
1. Apri il link da tablet, telefono o computer e consenti l'accesso alla camera.
2. Metti il dispositivo su un cavalletto, di lato alla corsia e più in alto che puoi. Lascia almeno un metro visibile prima e dopo le linee.
3. Imposta la distanza reale e appoggia ogni linea **a terra**: un estremo sul bordo vicino della corsia, uno su quello lontano. Due cinesini per linea aiutano; mentre trascini, una lente ingrandisce il punto.
4. Ogni linea si sposta intera trascinando un punto qualsiasi della sua figura; i due cerchi ne regolano gli estremi. Le due linee sono indipendenti.
5. Lascia libera la corsia un istante (l'app legge lo sfondo), poi si parte. In basso a destra vedi la precisione attesa da quella posizione.

## Funzioni
- **Sprint:** START → STOP.
- **Navetta:** START → CONO (tempo di andata) → ritorno su START.
- **Specchia, Scambia linee, Linee da capo:** pulsanti in alto a destra sul video. Con la camera frontale l'immagine è a specchio, con quella posteriore no; la scelta fatta con Specchia viene ricordata.
- **Precisione ridotta:** se i 4 punti non descrivono una corsia credibile, o l'atleta è così vicino che non si vedono i piedi, il tempo scatta quando il corpo copre la linea. È meno preciso e non distingue bene chi passa fuori corsia.
- **Dal vivo o da un video:** apri una ripresa già fatta (camera ferma, anche al rallentatore), sistema le linee e premi Analizza.
- Linee con prospettiva: dai 4 punti a terra si ricava la posizione della camera e il tempo scatta quando il busto attraversa la linea. Chi passa fuori corsia viene ignorato.
- Tempo interpolato tra i fotogrammi, con contatore fps e precisione stimata.
- Bip sonori e vibrazione a ogni passaggio (altoparlante nell'intestazione).
- Tema chiaro ad alto contrasto per l'uso all'aperto (sole nell'intestazione).
- Sessioni con nome, report PDF con anteprima e storico delle sessioni.
- Anagrafica atleti e squadre, importazione da Excel/CSV.

I dati restano solo sul dispositivo su cui vengono registrati (memoria del browser).

## Sviluppo
Nessun passaggio di build: `index.html` (app), `linee.js` (prospettiva e rilevamento), `stile.css` (aspetto, in linea con SPORTHUB+) e `fonts/` (Bebas Neue, DM Sans, JetBrains Mono, licenza SIL OFL). Per provarlo in locale serve un server (la camera richiede `localhost` o `https`):

```bash
python3 -m http.server 8765
```

poi apri http://localhost:8765.
