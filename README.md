# AI receptionist for a clinic

![The page: a glowing tooth in a jaw chart where every tooth is a free time, and a chat that offers three times](docs/cover.jpg)

A demo project: an AI receptionist for a small dental clinic. It answers from the clinic's own documents, books real free times and passes difficult questions to a person.

**[Try the live demo](https://syzyutmf4hs6w7trkueu4itdwi0zcuxp.lambda-url.us-east-1.on.aws/)**

**Half Past Dental is an invented clinic.** The patients, dentists, prices and bookings are invented too.

## Status

| Part | State |
|---|---|
| Design | Done. One page holds everything |
| Bookings: free times, book, move, cancel | Done. Saved in a database |
| AI chat | Works with Google Gemini on the free plan. An answer usually takes 3 to 6 seconds. Without a key the page uses prepared answers |
| Online | Yes, on AWS Lambda with a Postgres at Neon. Visitors from Europe and the UK see prepared answers in the chat |

## The idea

A dental arch has sixteen teeth. A clinic day from 9:00 to 17:00 has sixteen half hours. So the day is drawn as a dental chart: a white tooth is a free time, a blue tooth is a booked one. The patient picks a tooth, and the front desk sees both dentists as one mouth.

| Colour | Where it comes from |
|---|---|
| Wine red | The room, and the gums |
| Warm light | The dentist's lamp. It moves to the time you choose |
| Ivory | Teeth and paper |
| Blue | The carbon paper that marks a bite. Blue always means "this one is chosen" |

## How it moves

Every movement explains something, and nothing moves only for decoration.

| Moment | What you see |
|---|---|
| Another day | Teeth sink and rise from morning to evening |
| You pick a time | Blue spreads over the tooth, and the light and the big tooth turn to it |
| You confirm | The glass card is stamped blue. The tooth flies to your time and to your ticket |
| You try a visit | On the tooth itself: an X-ray lens, washing, closing a hole, whitening |
| You ask a question | The assistant goes through the clinic's papers. The right one comes forward with the sentence marked |
| First visit | You scroll, and the clock runs from 8:50 to 9:30. The form is signed, an X-ray passes over the tooth, the receipt prints |
| Find us | The clinic's street shows the real time there. Doors, lights and the sign follow the opening hours, and you can move the hour |
| The menu | A drop flows from icon to icon, also while you scroll. It stretches when it is fast |
| A question for a person | A beam goes from the assistant to the front desk |
| An emergency | Nothing moves. The message is simply there |

With "reduce motion" switched on, only colours and fades change.

## How a booking stays safe

- **No double bookings.** Every half hour that a dentist is busy is one row, and the database allows each row only once. 50 people who confirm the same time at the same moment give exactly one booking.
- **Pressing Confirm twice** books once, because both presses carry the same request number.
- **The server decides.** The page only offers what is possible, and the server checks the rules again.
- **Every visitor has a private copy** of the calendar. It is deleted after 24 hours, when the next new visitor arrives.
- **A code and a phone number** are needed to see, move or cancel a visit. After ten wrong tries the copy is locked.
- The board "What the clinic sees" is on the same page because this is a demo. A real clinic would need a staff login for it.

## How the AI works

![Six steps from the message to the booking](docs/how-it-works.jpg)

1. **Code checks first.** Emergencies and medical questions get a fixed answer and never reach the AI.
2. **Private details are hidden.** Phone numbers, booking codes, email addresses and names like "My name is Sara" are replaced before the text is sent. A name written in another way can still slip through, so the page asks people not to write real details.
3. **The AI gets the clinic's papers and a few tools.** It can look up free times, answer with a source, offer times, open the form for an existing visit, or pass the chat to a person. No tool books, moves, cancels or shows a patient.
4. **Code checks the answer.** Prices and clock times that are not in the papers or in the calendar are sent back to the AI. It can offer only times that were really found.
5. **The patient confirms** on the page, and the server saves the visit.

All eight papers fit into one request, so there is no search step. A clinic with many more documents would need one.

Limits: 30 messages for one visitor, 300 a day for everyone, at most 35 seconds for an answer. If one free model is busy, the next one in the list takes over. `app/gemini.py` is the only file that knows Gemini, so another AI needs only one new class.

### Rules of the free Gemini plan

Read on 25 December 2026 in Google's [terms](https://ai.google.dev/gemini-api/terms) and [prices](https://ai.google.dev/gemini-api/docs/pricing):

- Google may use the messages to improve its products, and people there may read them. So no real patient details.
- An app that people in the European Economic Area, Switzerland or the United Kingdom can open needs the paid plan. On a public link, `app/region.py` gives visitors from there the prepared answers, and no request goes to Google. The country comes from CloudFront (`COUNTRY_HEADER`), or the app looks up the visitor's internet address (`CHECK_ADDRESS=yes`). An unknown country counts as a no. With `GEMINI_PAID_PLAN=yes` everyone gets the AI.
- Gemini may not be used in clinical practice or for medical advice. For a real clinic, check the terms again and choose the AI together with them.

## Folders

| Folder | What is inside |
|---|---|
| `content/` | The clinic's facts and the eight documents the assistant may use |
| `app/` | The server: Python with FastAPI. `rules.py` has the clinic's rules, `bookings.py` saves the visits, `assistant.py` has the AI's rules and tools |
| `web/` | The page. Plain HTML, CSS and JavaScript |
| `video/` | Makes the demo video and the pictures from the real app |
| `deploy/` | Puts the app on AWS |
| `art/` | The source of the 3D tooth |
| `tests/` | Tests for rules and bookings |
| `tests/questions.csv` | 40 questions with the expected result, written before the assistant exists |

## Run it

You need Python 3.11 or newer.

```
pip install -r requirements-dev.txt
python -m app
```

Then open http://127.0.0.1:8000.

To switch the AI on, make a free key at https://aistudio.google.com/apikey, paste it into the file `.env` after `GEMINI_API_KEY=`, and start the app again. Never share this file. `.env.example` shows how it looks.

The bookings are in `data/clinic.db`. Set `DATABASE_URL` to use another database.

Run the tests. They need no key:

```
python -m pytest
```

Ask the real AI the 40 questions. This needs a key and takes about 10 minutes:

```
python -m tests.ask_all_questions
```

## Put it online

One AWS Lambda function with its own public address, and a free Postgres at Neon. It should stay inside the free limits of a small demo.

1. `python deploy/build.py` packs everything. You need Node.js and [uv](https://docs.astral.sh/uv/).
2. **On the AWS website:** upload `deploy/upload/app.zip` to an S3 bucket. Then create a CloudFormation stack from `deploy/upload/template.yaml`.
   **Or in AWS CloudShell:** upload `deploy/half-past-dental.zip` and run `unzip -o half-past-dental.zip && bash half-past-dental/deploy.sh`.
3. The public link is in the outputs of the stack.

CloudFront is optional, because AWS first has to verify new accounts for it. With `UseCloudFront=yes` it stands in front of the app, and a secret key makes sure that nobody goes around it. At most 400 new visitors a day get a copy of the calendar.

`app/free_ai_networks.bin` is made from the IP to Country Lite list by [DB-IP](https://db-ip.com). A new list appears every month: `python deploy/make_networks.py <list>`.

To run the tests on Postgres, set `TEST_DATABASE_URL` to an **empty** test database. The tests delete its tables.

## Make the video again

You need Chrome and Node.js. The clock of the page stands still between two pictures, so the film never stutters.

```
python video/serve_studio.py
node video/record.mjs story film/take
node video/record.mjs details film/take
```

`video/music.py` writes the music, `video/encode.mjs` turns the pictures and the music into an MP4, and `video/pictures.mjs` makes the pictures for Upwork and Fiverr.

## The 3D tooth

The icons in the menu (`web/glass-icons.js`) and the street (`web/find.js`) are drawn for this project too.

The big tooth is our own sculpture, written as a shader in `art/tooth.html`. Run `python art/serve.py` and open http://127.0.0.1:8003/tooth.html.

## Licences

Checked on 25 December 2026. Everything here may be used in paid client work.

| What | Licence | Remember |
|---|---|---|
| Familjen Grotesk (font). Caprasimo and Figtree in earlier versions | SIL Open Font License | Free for commercial use. The font files may not be sold on their own |
| Phosphor Icons 2.1.1 (icons) | MIT | Free for commercial use. The licence text is in `web/LICENSE-phosphor-icons.txt` and must stay with the icons |
| FastAPI, Uvicorn, SQLAlchemy, tzdata, google-genai, python-dotenv (server) | MIT, BSD, MIT, Apache 2.0, Apache 2.0, BSD | Free for commercial use |
| IP to Country Lite by DB-IP (December 2026) | CC BY 4.0 | Free for commercial use. The page must show a link to DB-IP |
| Mangum, psycopg (online) | MIT, LGPL 3.0 | Free for commercial use. Changes to psycopg itself would have to stay open |
| Drawings, 3D tooth, motion, music | Made for this project | No stock pictures and no outside code library in the page |

Before adding a library or an animation file, check its licence and add a line here.

## Using this code

This is a portfolio project. You are welcome to read it and learn from it. Please ask before you use it in your own product.
