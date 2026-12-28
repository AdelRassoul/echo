# صدى (Echo) — web app

The interface of Echo, an Arabic writing environment. React and Vite.

- Live: https://echo-mu-beryl.vercel.app
- Accounts and devices: [echo-backend](https://github.com/AdelRassoul/echo-backend) (FastAPI, PostgreSQL)
- Projects, books, search: [echo-helper](https://github.com/AdelRassoul/echo-helper), a program on the user's own computer

## Run

```
npm install
npm run dev
```

Open http://localhost:5173 with the helper running. The app uses the deployed backend unless a `.env` file says otherwise:

```
VITE_API_URL=http://127.0.0.1:8000
```

## Structure

| Folder | Contents |
|---|---|
| `src/screens` | Login, verification, projects and library, workspace |
| `src/components` | The parts of those screens |
| `src/api` | The only code that talks to a server. `client`, `auth`, `devices`: cloud. `helper`, `projects`, `nodes`, `snapshots`, `library`, `writing`: local helper. `local`, `session`, `tabs`: this browser |
| `src/styles` | Styles, light and dark |
