# Mark at forty

The invitation and private planner for a birthday dinner on Saturday, February 27, 2027.

- `/` is the invitation and RSVP form.
- `/thanks` is where a reply lands: a countdown, the calendar link and the details of the evening.
- `/planner` is the private side: guests, to-do list, shopping and budget, menu, seating, the day itself.

## How it is built

Vite and TypeScript. The invitation is plain HTML with a small script so it opens fast from a text
message. The planner is React, laid out for a phone first. The server side is Netlify Functions, and
data is kept in Netlify Blobs. The browser never touches the data store directly.

| Folder | What is in it |
| --- | --- |
| `shared/` | Event facts, data rules, who sits where. Used by the browser and the server. |
| `netlify/functions/` | The API: `rsvp`, `public`, `account`, `plan` |
| `src/invite/`, `src/planner/` | Invitation and thank-you page, planner |

Guest names and phone numbers live only in the data store. Never commit them.

## RSVP check

A guest replies with their phone number. If it is on the guest list the reply counts right away. If
not, it waits in the planner for approval. The page gives the same answer either way. Only the browser
that sent a reply can change it; a second reply for the same number from elsewhere is held for review.
This is a light check, not proof of identity.

## Going live

1. Connect the repository in Netlify. `netlify.toml` has the build settings.
2. Add a `SETUP_CODE` environment variable: a long random value, at least 12 characters, marked secret.
3. Deploy, open `/planner#setup`, enter the code and create the owner sign-in.
4. In Settings, make a link for each helper. They pick their own password.

If the owner forgets the password, `/planner#setup` with the same code sets a new one.

Previews and local runs use a separate data store, so testing never touches real replies.

## Working on it

```
npm install
SETUP_CODE=local-setup-code npm run dev
npm test
npm run build
```

`public/preview.jpg` is the picture shown when the link is texted. Retake it if the first screen changes.

The date and time are in `shared/event.ts`, `public/dinner.ics`, `index.html` and `thanks.html`. A test
checks that the calendar file and the Google Calendar link agree.
