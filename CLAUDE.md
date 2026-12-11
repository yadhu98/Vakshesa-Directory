# Vakshesa Directory

Main apps: `backend/` (Express + TypeScript, port 5001) and `mobile-reactjs/` (React, port 3000).
`admin/` is a legacy web admin and low priority: admin features belong in mobile-reactjs (More → Admin).

## Every new feature must be taught to the assistant (Sahayi)

The accessibility assistant in `mobile-reactjs/src/assistant/` must be able to do anything a member can do by hand.
When you add or change a feature, in the same change:

1. Add skills in `src/assistant/skills/<feature>.ts` with `registerSkills(...)`, and import the file in `skills/index.ts`.
   Skills run in the browser as the signed-in member; mark admin-only ones `adminOnly`, and give anything that
   changes data or contacts someone a `confirm`.
2. Add any new screen to `src/assistant/routes.ts` (English and everyday Malayalam title; use the words people
   say, e.g. "ഫാമിലി ട്രീ", not formal Malayalam).
3. Add the words people would use for it to `src/assistant/lexicon.ts` (English, Malayalam script and Manglish),
   and phrases to `src/assistant/understand.test.ts`.
4. Run `CI=true npx react-scripts test --watchAll=false src/assistant` in `mobile-reactjs/`.

## Notes

- Without `STORAGE_MODE=mongodb` the backend keeps data in memory; it is lost on every restart.
- Test logins: see `backend/.env.example` and the dev seed in `backend/src/index.ts` (development only).
