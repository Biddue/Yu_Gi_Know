# Yu-Gi-Know!

Gioco giornaliero sulle carte di Yu-Gi-Oh!: viene mostrata una carta e una banlist TCG con la sua data,
e bisogna indovinare se in quella lista la carta era bandita, limitata/semi-limitata o giocabile in 3 copie.

Fonti dei dati: [Yugipedia](https://yugipedia.com) (storico delle Forbidden & Limited List TCG, CC BY-SA)
e [YGOPRODeck](https://ygoprodeck.com) (dati e immagini delle carte).

Progetto di fan non ufficiale, non affiliato né approvato da Konami.

## Dati

Regola: conta il punto peggiore raggiunto da una carta in tutte le Forbidden & Limited List TCG
(bandita almeno una volta / limitata o semi-limitata almeno una volta / mai in lista).

```
node scripts/fetch-data.mjs      # scarica banlist e carte in data/raw (non committato)
node scripts/pick-unlimited.mjs  # sceglie ~300 carte mai in lista (LISTA-CARTE-LIBERE.md)
node scripts/fetch-images.mjs    # scarica le immagini in public/cards (WebP, 560px)
node scripts/build-cards.mjs     # public/cards.json, già nell'ordine delle partite (5 al giorno)
```
