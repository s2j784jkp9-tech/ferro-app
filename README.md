# Ferro

An iPhone app that plans training around shift work, and keeps gym, swimming, running, walking, food and recovery in one place. Built with Expo, React Native and TypeScript, with some Swift for the lock screen.

It is a personal project in daily development. This repository is a copy of the code for reading. It has no personal records in it, and it starts empty.

## What it does

- **Weekly plan:** reads shifts from the iPhone calendar and fits sessions around them, with a later start after a late finish and room to sleep after a night shift. Sessions can be dragged to another time. Suggestions, such as moving legs away from the day before a run, are plain rules that run on the phone.
- **Gym:** routines, sets, rest timer, records, a muscle map, and swap ideas for each exercise. Past workouts can be imported from a Hevy export.
- **Lock screen workout:** a Live Activity shows the current set with a tick and a rest countdown. The tick is saved even if iOS has closed the app.
- **Swim, run and walk:** pace, splits and heart rate zones from Apple Health, with goals that weekly plans build towards.
- **Food:** offline search of 3,741 Australian foods with vitamins and minerals, barcodes, saved meals, and estimates from a photo, a description or speech.
- **Recovery:** sleep and heart readings from Apple Health.
- **Reminders:** sent once, and only for something not done yet.

## Privacy

Records stay in a SQLite database on the phone. There is no Ferro server or account. The app only reads from Apple Health.

Three features use the internet:

- A meal estimate sends the photo or description to Anthropic, using your own API key, which is kept in the iPhone's Keychain.
- A barcode is looked up in Open Food Facts.
- Speech is turned into words on the phone when it can be, and otherwise by Apple.

## Run it

You need Node.

```
npm install
npx expo start --go
```

Scan the QR code with an iPhone that has Expo Go. Apple Health, the calendar, speech and the lock screen workout need an installed build. For that, set your own `bundleIdentifier` in `app.json`, then use `npx eas-cli init` and `npx eas-cli build -p ios --profile phone` with an Apple Developer membership.

The files in `seed/` are empty. They are where a starting history can be bundled with the app.

## Where things are

- `app/`: the screens
- `lib/core/`: workout rules, records, suggestions and the Hevy import
- `lib/plan/`: the weekly plan, shifts, suggestions (`advice.ts`) and reminders (`remind.ts`)
- `lib/food/`: food data and search (`ausnut.ts`), estimates (`claude.ts`), matching an estimate to a real food (`match.ts`) and targets
- `lib/health/` and `lib/recovery/`: Apple Health readings, pace, splits, zones and sleep
- `lib/db.ts`: what is saved on the phone
- `targets/workout/`: the lock screen workout, in SwiftUI
- `modules/ferro-live/`: the Swift that saves a lock screen tick or a reminder's Done button
- `scripts/ausnut.py`: makes the food file from the official spreadsheets

## Credits

- Food data is from AUSNUT 2023, © Food Standards Australia New Zealand, used under the [Creative Commons Attribution 4.0 licence](https://creativecommons.org/licenses/by/4.0/). Ferro uses a shortened and reformatted copy. Food Standards Australia New Zealand does not endorse Ferro.
- Barcode results come from [Open Food Facts](https://world.openfoodfacts.org).

Ferro is not connected with Hevy, and it is not medical advice.
