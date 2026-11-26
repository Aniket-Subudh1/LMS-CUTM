# M16 · Mobile API: JSON routes for the student mobile app

| | |
|---|---|
| Depends on | M14 |
| Requirements | MOB-01 … MOB-07 (new, 01 §7.16); MOB-08 stays out |
| Approved by | **Swagat, 26 Nov 2026** (owner request; recorded in PROGRESS §3 Q-13 and 01 §4) |
| Release | after R1 |
| Packages added | — |
| Env vars added | — |
| Collections | — (one Redis key family, `mobile-revoked:<jti>`) |
| Components introduced | — |

## Goal

The student mobile app (`lms-student-app`, Expo/React Native) needs a JSON API. The web LMS has none for students: its pages are Server Components and its writes are Server Actions. Server Actions use per-build IDs and a cookie, so a native app cannot call them. M16 adds 61 routes under `/api/mobile/v1` (59 without the devices pair). The app's `docs/05-API-CONTRACT.md` is their contract. Each route is a thin layer over the DAL functions and access rules the web pages already use, so web and app can never disagree about a mark, a deadline or who may see what.

## Rollback

Everything M16 adds is in `app/api/mobile/` and `lib/mobile/`. Each change to an existing file carries an `M16` / `MOB-` comment, on branch `m16-mobile-api`:

| Commit | What | Effect on the web |
|---|---|---|
| `M16a(auth): share the account writes …` | Moves code out of `app/(auth)/actions.ts` and `app/(app)/profile/actions.ts` into `lib/auth/sign-in.ts` and `lib/data/users.ts`. Splits `loadViewer` out of `getViewer`. Adds `retryAfterSec` to `AppError` | None: the same code, called from a new place |
| `M16a(mobile): sign-in and account routes …` | The 9 auth routes; the `github-app` token purpose; the callback's no-cookie branch for it | The browser's GitHub link works as before |
| `M16b(web): let the DAL and student actions serve the mobile API` | `getViewer()` falls back to the app's bearer token when there is no cookie. `refreshPage()` replaces `refresh()` in the 7 actions the app calls. `listMyOfferings` gets an optional `status` filter. The test helper's `headers()` can carry a token | None: browsers send no bearer token; `refreshPage()` calls `refresh()` outside the mobile API; the filter is off unless given |
| `M16b–e(mobile): the other 50 routes …` | The 50 routes, `lib/mobile/{shapes,attempt}.ts`, the wrapper's params and redirects, tests | None |

To take the mobile API out, revert the two `(mobile)` commits: the routes disappear and nothing on the web uses them. Reverting the `(web)` and `(auth)` commits as well returns the web code to its pre-M16 shape.

## Decisions (Swagat, 26 Nov 2026)

1. **Base path `/api/mobile/v1`.** It is versioned because installed apps stay on old versions for months. `proxy.ts` already lets `/api/` through.
2. **Students only.** Sign-in refuses every other role with 403 "Use the web LMS." A token stops working if the account loses the `student` role.
3. **Phases follow the app's milestones:**

   | Phase | Routes | Count |
   |---|---|---|
   | M16a | Auth and account | 9 |
   | M16b | Home, courses, content, files | 13 |
   | M16c | Live and meetings | 10 |
   | M16d | Assessments and tests | 15 |
   | M16e | Marks, projects, links, notifications | 12 |

   The devices pair (MOB-08, push notifications) stays out until approved.

## Design

- **Token.** An iron-session seal of `{ purpose: 'mobile', uid, sv, jti, exp }` with `SESSION_PASSWORD`, living 12 h like the cookie (09 §9). Every request runs `loadViewer(uid, sv)`, the same check as the cookie (active account, current `sessionVersion`). So "Sign out everywhere" and a password change, from the web or the app, end both kinds of session.
- **One device's sign-out** puts the `jti` in Redis (`mobile-revoked:<jti>`) until the token's `exp`. The web process stays stateless (S8).
- **Token kinds cannot be swapped.** The `purpose` literal keeps a mobile token from being used as a reset link, and a reset or GitHub state from being used as a token. The web cookie has no `purpose` at all.
- **Errors.** `lib/mobile/route.ts` maps `AppError` to `{ code, message, fieldErrors? }`, with one message per field (the app's contract) and `Retry-After` on 429. The contract has no `CONFLICT`, so it is sent as 409 `CLOSED`. Unknown errors are logged with an `errorId` (04 §7).
- **Limits** are the web's own (`login`, `login-ip`, `reset`, `reset-ip`; 09 §4). The app and the page share each counter.
- **GitHub from the app.** `/me/github/link` seals a 10-minute `github-app` state. The app's browser has no LMS cookie, so `/api/auth/github/callback` takes that state's user (still checked against `sessionVersion`), where a `github` state still needs the browser's session.
- **Not in M16a:** CORS for the app's web build (Q-64).
- **M16b–e reuse, not copies (Q-65, decided 26 Nov 2026):**
  - `getViewer()` reads the app's bearer token when a request has no cookie. Every DAL read and access check then serves the app unchanged.
  - Every student write is the web's own Server Action, called as a function from the route (`unwrap` maps its `ActionResult`).
  - `refresh()` throws in a route handler, after the write. The 7 actions the app calls use `refreshPage()` (`lib/action.ts`), which skips it only inside the mobile API (`fromMobileApi`, an `AsyncLocalStorage`).
  - The wrapper turns `notFound()` into 404 and `requireViewer()`'s redirects into 401 (to sign-in) or 404. Actions that end in `redirect()` (start an attempt, hand in, open a test link) are run with `redirectOf`, then the route reads the id it needs.
  - So no rule (access, deadlines, limits, marks) is written twice.
- **Phase counts as built:** M16b 13, M16c 10, M16d 15, M16e 12. With M16a's 9 that makes 59 endpoints in 58 route files; `/assessments/:id/files` serves GET and POST.

## Tasks

| # | Task | Commit |
|---|---|---|
| T1 | Share the web's account writes: `checkPassword`, `requestResetLink`, `setPasswordWithToken` (`lib/auth/sign-in.ts`); `changeOwnPassword`, `revokeOwnSessions`, `unlinkOwnGithub` (`lib/data/users.ts`); `loadViewer` (`lib/auth/session.ts`); `AppError.retryAfterSec` | M16a(auth) |
| T2 | `lib/mobile/session.ts` (token, `getMe`), `lib/mobile/route.ts` (wrappers, error shape) | M16a(mobile) |
| T3 | The 9 routes of MOB-01–03; `github-app` state and the callback branch | M16a(mobile) |
| T4 | `tests/integration/mobile-api.test.ts` | M16a(mobile) |
| T5 | Docs: 01 §4 and §7.16, 02 §4.7, 06 §3, 09 §4 and §9, PROGRESS | M16a(mobile) |
| T6 | `getViewer` token fallback, `refreshPage`, the `status` filter, the test helper | M16b(web) |
| T7 | M16b–M16e routes, `lib/mobile/shapes.ts` and `attempt.ts`, `tests/integration/mobile-routes.test.ts` | M16b–e(mobile) |
| T8 | Docs: 01 §7.16, 02 §4.7, 06 §3, 09 §9, this file, PROGRESS | M16b–e(mobile) |

## Validation checklist (human)

- [ ] With the app pointed at this server, a student signs in, sees their name, roll number, programme, batch and section, and signs out.
- [ ] A faculty account is told to use the web LMS.
- [ ] Six wrong passwords in a row block the seventh try on both the app and the website for that email.
- [ ] "Forgot password" in the app sends the email. The link, opened on the phone, sets a new password.
- [ ] Changing the password in the app signs the student out of the website, and the app stays signed in.
- [ ] "Sign out everywhere" in the app signs out the website too.
- [ ] Linking GitHub from the app shows GitHub's consent, then the profile shows the login. The website's own link button still works.
- [ ] Home, My courses, a course's tabs and a lesson match what the website shows the same student. A video plays, and a document opens.
- [ ] A live class joins from the phone. Raising a hand and answering a poll show on the teacher's screen.
- [ ] A quiz starts, saves, hands in, and its result appears once published. A proctored test counts the app going to the background as a warning.
- [ ] Marks, grade sheets, the project board (moving one's own task) and notifications match the website.
- [ ] On the website, as a student and as a teacher: completing a lesson, answering a poll, moving a task, "Mark all read" and requesting a scorecard still refresh the page as before.
