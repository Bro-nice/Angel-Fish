# Angel Fish

**Think deeper. Dive further. Discover the unexpected.**

Angel Fish is a creative, ocean-themed trivia game where players compete to discover unusual and obscure answers to open-ended questions. With multiple game modes, rarity-based scoring, AI-powered answer evaluation, and real-time multiplayer, every dive is a new challenge.

## Features

-  **Multiple Game Modes:** Daily, Endless, Themed, Archive, and Multiplayer.
-  **AI-Powered Evaluation:** Uses Google Gemini to evaluate uncommon answers.
-  **Rarity-Based Scoring:** Earn points based on how unusual your answers are.
-  **Different Game Paces:** Standard, Blitz, and Zen.
-  **Multiplayer:** Create rooms, invite friends, and compete in real time.
-  **Progress Tracking:** Scores, achievements, streaks, and personal statistics.
-  **Customization:** Multiple themes, visual settings, and sound controls.
-  **Firebase Integration:** Google authentication and cloud-based player data.

## Tech Stack

- **Frontend:** React, TypeScript, Vite, Tailwind CSS
- **Backend:** Node.js, Express
- **AI:** Google Gemini API
- **Database & Authentication:** Firebase, Cloud Firestore
- **Real-Time Communication:** WebSockets
- **Animations & Icons:** Motion, Lucide React

## Getting Started

### Prerequisites

- Node.js 22.6+
- Bun
- Google Gemini API key
- Firebase project (for cloud features)

### Installation

```bash
git clone https://github.com/Bro-nice/Angel-Fish.git
cd Angel-Fish
bun install
```

Create a `.env` file in the project root:

```env
GEMINI_API_KEY=your_gemini_api_key
PORT=3000
APP_URL=http://localhost:3000
```

Configure your Firebase project in `firebase-applet-config.json`.

### Run Locally

```bash
bun run dev
```

Open **http://localhost:3000** in your browser.

### Production Build

```bash
bun run build
bun run start
```

## Project Structure

```text
Angel-Fish/
├── public/          # Static assets
├── src/
│   ├── components/  # UI and game components
│   ├── data/        # Trivia prompts and answers
│   ├── services/    # Firebase services
│   ├── utils/       # Game logic and evaluation
│   ├── audio/       # Sound engine
│   ├── types/       # TypeScript definitions
│   ├── App.tsx      # Main application
│   └── firebase.ts  # Firebase initialization
├── server.ts        # Express and WebSocket backend
├── package.json
├── vite.config.ts
└── README.md
```

## Available Commands

| Command | Description |
|---|---|
| `bun run dev` | Start development server |
| `bun run build` | Build for production |
| `bun run start` | Start production server |
| `bun run preview` | Preview production build |
| `bun run lint` | TypeScript type checking |
| `bun run clean` | Remove build artifacts |

## Contributing

Contributions, suggestions, and bug reports are welcome!

1. Fork the repository.
2. Create a feature branch.
3. Make your changes.
4. Run `bun run lint` and `bun run build`.
5. Submit a pull request.

## License

No license file is currently provided. All rights remain with the respective copyright holder unless a license is added.

## Acknowledgements

Built with React, TypeScript, Vite, Firebase, Google Gemini, Express, and other amazing open-source technologies.

---

**Made with curiosity by [Aarogya Parajuli](https://github.com/Bro-nice).**

*Explore deeper. Think differently. Find answers that are one in a Krillion.*
