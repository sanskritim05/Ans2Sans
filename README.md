<!-- PROJECT LOGO -->
<br />
<div align="center">
  <img src="public/ans2sans-web.png" alt="Ans2Sans" width="220" />
  <h3 align="center">Ans2Sans</h3>

  <p align="center">
    Plan a trip with friends, explore it day by day, and turn your photos into a scrapbook.
    <br />
    <a href="https://ans2sans.vercel.app"><strong>Try Ans2Sans</strong></a>
  </p>
</div>

Ans2Sans is a travel planner for solo and group trips. Start with a destination, dates, and budget. Add your must-visits, swipe through suggestions, and build a daily itinerary that groups nearby stops and accounts for travel time. If you find a new place later, you can fit it into the plan you already made.

Invite friends to vote on places, track shared expenses, and see who owes whom. As you visit each stop, add a photo to your trip. In Memories, you can arrange those photos on scrapbook pages with captions, stickers, and keepsakes of your own.

### Built With

* [![React][React]][React-url]
* [![TypeScript][TypeScript]][TypeScript-url]
* [![TanStack Start][TanStack]][TanStack-url]
* [![Vite][Vite]][Vite-url]
* [![Tailwind CSS][Tailwind]][Tailwind-url]
* [![Supabase][Supabase]][Supabase-url]
* [![Groq][Groq]][Groq-url]
* [![Tavily][Tavily]][Tavily-url]

<!-- GETTING STARTED -->
## Getting Started

### Prerequisites

* Node.js 22.12 or later and npm
* A [Supabase](https://supabase.com/) project for accounts, shared trips, and server storage
* Optional [Groq](https://console.groq.com/keys) and [Tavily](https://app.tavily.com/) keys for travel research

### Installation

1. Clone the repository.

   ```sh
   git clone https://github.com/sanskritim05/Trip-Planner.git
   cd Trip-Planner
   ```

2. Install dependencies and create your local environment file.

   ```sh
   npm ci
   cp .env.example .env
   ```

3. To use accounts and shared trips, run [supabase/setup.sql](supabase/setup.sql) once in a new project's Supabase SQL Editor. Save the returned `app_password` privately.

4. In Supabase, open **Connect** and select the [transaction pooler](https://supabase.com/docs/guides/database/connecting-to-postgres). Use your project's host and reference, the `ans2sans_app` role, and the password from step 3 in `.env`.

   ```env
   DATABASE_URL=postgresql://ans2sans_app.PROJECT_REF:APP_PASSWORD@POOLER_HOST:6543/postgres
   GROQ_API_KEY=
   GROQ_MODEL=openai/gpt-oss-120b
   TAVILY_API_KEY=
   ```

   Keep these values server-side. Leave the optional API keys blank to use standard place discovery.

> **Just exploring?** Skip steps 3 and 4 and choose **Try as guest**. Guest plans are saved in the current browser on this device.

<!-- USAGE -->
## Usage

### Run the app

```sh
npm run dev
```

Open [localhost:3000](http://localhost:3000) or the address printed by Vite. The same command starts the frontend and server.

### Try a trip

Choose New York for a weekend, add a museum you want to visit, and swipe right on a few more places. Review your picks and build the itinerary. Select a day, then open **Map** to see that day's stops and get directions.

### Test and build

```sh
npm run typecheck
npm test
npm run build
npm start
```

<!-- DEPLOY -->
## Deploy to Vercel

The frontend and server deploy together using [TanStack Start on Vercel](https://vercel.com/docs/frameworks/full-stack/tanstack-start).

1. Import the repository into [Vercel](https://vercel.com/new) and use the repository root.
2. Add `DATABASE_URL` to the environment variables for Production and any Preview deployments that need database access.
3. To enable travel research, add `GROQ_API_KEY`. Add `TAVILY_API_KEY` for web search and optionally set `GROQ_MODEL`.
4. Deploy and open the project URL. After changing environment variables, redeploy to apply them.

<!-- HOW IT WORKS -->
## How It Works

| Phase | What happens |
| --- | --- |
| **1. Discover** | Search for a place, enter an address, or browse suggestions based on your interests. Choose **Trendy** to include recent recommendations and events that overlap your dates. |
| **2. Plan** | Review the group's picks. The planner uses proximity, opening hours, and travel time to organize each day. You can reorder stops and edit costs or notes. |
| **3. Travel** | Check the forecast, navigate to the next stop, and log expenses. Upload a receipt to help fill in the amount, then split the cost with friends. |
| **4. Remember** | Turn check-in photos into a scrapbook. Move, resize, and rotate photos and stickers directly on the page. |

### Architecture

```text
                   React + TanStack Start
                             │
            ┌────────────────┴────────────────┐
            ▼                                 ▼
     Browser and planner               Server functions
            │                                 │
     ┌──────┴───────┐                 ┌───────┴────────┐
     ▼              ▼                 ▼                ▼
 Guest plans   Maps and weather   Supabase         Groq + Tavily
 Local storage                    PostgreSQL       Optional research
```

### Frontend Views

* **Explore** helps you find hidden gems, filming locations, and NYC pop-ups.
* **Food** suggests nearby cafés, restaurants, snacks, and drinks.
* **Trips** keeps your itinerary, map, packing checklist, group plans, and budget together.
* **Memories** brings your trip photos into an editable scrapbook.

<!-- API ENDPOINTS -->
## API Endpoints

Most client requests use [TanStack Start server functions](src/server/fns.ts). The table lists their exported names alongside the photo route.

| Method | Server function or route | Purpose |
| --- | --- | --- |
| `GET` | `fetchSession`, `loadStateFn` | Check the session and load saved account data. |
| `POST` | `signUpFn`, `logInFn`, `logOutFn` | Create an account, sign in, or sign out. |
| `POST` | `saveStateFn` | Save changes to the signed-in user's plans. |
| `GET` | `groupGetFn` | Retrieve a shared trip. |
| `POST` | `groupShareFn`, `groupJoinFn`, `groupPushFn` | Share a trip, join it, or sync changes. |
| `POST` | `aiTrendsFn`, `aiFilmingFn` | Research trends and filming locations. |
| `POST` | `uploadPhotoFn` | Save a trip photo. |
| `GET` | `/api/photos/:photoId` | Retrieve a saved photo. |

<!-- PROJECT STRUCTURE -->
## Project Structure

```text
Trip-Planner/
├── public/                 # Logo, fonts, icons, and scrapbook assets
├── src/
│   ├── components/         # Shared interface and trip controls
│   ├── data/               # City and place registry
│   ├── lib/                # Scheduling, budgets, recommendations, and state
│   ├── routes/             # App pages and photo route
│   ├── server/             # Authentication, database, and travel research
│   ├── services/           # Place search, maps, routing, and weather
│   ├── test/               # Traveler interaction tests
│   └── styles.css
├── supabase/
│   ├── setup.sql
│   └── prod-ca-2021.crt
├── .env.example
├── package.json
├── vite.config.ts
└── README.md
```

<!-- MARKDOWN LINKS & IMAGES -->
[React]: https://img.shields.io/badge/React-20232A?style=for-the-badge&logo=react&logoColor=61DAFB
[React-url]: https://react.dev/
[TypeScript]: https://img.shields.io/badge/TypeScript-3178C6?style=for-the-badge&logo=typescript&logoColor=white
[TypeScript-url]: https://www.typescriptlang.org/
[TanStack]: https://img.shields.io/badge/TanStack_Start-20232A?style=for-the-badge
[TanStack-url]: https://tanstack.com/start
[Vite]: https://img.shields.io/badge/Vite-646CFF?style=for-the-badge&logo=vite&logoColor=white
[Vite-url]: https://vite.dev/
[Tailwind]: https://img.shields.io/badge/Tailwind_CSS-0F172A?style=for-the-badge&logo=tailwindcss&logoColor=38BDF8
[Tailwind-url]: https://tailwindcss.com/
[Supabase]: https://img.shields.io/badge/Supabase-181818?style=for-the-badge&logo=supabase&logoColor=3FCF8E
[Supabase-url]: https://supabase.com/
[Groq]: https://img.shields.io/badge/Groq-F55036?style=for-the-badge
[Groq-url]: https://groq.com/
[Tavily]: https://img.shields.io/badge/Tavily-315EFB?style=for-the-badge
[Tavily-url]: https://tavily.com/
