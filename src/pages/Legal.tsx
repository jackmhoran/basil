import type { ReactNode } from 'react'
import { Link, ScrollRestoration } from 'react-router-dom'
import { BackButton } from '../components/BackButton'
import { Logo } from '../components/Layout'
import { SUPPORT_EMAIL } from '../lib/site'

// These pages open signed in or out, so nothing here may use useMe() or the app Layout.

const UPDATED = 'December 19, 2026'
const LINK = 'font-semibold text-ink underline decoration-basil-400 decoration-2 underline-offset-4'

const PAGES = [
  { to: '/terms', label: 'Terms' },
  { to: '/privacy', label: 'Privacy' },
  { to: '/support', label: 'Support' },
]

function Shell({ title, intro, updated, children }: { title: string; intro: ReactNode; updated?: string; children: ReactNode }) {
  return (
    <div className="mx-auto min-h-dvh max-w-xl">
      <ScrollRestoration getKey={(loc) => loc.pathname} />
      <header className="sticky top-0 z-20 flex h-[calc(3.5rem+env(safe-area-inset-top))] items-center bg-paper/80 px-4 pt-[env(safe-area-inset-top)] backdrop-blur-xl backdrop-saturate-150">
        <Link to="/">
          <Logo />
        </Link>
      </header>
      <main className="px-3 pb-6">
        <div className="px-1">
          <BackButton />
          <h1 className="mt-1 text-[28px] leading-tight font-semibold">{title}</h1>
          {updated && <p className="eyebrow mt-2">Last updated {updated}</p>}
          <p className="mt-3 text-[15px] leading-relaxed text-stone-600">{intro}</p>
        </div>
        <div className="mt-5 space-y-2">{children}</div>
      </main>
      <footer className="pb-safe">
        <nav aria-label="About Basil" className="flex justify-center gap-6 pb-8 text-sm font-medium text-stone-500">
          {PAGES.map((p) => (
            <Link key={p.to} to={p.to} className="py-2 hover:text-ink">
              {p.label}
            </Link>
          ))}
        </nav>
      </footer>
    </div>
  )
}

function Section({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="card p-4">
      <h2 className="text-[17px] font-semibold">{title}</h2>
      <div className="mt-2 space-y-2.5 text-[15px] leading-relaxed text-stone-600">{children}</div>
    </section>
  )
}

function List({ children }: { children: ReactNode }) {
  return <ul className="list-disc space-y-1.5 pl-5 marker:text-stone-400">{children}</ul>
}

function Contact() {
  return (
    <>
      {SUPPORT_EMAIL && (
        <p>
          Email us at{' '}
          <a href={`mailto:${SUPPORT_EMAIL}`} className={LINK}>
            {SUPPORT_EMAIL}
          </a>
          .
        </p>
      )}
      <p>
        To flag a person, session or comment, use Report in the app. To change your details, your privacy or your password, or to delete your account, go to
        Settings from your profile.
      </p>
    </>
  )
}

export function Terms() {
  return (
    <Shell title="Terms of use" updated={UPDATED} intro="The rules for using Basil, in plain words. By using Basil you agree to them.">
      <Section title="Who can use Basil">
        <p>You must be at least 13. Keep your password to yourself: you’re responsible for what happens on your account.</p>
      </Section>
      <Section title="Your work is yours">
        <p>You own everything you post. You give Basil permission to store it and show it to the people you’ve chosen to share with, and nothing more.</p>
        <p>That permission ends when you delete the post or your account, apart from the report records described in the privacy policy.</p>
        <p>Only post things you made or have permission to share.</p>
      </Section>
      <Section title="Be decent">
        <p>There is zero tolerance for objectionable content or abusive users. Don’t post or do any of this:</p>
        <List>
          <li>Harassment, bullying, threats or hate</li>
          <li>Nudity or sexual content, and never anything sexual involving minors</li>
          <li>Violence, or encouraging self-harm</li>
          <li>Anything illegal, or that uses someone’s work without permission</li>
          <li>Spam, scams or pretending to be someone else</li>
          <li>Breaking into, overloading or scraping Basil</li>
        </List>
      </Section>
      <Section title="Reporting and blocking">
        <p>You can report any account, session or comment you can see, and block anyone. We review reports and aim to act within 24 hours.</p>
        <p>We can remove content, or suspend or remove accounts, that break these rules.</p>
      </Section>
      <Section title="Leaving">
        <p>You can delete your account in Settings whenever you like.</p>
      </Section>
      <Section title="No guarantees">
        <p>
          Basil is provided as is. We do our best, but we can’t promise it will always work, or that nothing will ever be lost, so keep your own copies of work
          you care about. As far as the law allows, we aren’t liable for losses that come from using Basil.
        </p>
      </Section>
      <Section title="Changes">
        <p>If these terms change, we’ll update this page and the date at the top. If you keep using Basil after that, the new terms apply.</p>
      </Section>
      <Section title="Contact">
        <Contact />
      </Section>
    </Shell>
  )
}

export function Privacy() {
  return (
    <Shell
      title="Privacy policy"
      updated={UPDATED}
      intro="Basil stores what it needs to work, and that’s it. No ads, no analytics, no tracking, and we never sell your data."
    >
      <Section title="What we store">
        <List>
          <li>
            <b className="font-semibold text-ink">Your account:</b> email, password (scrambled, so we can’t read it), name, username, bio, profile photo and time
            zone
          </li>
          <li>
            <b className="font-semibold text-ink">What you post:</b> sessions, projects, tags, photos, video, audio and comments
          </li>
          <li>
            <b className="font-semibold text-ink">What you do with others:</b> snaps, follows, blocks, reports and the notifications they create
          </li>
          <li>
            <b className="font-semibold text-ink">Your iPhone:</b> if you turn on notifications in the app, a device token so they can reach you. It’s stored
            while you’re signed in.
          </li>
        </List>
        <p>If you sign in with Google or Apple, they share your email with us, and your name if they provide it. Google may also include a link to your Google photo.</p>
        <p>Your browser or phone also keeps you signed in and remembers a running timer. We don’t use that to follow you anywhere else.</p>
      </Section>
      <Section title="Who can see it">
        <List>
          <li>Accounts are private by default. Only followers you accept can see your sessions and projects. If you make your account public, anyone signed in can.</li>
          <li>Sessions set to “Only you” stay with you.</li>
          <li>
            Your name, username, bio, profile photo, time zone and follows can be seen by people signed in to Basil, even when your account is private. People
            you’ve blocked can’t open your profile.
          </li>
          <li>Your profile photo is at a public web address, so anyone with that address can open it.</li>
          <li>Photos, video and audio in sessions are private. They open through links that expire after an hour.</li>
          <li>Tags you create can be used by everyone.</li>
          <li>Your email isn’t shown to other people.</li>
          <li>The people who run Basil can look at reports, and at content when it’s needed for safety, to fix a problem or because the law requires it.</li>
        </List>
      </Section>
      <Section title="Who helps us run Basil">
        <List>
          <li>
            <b className="font-semibold text-ink">Supabase</b> hosts the database, sign-in and files.
          </li>
          <li>
            <b className="font-semibold text-ink">Cloudflare</b> serves the website.
          </li>
          <li>
            <b className="font-semibold text-ink">Apple</b> delivers notifications in the iPhone app. They can include a person’s name, a session title or the
            start of a comment.
          </li>
        </List>
        <p>Like any online service, they handle technical details such as your IP address to do that. They may store data in other countries.</p>
      </Section>
      <Section title="Deleting your data">
        <p>
          You can delete a session, project or comment at any time. Deleting your account in Settings removes your account, posts and files right away. A few
          things can stay:
        </p>
        <List>
          <li>
            Reports made by you or about you, with the link to your account removed. For safety they may keep the text that was reported, including the name,
            username and bio if it was a profile.
          </li>
          <li>Tags you created, without your name.</li>
          <li>Backups, for a short time.</li>
        </List>
      </Section>
      <Section title="Your choices">
        <p>In Settings you can edit your details, switch between private and public, and manage blocked accounts. You can turn notifications off in your iPhone’s settings.</p>
      </Section>
      <Section title="Children">
        <p>Basil is for people 13 and over. If you think someone younger has an account, report their profile and we’ll look into it.</p>
      </Section>
      <Section title="Changes">
        <p>If this policy changes, we’ll update this page and the date at the top.</p>
      </Section>
      <Section title="Contact">
        <Contact />
      </Section>
    </Shell>
  )
}

export function Support() {
  return (
    <Shell title="Support" intro="Quick answers to common questions.">
      <Section title="How do I reset my password?">
        <p>On the log in page, type your email and tap “Forgot password?”. We’ll email you a link to set a new one.</p>
        <p>Already logged in? Go to Settings and set a new password under Account.</p>
      </Section>
      <Section title="How do I report something?">
        <p>
          Open the profile or session, tap ⋯ and choose Report. For a comment, tap Report underneath it. We review every report and aim to act within 24 hours.
        </p>
      </Section>
      <Section title="How do I block someone?">
        <p>
          Open their profile or one of their sessions, tap ⋯ and choose Block. They won’t be able to find you or see your sessions, you won’t see them, and any
          follow between you ends. We don’t tell them.
        </p>
        <p>To undo it, go to Settings and look under Blocked accounts.</p>
      </Section>
      <Section title="Who can see my sessions?">
        <p>Accounts start out private, so only followers you accept can see your sessions. You can make your account public in Settings under Privacy.</p>
        <p>You can also set a single session to “Only you”.</p>
      </Section>
      <Section title="How do I delete my account?">
        <p>
          Go to your profile, open Settings and choose Delete account at the bottom. It removes your account, posts and files right away, and it can’t be undone.
        </p>
        <p>
          The{' '}
          <Link to="/privacy" className={LINK}>
            privacy policy
          </Link>{' '}
          lists the few things that can stay, such as reports.
        </p>
      </Section>
      <Section title="How do I change notifications?">
        <p>
          Snaps, comments and follows always show up under the bell in Basil. For alerts on your iPhone, open the iPhone’s Settings app, find Basil and tap
          Notifications.
        </p>
      </Section>
      <Section title="Still stuck?">
        <Contact />
      </Section>
    </Shell>
  )
}
