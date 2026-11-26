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

Everything M16 adds is in `app/api/mobile/` and `lib/mobile/`. Each change to an existing file has an `M16` / `MOB-` comment and its own commit:

| Commit | What | Effect on the web |
|---|---|---|
| `M16a(auth): share the account writes …` | Moves code out of `app/(auth)/actions.ts` and `app/(app)/profile/actions.ts` into `lib/auth/sign-in.ts` and `lib/data/users.ts`; splits `loadViewer` out of `getViewer`; adds `retryAfterSec` to `AppError` | None: the same code, called from a new place |
| `M16a(mobile): sign-in and account routes …` | The new files; the `github-app` token purpose; the callback's no-cookie branch for it | The browser's GitHub link works as before |

To take the mobile API out, revert the second commit (the routes disappear; nothing on the web uses them). Reverting the first as well returns the web code to its pre-M16 shape.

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
- **Later phases:** the DAL reads call `requireViewer()`, which reads the cookie. M16b decides how a route hands them the token's viewer (Q-65).

## Tasks

| # | Task | Commit |
|---|---|---|
| T1 | Share the web's account writes: `checkPassword`, `requestResetLink`, `setPasswordWithToken` (`lib/auth/sign-in.ts`); `changeOwnPassword`, `revokeOwnSessions`, `unlinkOwnGithub` (`lib/data/users.ts`); `loadViewer` (`lib/auth/session.ts`); `AppError.retryAfterSec` | M16a(auth) |
| T2 | `lib/mobile/session.ts` (token, `getMe`), `lib/mobile/route.ts` (wrappers, error shape) | M16a(mobile) |
| T3 | The 9 routes of MOB-01–03; `github-app` state and the callback branch | M16a(mobile) |
| T4 | `tests/integration/mobile-api.test.ts` | M16a(mobile) |
| T5 | Docs: 01 §4 and §7.16, 02 §4.7, 06 §3, 09 §4 and §9, PROGRESS | M16a(mobile) |
| T6–T9 | M16b–M16e, each planned here before it starts | — |

## Validation checklist (human)

- [ ] With the app pointed at this server, a student signs in, sees their name, roll number, programme, batch and section, and signs out.
- [ ] A faculty account is told to use the web LMS.
- [ ] Six wrong passwords in a row block the seventh try on both the app and the website for that email.
- [ ] "Forgot password" in the app sends the email. The link, opened on the phone, sets a new password.
- [ ] Changing the password in the app signs the student out of the website, and the app stays signed in.
- [ ] "Sign out everywhere" in the app signs out the website too.
- [ ] Linking GitHub from the app shows GitHub's consent, then the profile shows the login. The website's own link button still works.
