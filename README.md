<img align="right" src="./assets/icon-ios-fitness.png" width="104" alt="ChebuFit mascot holding a dumbbell and an apple">

# ChebuFit

I’m [Ruslan Holovko](https://github.com/Ruslon69). I built ChebuFit to keep meals, water, workouts, and body measurements in one place. I wanted logging a glass of water to take a tap and repeating last week’s workout to be as easy as finding it in my history.

**I’ve paused development for now.** I’m keeping ChebuFit here as a working example of how I build mobile apps. [Sprint 10, build 8](https://github.com/Ruslon69/ChebuFit/tree/sprint-10-build-8) is the source snapshot I’d pick up from. Build 7 is the latest version I tested on my iPhone. Testing build 8 on the phone and distributing the app through TestFlight are still on hold.

## What I’m proud of

I took ChebuFit from an idea to a standalone app running on my iPhone. I set the priorities for each sprint, made the design decisions, and tested the app myself. I used Codex to help implement features, investigate bugs, and write automated tests.

Two details capture what mattered to me.

- **An orange for consistency.** I wanted the rewards to fit the person’s routine. You choose which meals to track. If you choose breakfast and dinner, logging both earns one orange for the day. Calories and portion sizes have no bearing on the reward.
- **The 250 mL test.** I logged a glass of water, turned on airplane mode, closed the app, and opened it again. The entry was still there. Then I installed the next build over the first one and checked again. Same 250 mL, same profile, no repeat setup. I’m proud that a routine update left the diary exactly as I’d left it.

The [Sprint 10 checks](./docs/SPRINT_10.md) covered **625 automated tests across three time zones**. All passed. I also checked the camera, larger text, and language switching on an iPhone.

<details>
<summary><strong>По-русски — как я работал над ChebuFit и на чём остановился</strong></summary>

Я [Руслан Головко](https://github.com/Ruslon69). Я придумал ChebuFit, чтобы вести дневник питания, воды, тренировок и замеров в одном приложении. Мне хотелось добавлять стакан воды одним нажатием, а прошлую тренировку повторять прямо из истории.

Я довёл проект от идеи до самостоятельного приложения на своём iPhone. Сам определял, что войдёт в каждый спринт, принимал решения по дизайну и проверял, насколько удобно пользоваться приложением. В разработке, поиске ошибок и написании тестов мне помогал Codex.

Одна из моих любимых деталей — апельсин за регулярность. Человек сам выбирает, какие приёмы пищи отслеживать. Если выбрал завтрак и ужин, то за обе записи получит один апельсин в день. Калории и размер порций на награду не влияют.

Особенно мне запомнилась проверка со стаканом воды. Я записал 250 мл, включил авиарежим, полностью закрыл приложение и снова открыл. Запись сохранилась. Потом установил новую сборку поверх первой. На экране остались те же 250 мл, и заново настраивать профиль не пришлось. Именно такими мелочами я горжусь.

В десятом спринте все **625 автотестов** прошли в трёх часовых поясах. На iPhone я проверил камеру, крупный текст и переключение языка.

**Сейчас я решил взять паузу в разработке.** На iPhone я проверил приложение до седьмой сборки включительно. Исходники восьмой сохранил в [репозитории](https://github.com/Ruslon69/ChebuFit/tree/sprint-10-build-8). Проверка этой сборки на телефоне и распространение через TestFlight пока отложены.

</details>

## What the app does

- **Today** brings together daily goals, food and water totals, and the current workout.
- **Nutrition** supports barcode scanning, personal foods, and a meal plan you can change in your profile.
- **Workouts** includes 60 illustrated exercises, a program builder, set tracking, rest timers, and workout history.
- **Progress** charts body measurements and shows workout trends.

The interface is available in English and Russian. On first launch you can set up your profile and goals or skip setup. Diary entries are stored on the device. Cloud sync is not available.

## Technical overview

ChebuFit uses Expo SDK 58, React Native, TypeScript, and Expo Router. The project is configured for iOS and Android. The physical device checks described above were on iOS.

See the [architecture](./ARCHITECTURE.md), [design system](./DESIGN_SYSTEM.md), and [development notes](./docs/PROJECT_STATUS.md). The sprint notes describe the project at the time of testing. Local test reports and signed builds mentioned there are not included in this repository.

In development, long-press the profile control on Today to open the design system showcase.

## Development

Use Node.js 24 and npm. Install the locked dependencies with `npm ci`.

- `npm start`: start the Expo development server.
- `npm run ios`: start Expo and open an iOS Simulator.
- `npm run android`: start Expo and open an Android emulator.
- `npm run test:all`: run the complete automated test suite.
- `npm run typecheck`: validate TypeScript without generating files.
- `npm run test:profile`: validate profile persistence and goal updates.
- `npm run test:water-rewards`: validate the water-goal reward workflow and aggregation.
- `npm run test:workout-rewards`: validate completion grants, shared caps and durable recovery after interruption.
- `npm run test:wallet`: validate local wallet persistence and application operations.
- `npm run test:rewards`: run the pure orange-rewards domain tests with Node's built-in runner.
- `node scripts/simulate-orange-economy.cjs`: verify the approved economy and projections.
- `npx expo install --check`: check dependency compatibility with the Expo SDK.

Expo Router generates local route types when Expo starts. To change the
interface language after onboarding, open Settings and choose English or Русский.

Simulator and emulator commands require the corresponding platform tools and a
compatible Expo Go installation. Native builds require additional native setup.

## Configuration

The display name is `ChebuFit` and the Expo slug is `chebufit`.
Both platforms use `com.chebufit.app`. For your own signed build, configure
an identifier and signing credentials you control.

Environment files, credentials, dependencies, and generated native projects are
excluded from Git. The orange wallet persists locally with AsyncStorage; development
uses an explicit 248 demo seed, while real mode starts at zero. No backend,
authentication, or watchOS target is configured.
