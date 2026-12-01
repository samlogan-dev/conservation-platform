# Researcher preview: invitation kit

Before sending: add each invitee's email to the Access policy "Invited researchers
(conservation preview)" (see `docs/deploy.md` → Access). Otherwise their PIN login is refused.

## Draft email

**Subject:** Early look: a monthly threatened-species report built from ALA data. Would you
tell me what's wrong with it?

Hi [name],

I've been building a tool that reads the Atlas of Living Australia's occurrence records for
every nationally threatened taxon and flags what might deserve a researcher's attention each
month:

- species that have gone quiet
- range contractions
- species being recorded less often for the recording effort where they live
- bioregions where several species are moving together
- unusual records

Every flag shows the figures and the method behind it. It started as my UTS Honours project, and
I'm now trying to make it genuinely useful to people like you, which is why I'm asking.

It's an invite-only preview: https://conservation-preview.samlogan.workers.dev

Sign in with this email address; you'll be sent a one-time code. The data is frozen at 30
September 2026.

I'd value 20 minutes of your time on four questions:

1. Look up two species, or a bioregion, you know well. Are the flags right? What's missing or
   misleading?
2. Which of the five findings would you actually use, and for what decision or report?
3. What would you need to see before citing a figure from it?
4. What would make you come back every month?

The quickest way to answer is the "Comment" button on any finding, species or bioregion page.
It records exactly what you were looking at. Email replies are just as welcome.

The preview runs until [date, about 3 weeks out]. Please don't share the link or circulate the
findings yet: the method hasn't been reviewed by the people who know these species best, which
is you.

Thanks,
Sam

## Notes for Sam

- **Track replies** in the `feedback.entries` table (query in `docs/deploy.md`); `access_email`
  shows who wrote each one. Triage weekly: data issue / method issue / missing feature / UX.
- **Expect the Koala question.** Its listed concept has only 8 records since 2015 (see the plan's
  status notes). Have an answer ready, or fix it before sending.
- **Decide before sending** whether you'll quote anyone's feedback publicly. If yes, say so in
  the email and ask permission. The site's About page says feedback is used to improve the
  platform and personal details are never shown publicly.
