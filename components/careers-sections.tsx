import {
  Baby,
  Briefcase,
  CalendarDays,
  ChevronDown,
  GraduationCap,
  HeartHandshake,
  HeartPulse,
  Laptop,
  MessageSquare,
  Plane,
  Rocket,
  Target,
  type LucideIcon,
} from "lucide-react";
import Link from "next/link";
import type { ReactNode } from "react";

function Section({
  id,
  eyebrow,
  title,
  intro,
  tone = "light",
  children,
}: {
  id: string;
  eyebrow: string;
  title: string;
  intro?: string;
  tone?: "light" | "white";
  children: ReactNode;
}) {
  return (
    <section
      id={id}
      aria-labelledby={`${id}-title`}
      className={`scroll-mt-16 border-t border-slate-200 ${tone === "white" ? "bg-white" : "bg-slate-50"}`}
    >
      <div className="mx-auto w-full max-w-6xl px-4 py-14 sm:px-6 sm:py-16">
        <p className="text-xs font-semibold uppercase tracking-wider text-indigo-700">{eyebrow}</p>
        <h2 id={`${id}-title`} className="mt-2 text-2xl font-semibold tracking-tight text-slate-950 sm:text-3xl">
          {title}
        </h2>
        {intro && <p className="mt-3 max-w-2xl text-base leading-7 text-slate-600">{intro}</p>}
        <div className="mt-8">{children}</div>
      </div>
    </section>
  );
}

function IconBadge({ icon: Icon }: { icon: LucideIcon }) {
  return (
    <span className="flex size-10 items-center justify-center rounded-lg bg-indigo-50 text-indigo-600 ring-1 ring-inset ring-indigo-600/10">
      <Icon className="size-5" aria-hidden />
    </span>
  );
}

const VALUES = [
  { icon: Rocket, title: "Ship small, ship often", text: "We release changes every week, not every quarter. Small steps are easier to fix." },
  { icon: MessageSquare, title: "Say it plainly", text: "Short messages, clear asks, honest feedback. No decoding needed." },
  { icon: Target, title: "Own the result", text: "If you start something, you see it through. If you're stuck, you say so early." },
  { icon: HeartHandshake, title: "Look out for each other", text: "Nobody should be the only person who knows how something works." },
];

export function CultureSection() {
  return (
    <Section
      id="culture"
      eyebrow="How we work"
      title="Four habits we hold onto"
      intro="We're a small team. These habits keep us calm and moving."
    >
      <ul className="grid gap-4 sm:grid-cols-2">
        {VALUES.map(({ icon, title, text }) => (
          <li key={title} className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
            <IconBadge icon={icon} />
            <h3 className="mt-4 text-base font-semibold text-slate-950">{title}</h3>
            <p className="mt-1 text-sm leading-6 text-slate-600">{text}</p>
          </li>
        ))}
      </ul>
    </Section>
  );
}

const TESTIMONIALS = [
  {
    quote: "I shipped a customer-facing feature in my second week. Nobody made me wait for a sign-off I didn't need.",
    name: "Tomás Reyes",
    role: "Backend Engineer",
  },
  {
    quote: "My manager asks what I need and then actually does something about it. That still surprises me.",
    name: "Amara Okoye",
    role: "Customer Support Lead",
  },
  {
    quote: "Designers sit in on customer calls here. It shows in what we build.",
    name: "Hannah Lindqvist",
    role: "Product Designer",
  },
];

export function TestimonialsSection() {
  return (
    <Section id="people" tone="white" eyebrow="From the team" title="What people say">
      <ul className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {TESTIMONIALS.map(({ quote, name, role }) => (
          <li key={name}>
            <figure className="flex h-full flex-col justify-between rounded-xl border border-slate-200 bg-slate-50 p-5">
              <blockquote className="text-sm leading-6 text-slate-700">&ldquo;{quote}&rdquo;</blockquote>
              <figcaption className="mt-5 flex items-center gap-3">
                <span
                  aria-hidden
                  className="flex size-9 items-center justify-center rounded-full bg-gradient-to-br from-indigo-500 to-violet-600 text-sm font-semibold text-white"
                >
                  {name[0]}
                </span>
                <span className="text-sm">
                  <span className="block font-medium text-slate-950">{name}</span>
                  <span className="block text-slate-500">{role}</span>
                </span>
              </figcaption>
            </figure>
          </li>
        ))}
      </ul>
    </Section>
  );
}

const BENEFITS = [
  { icon: Laptop, title: "Work from anywhere", text: "Remote-friendly, with a home office stipend." },
  { icon: HeartPulse, title: "Health cover", text: "Medical, dental and vision for you." },
  { icon: CalendarDays, title: "25 days off", text: "Plus public holidays. We expect you to take them." },
  { icon: GraduationCap, title: "Learning budget", text: "Books, courses and conferences, up to $1,500 a year." },
  { icon: Baby, title: "Parental leave", text: "16 weeks of paid leave for any new parent." },
  { icon: Plane, title: "Twice-a-year meetups", text: "We fly everyone in to meet in person." },
];

export function BenefitsSection() {
  return (
    <Section id="benefits" eyebrow="Perks" title="What you get" intro="The basics, done properly.">
      <ul className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {BENEFITS.map(({ icon, title, text }) => (
          <li key={title} className="flex gap-4 rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
            <IconBadge icon={icon} />
            <div>
              <h3 className="text-sm font-semibold text-slate-950">{title}</h3>
              <p className="mt-1 text-sm leading-6 text-slate-600">{text}</p>
            </div>
          </li>
        ))}
      </ul>
    </Section>
  );
}

const PROCESS = [
  { title: "Apply", text: "Fill in a short form. It takes about five minutes. A person reads every application." },
  { title: "Intro call", text: "A 30-minute chat about you, the role and what you want next." },
  { title: "Working session", text: "You and the team work through a real problem together. One hour, no puzzles." },
  { title: "Decision", text: "You hear from us within three working days of your last conversation." },
];

export function ProcessSection() {
  return (
    <Section
      id="process"
      tone="white"
      eyebrow="Hiring process"
      title="Four steps, about two weeks"
      intro="You'll always know where you stand. You can check your status any time with your email."
    >
      <ol className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
        {PROCESS.map(({ title, text }, index) => (
          <li key={title} className="relative rounded-xl border border-slate-200 bg-slate-50 p-5">
            <span className="flex size-8 items-center justify-center rounded-full bg-indigo-600 text-sm font-semibold text-white">
              {index + 1}
            </span>
            <h3 className="mt-4 text-base font-semibold text-slate-950">{title}</h3>
            <p className="mt-1 text-sm leading-6 text-slate-600">{text}</p>
          </li>
        ))}
      </ol>
    </Section>
  );
}

const FAQS: { question: string; answer: ReactNode }[] = [
  {
    question: "How long does hiring take?",
    answer: "Most people finish in about two weeks. We'll tell you if it's going to take longer.",
  },
  {
    question: "Is every role remote?",
    answer: "No. Each job page says whether the role is remote, hybrid or on-site, and where.",
  },
  {
    question: "Which resume formats can I upload?",
    answer: "PDF or DOCX, up to 5 MB.",
  },
  {
    question: "Can I apply to more than one role?",
    answer: "Yes. Send a separate application for each role you want.",
  },
  {
    question: "Do you sponsor visas?",
    answer: "Sometimes. The application asks about work authorization, so we can plan early.",
  },
  {
    question: "How do I check on my application?",
    answer: (
      <>
        Use the{" "}
        <Link href="/status" className="font-medium text-indigo-700 underline underline-offset-2">
          status page
        </Link>{" "}
        and enter the email you applied with.
      </>
    ),
  },
];

export function FaqSection() {
  return (
    <Section id="faq" eyebrow="FAQ" title="Questions people ask">
      <div className="max-w-3xl divide-y divide-slate-200 rounded-xl border border-slate-200 bg-white shadow-sm">
        {FAQS.map(({ question, answer }) => (
          <details key={question} className="group px-5">
            <summary className="flex cursor-pointer list-none items-center justify-between gap-4 py-4 text-sm font-medium text-slate-950 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-indigo-600 [&::-webkit-details-marker]:hidden">
              {question}
              <ChevronDown
                className="size-4 shrink-0 text-slate-500 transition-transform group-open:rotate-180 motion-reduce:transition-none"
                aria-hidden
              />
            </summary>
            <p className="pb-4 text-sm leading-6 text-slate-600">{answer}</p>
          </details>
        ))}
      </div>
    </Section>
  );
}

// lucide-react no longer ships brand icons, so these are inline glyphs.
const SOCIAL_LINKS = [
  {
    label: "TalentDesk on LinkedIn",
    href: "https://www.linkedin.com/company/talentdesk",
    path: "M20.447 20.452h-3.554v-5.569c0-1.328-.027-3.037-1.852-3.037-1.853 0-2.136 1.445-2.136 2.939v5.667H9.351V9h3.414v1.561h.046c.477-.9 1.637-1.85 3.37-1.85 3.601 0 4.267 2.37 4.267 5.455v6.286zM5.337 7.433c-1.144 0-2.063-.926-2.063-2.065 0-1.138.92-2.063 2.063-2.063 1.14 0 2.064.925 2.064 2.063 0 1.139-.925 2.065-2.064 2.065zm1.782 13.019H3.555V9h3.564v11.452zM22.225 0H1.771C.792 0 0 .774 0 1.729v20.542C0 23.227.792 24 1.771 24h20.451C23.2 24 24 23.227 24 22.271V1.729C24 .774 23.2 0 22.222 0h.003z",
  },
  {
    label: "TalentDesk on X (Twitter)",
    href: "https://x.com/talentdesk",
    path: "M18.901 1.153h3.68l-8.04 9.19L24 22.846h-7.406l-5.8-7.584-6.638 7.584H.474l8.6-9.83L0 1.154h7.594l5.243 6.932ZM17.61 20.644h2.039L6.486 3.24H4.298Z",
  },
  {
    label: "TalentDesk on GitHub",
    href: "https://github.com/talentdesk",
    path: "M12 .297c-6.63 0-12 5.373-12 12 0 5.303 3.438 9.8 8.205 11.385.6.113.82-.258.82-.577 0-.285-.01-1.04-.015-2.04-3.338.724-4.042-1.61-4.042-1.61C4.422 18.07 3.633 17.7 3.633 17.7c-1.087-.744.084-.729.084-.729 1.205.084 1.838 1.236 1.838 1.236 1.07 1.835 2.809 1.305 3.495.998.108-.776.417-1.305.76-1.605-2.665-.3-5.466-1.332-5.466-5.93 0-1.31.465-2.38 1.235-3.22-.135-.303-.54-1.523.105-3.176 0 0 1.005-.322 3.3 1.23.96-.267 1.98-.399 3-.405 1.02.006 2.04.138 3 .405 2.28-1.552 3.285-1.23 3.285-1.23.645 1.653.24 2.873.12 3.176.765.84 1.23 1.91 1.23 3.22 0 4.61-2.805 5.625-5.475 5.92.42.36.81 1.096.81 2.22 0 1.606-.015 2.896-.015 3.286 0 .315.21.69.825.57C20.565 22.092 24 17.592 24 12.297c0-6.627-5.373-12-12-12",
  },
  {
    label: "TalentDesk on YouTube",
    href: "https://www.youtube.com/@talentdesk",
    path: "M23.498 6.186a3.016 3.016 0 0 0-2.122-2.136C19.505 3.545 12 3.545 12 3.545s-7.505 0-9.377.505A3.017 3.017 0 0 0 .502 6.186C0 8.07 0 12 0 12s0 3.93.502 5.814a3.016 3.016 0 0 0 2.122 2.136c1.871.505 9.376.505 9.376.505s7.505 0 9.377-.505a3.015 3.015 0 0 0 2.122-2.136C24 15.93 24 12 24 12s0-3.93-.502-5.814zM9.545 15.568V8.432L15.818 12l-6.273 3.568z",
  },
];

function SocialLinks() {
  return (
    <ul aria-label="Social media" className="mt-5 flex items-center gap-2">
      {SOCIAL_LINKS.map(({ label, href, path }) => (
        <li key={label}>
          <a
            href={href}
            target="_blank"
            rel="noopener noreferrer"
            aria-label={label}
            title={label}
            className="flex size-9 items-center justify-center rounded-lg border border-slate-200 bg-white text-slate-500 transition-colors hover:border-indigo-300 hover:bg-indigo-50 hover:text-indigo-700 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-indigo-600 motion-reduce:transition-none"
          >
            <svg viewBox="0 0 24 24" fill="currentColor" className="size-4" aria-hidden focusable="false">
              <path d={path} />
            </svg>
          </a>
        </li>
      ))}
    </ul>
  );
}

export function SiteFooter() {
  const columns = [
    {
      title: "Careers",
      links: [
        { href: "#roles", label: "Open roles" },
        { href: "#culture", label: "How we work" },
        { href: "#benefits", label: "Perks" },
        { href: "#process", label: "Hiring process" },
      ],
    },
    {
      title: "Candidates",
      links: [
        { href: "/status", label: "Check your status" },
        { href: "#faq", label: "FAQ" },
      ],
    },
    {
      title: "Team",
      links: [{ href: "/login", label: "Staff login" }],
    },
  ];

  return (
    <footer className="border-t border-slate-200 bg-white">
      <div className="mx-auto grid w-full max-w-6xl gap-10 px-4 py-12 sm:px-6 md:grid-cols-2 lg:grid-cols-[1.5fr_repeat(3,1fr)]">
        <div>
          <Link href="/" className="flex items-center gap-2 font-semibold tracking-tight text-slate-950">
            <span className="flex size-8 items-center justify-center rounded-lg bg-gradient-to-br from-indigo-500 to-violet-600 text-white shadow-sm">
              <Briefcase className="size-4" aria-hidden />
            </span>
            TalentDesk
          </Link>
          <p className="mt-3 max-w-xs text-sm leading-6 text-slate-500">
            A small, remote-friendly team making hiring less painful.
          </p>
          <SocialLinks />
        </div>
        {columns.map(({ title, links }) => (
          <nav key={title} aria-label={title}>
            <h2 className="text-xs font-semibold uppercase tracking-wider text-slate-950">{title}</h2>
            <ul className="mt-3 space-y-2">
              {links.map(({ href, label }) => (
                <li key={label}>
                  <Link href={href} className="text-sm text-slate-600 hover:text-indigo-700">
                    {label}
                  </Link>
                </li>
              ))}
            </ul>
          </nav>
        ))}
      </div>
      <div className="border-t border-slate-200">
        <p className="mx-auto w-full max-w-6xl px-4 py-5 text-xs text-slate-500 sm:px-6">
          &copy; TalentDesk. All rights reserved.
        </p>
      </div>
    </footer>
  );
}
