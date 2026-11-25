# Modifica 01 — Stories in Home

## File modificati
- `src/components/beatroom/story-viewer.tsx`: solo la presentazione della fila Home e i suoi pulsanti, con gli stessi dati e azioni.
- `roadmap.md`: attività e verifiche.
- Questo resoconto.

## Correzione
Il contenitore esterno delle stories altrui era uno span inline: le sue dimensioni seguivano la linea di testo anziché una superficie quadrata stabile. Inoltre il contenitore scorrevole non lasciava spazio sopra gli anelli, inclusi quelli grigi disegnati all'esterno.

Ora ogni anello ha una superficie quadrata di 74×74 px, con foto di 64×64 px centrata, senza deformazioni; il contenitore interno è 68×68 px. Sono stati aggiunti margini interni verticali e spazio ai bordi desktop per gli anelli. Il badge + resta davanti alla foto, interamente nello spazio previsto. Le foto mantengono il componente Avatar esistente e la maschera circolare; nessuna modifica globale agli avatar.

## Verifiche effettivamente completate
- Chromium con l'account del richiedente: Home a 320, 375, 430, 834 e 1280 CSS px.
- Misurazioni: anelli 74×74, foto 64×64, centri coincidenti, nessun taglio verticale o overflow della pagina, badge completamente visibile.
- Apertura del flusso esistente New story tramite + e del visualizzatore tramite la propria story.
- Dati di prova sostituiti solo nelle risposte del browser, senza scritture: fila con 1, 2 e 15 elementi a 320/375/430 px; anelli visti/non visti, iniziali senza foto e scorrimento fino all'ultimo elemento.
- Screenshot della fila reale e delle prove controllati visivamente: nessuna deformazione, sovrapposizione delle etichette o taglio verticale osservato; elementi parziali sul bordo durante lo scorrimento orizzontale sono intenzionali.
- 9 test esistenti delle stories superati; compilazione della preview riuscita; nessun errore di pagina durante i controlli.

## Limiti e ambito
Non testati dispositivi fisici iPhone/Android né l'apertura di stories altrui in questa verifica. I relativi gestori sono rimasti identici. Nessuna modifica a fotocamera, editor, pubblicazione, messaggi, audio, database o altre sezioni Home; nessun dato di prova salvato.