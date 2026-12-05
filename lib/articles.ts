export type ArticleBlock =
  | { type: "p"; text: string }
  | { type: "h2"; text: string }
  | { type: "quote"; text: string };

export interface Article {
  slug: string;
  title: string;
  dek: string;
  category: string;
  author: string;
  authorRole: string;
  published: string;
  body: ArticleBlock[];
}

const WORDS_PER_MINUTE = 215;

export function readingMinutes(article: Article): number {
  const words = article.body.reduce((total, block) => total + block.text.split(/\s+/).filter(Boolean).length, 0);
  return Math.max(1, Math.round(words / WORDS_PER_MINUTE));
}

export function formatPublished(published: string): string {
  return new Intl.DateTimeFormat("en-US", { month: "long", day: "numeric", year: "numeric", timeZone: "UTC" }).format(
    new Date(`${published}T00:00:00Z`),
  );
}

export function articleMeta(article: Article): string {
  return `${article.category} · ${readingMinutes(article)} min read · ${article.author}`;
}

const p = (text: string): ArticleBlock => ({ type: "p", text });
const h2 = (text: string): ArticleBlock => ({ type: "h2", text });
const quote = (text: string): ArticleBlock => ({ type: "quote", text });

export const ARTICLES: Article[] = [
  {
    slug: "small-pull-requests-are-a-kindness",
    title: "Small pull requests are a kindness",
    dek: "A 61-file review taught me what the size of a change does to the person reading it.",
    category: "Engineering",
    author: "Priya Raman",
    authorRole: "Staff Engineer",
    published: "2026-11-18",
    body: [
      p(
        "Last spring I reviewed a pull request with 61 changed files. I read the first six carefully, skimmed the next twenty, and approved the rest on trust. Two weeks later, a file I never opened caused an outage. The author had done good work. I had done a bad review, and the size of the change made that almost certain.",
      ),
      p(
        "Since then our team has treated pull request size as a courtesy to the reviewer, the same way you would not send a colleague a forty-page document at five on a Friday and ask for thoughts by Monday.",
      ),
      h2("What a reviewer can actually hold in their head"),
      p(
        "Review quality drops sharply once a change stops fitting in one sitting. Past a few hundred lines, people stop asking whether the design is right and start checking whether the syntax looks fine. Those are different jobs, and only the first one catches the expensive mistakes.",
      ),
      p(
        "Our working limit is about 300 changed lines, not counting generated files and lockfiles. It is not a rule that blocks a merge. It is a prompt to ask whether the change has two ideas in it, because it usually does.",
      ),
      h2("How we cut work down"),
      p(
        "The trick is to separate changes by what they ask of the reader. A rename touching forty files needs a quick scan and a green test run. A new retry policy needs real thought. Put them in the same pull request and the reviewer has to give the rename the same attention as the retry policy, or give the retry policy the same attention as the rename. Neither is good.",
      ),
      p("Here is what we do most weeks:"),
      p(
        "Move code first, change it second. If a function needs to live somewhere else and also behave differently, that is two pull requests. The first shows a pure move that a reviewer can verify by eye. The second shows the behavior change as a small, readable diff.",
      ),
      p(
        "Land the plumbing behind a flag or an unused code path. A new database column, a new API field and a new component can all merge before anything uses them. When the feature finally turns on, the pull request that does it is tiny.",
      ),
      p(
        "Write the description for someone who was not in the room. Say what changed, why now, and what you are unsure about. If you are unsure about one function, say which one. Reviewers appreciate being pointed at the right place.",
      ),
      h2("What we gave up"),
      p(
        "Small pull requests are not free. You write more descriptions. You sometimes merge code that looks pointless until a later change arrives. Context is spread across five threads instead of one, and new teammates occasionally ask where the real change is.",
      ),
      p(
        "We handle that with a short tracking note, usually a checklist in the first pull request or the ticket, listing the planned steps. It takes five minutes to write and saves the question later.",
      ),
      p(
        "There is also a real cost for the author. Splitting work after you have written it all is tedious, and it is tempting to skip. The fix is to split as you go. Commit in the order you would want to review, and opening five pull requests from one branch becomes a matter of cherry-picking rather than archaeology.",
      ),
      h2("What changed for us"),
      p(
        "Median time to first review fell from about a day to a few hours, mostly because nobody puts off opening a small diff. Reverts got cheaper too. When something does break, the culprit is a 120-line change, and the person on call can read it in the time it takes the deploy to finish.",
      ),
      quote(
        "A review is a conversation about a decision. Make the decision small enough to have a conversation about.",
      ),
      p(
        "I still have the 61-file pull request bookmarked. I do not look at it to feel bad. I look at it to remember that the author asked me, in the description, to please look closely at one particular file. I hadn't. A smaller change would have made that request easy to honor.",
      ),
    ],
  },
  {
    slug: "same-questions-for-every-candidate",
    title: "Why we ask every candidate the same questions",
    dek: "Structured interviews feel stiff at first. After a year, we can't imagine going back.",
    category: "Interviewing",
    author: "Marcus Hale",
    authorRole: "Engineering Manager",
    published: "2026-10-27",
    body: [
      p(
        "For my first few years as a manager I ran interviews by feel. I would read the resume, pick something interesting, and follow the conversation wherever it went. I thought I was good at it. Then I looked back at my notes on twenty hires and noticed something uncomfortable: the people I rated highest were mostly the people I had chatted with most easily.",
      ),
      p(
        "That is not a measure of how well someone will do the job. It is a measure of how much they sound like me. We changed our process a year ago, and the main change was simple. Every candidate for a given role gets the same questions, in the same order, scored against the same written criteria.",
      ),
      h2("What we write down before the first interview"),
      p(
        "Before a role opens, the hiring team agrees on three or four things the person must be good at. For a backend engineer that might be debugging unfamiliar code, explaining tradeoffs to someone less technical, and writing a change that someone else can maintain. Each gets a short description of what a strong answer looks like and what a weak one looks like.",
      ),
      p(
        "This takes about an hour and it is the hardest part. Teams discover they disagree about what the job is. Better to find that out before you have a candidate in the room.",
      ),
      h2("Same questions, different conversations"),
      p(
        "People assume structure means reading from a script like a call center. It doesn't. The questions are fixed, but the follow-ups are yours. If a candidate describes a production incident, you ask what they would do differently. If they give a thin answer, you ask for an example. The structure sets the starting line, not the whole race.",
      ),
      p(
        "What it removes is the drift. Without it, one candidate gets a warm hour about distributed systems and the next gets a rushed twenty minutes about a gap on their resume. Those two people are not being measured against each other. They are being measured against how the interviewer felt that day.",
      ),
      h2("Scoring before talking"),
      p(
        "Each interviewer submits a written scorecard before the debrief. Ratings go against the criteria, with a sentence of evidence for each. Nobody sees anyone else's scores until all are in.",
      ),
      p(
        "This stops the most senior or loudest person from setting the tone. In one debrief last year, four of five interviewers had quietly rated a candidate poorly on communication. If we had gone around the table in the usual way, the first person to say \"I thought she was great\" might have ended the discussion. Instead we saw the disagreement on paper and asked what each of us had observed.",
      ),
      h2("What it costs"),
      p(
        "It is slower to set up, and some candidates find the first conversation more formal than they expected. We tell them upfront what to expect, including the topics we will cover, and we give them the interview format in the invite. Most say they prefer knowing.",
      ),
      p(
        "It also takes discipline. An interviewer who is enjoying a tangent has to cut it short and move to the next question. That feels rude for about a week and then it feels like fairness.",
      ),
      quote(
        "If two people interview for the same job, they should be asked to show the same things.",
      ),
      h2("What we saw"),
      p(
        "We have not run a controlled study and I will not claim one. What I can say is that our debriefs got shorter, our disagreements got more specific, and the share of offers going to people who would have been filtered out by a resume skim went up. Two of our strongest engineers came from careers that did not look like ours on paper.",
      ),
      p(
        "If you are curious how this shows up inside TalentDesk, scorecards are a first-class part of the product. Ratings from one to five on each criterion, a recommendation, and a written summary. Hiring managers fill them in before anyone discusses the candidate. We built what we wished we had been using.",
      ),
    ],
  },
  {
    slug: "publishing-the-salary-range",
    title: "We publish the salary range. Here is how we set it.",
    dek: "How we decide what a role pays, and why we put the number in the job post.",
    category: "Compensation",
    author: "Rachel Nguyen",
    authorRole: "Head of Talent",
    published: "2026-09-30",
    body: [
      p(
        "Every open role on our careers page shows a salary range. Not \"competitive\" and not \"depends on experience,\" but two numbers. People sometimes ask whether this makes negotiation harder. It makes it shorter, and I think fairer.",
      ),
      p(
        "I want to describe how we get to those numbers, because the number itself matters less than the way it was reached.",
      ),
      h2("Start with the role, not the person"),
      p(
        "A pay range belongs to a role. When we open a position, we describe the scope: what the person will own, how much judgment the work needs, who they will support. Then we place that scope against a small set of levels we use across the company. Each level has a band.",
      ),
      p(
        "The mistake I used to see at other companies was setting the range after a promising candidate appeared. That makes the range a reflection of one person's last salary, and last salaries carry every earlier inequity forward.",
      ),
      h2("Where the bands come from"),
      p(
        "We look at published survey data for comparable roles and sizes of company, and we adjust it for our own constraints. We are a small team that can't match the largest employers on cash, so we aim for the middle of the market and try to be better at everything around the cash: clear growth paths, flexible schedules, time to do careful work.",
      ),
      p(
        "Location is the hard part. We have people in several countries and cities with very different costs of living. We use two zones for the US and a separate approach elsewhere, and we state the zone in the job post. I will not pretend any geographic scheme is perfect. What I can say is that ours is written down, and anyone on the team can read how their number was derived.",
      ),
      h2("Why the range is public"),
      p(
        "A hidden range gives an advantage to whoever is better at negotiating, and negotiation skill is not evenly distributed. It correlates with confidence, with having a friend who already works somewhere similar, with having been told you could ask. Publishing the range takes that edge away.",
      ),
      p(
        "It also saves time on both sides. A candidate who needs more than the top of the band can tell us in the first call, and neither of us spends three weeks on a process that was never going to work.",
      ),
      h2("Where in the band someone lands"),
      p(
        "Within a band, placement comes from evidence in the interview, not from how hard someone pushes. If a candidate demonstrates they are already working at the next level, they start higher in the band. We write down why, using the same scorecard criteria every other candidate was assessed on.",
      ),
      p(
        "When an offer goes out, the hiring manager and I check it against what current teammates at that level are paid. If an offer would put a new hire above a colleague doing the same work, we stop and look at the colleague first. More than once, that check has led to a raise for someone already here.",
      ),
      quote(
        "If we are not willing to explain a number to the whole team, it is probably the wrong number.",
      ),
      h2("What we are still working on"),
      p(
        "Equity and bonus are less transparent than base pay, and I would like that to change. Our review cycle for existing staff lags behind our hiring bands, which means new hires can edge ahead of people who joined two years ago. We now review bands every six months, and we adjust existing salaries when the bands move, not only at promotion.",
      ),
      p(
        "If you apply here and think the range for a role is wrong, tell us. It is useful to hear, and we have changed ranges because of it.",
      ),
    ],
  },
  {
    slug: "what-support-taught-us-about-status-updates",
    title: "What support taught us about status updates",
    dek: "Candidates rarely complain about bad news. They complain about silence.",
    category: "Candidate communication",
    author: "Amara Okoye",
    authorRole: "Customer Support Lead",
    published: "2026-08-21",
    body: [
      p(
        "Before I ran support at TalentDesk, I spent years on the phones for a logistics company. One lesson from that job followed me here: a customer who knows their parcel is delayed is annoyed. A customer who doesn't know where their parcel is, is furious. The delay is the same. The difference is silence.",
      ),
      p(
        "Job applicants live in that silence more than almost anyone. They send an application and then wait, sometimes for weeks, with no way of knowing whether a human has seen it. When we started building the status page and candidate portal, I asked to be in the room, because I had seen what that silence does.",
      ),
      h2("Three questions people actually have"),
      p(
        "When we went through the messages candidates sent to hiring teams, almost all of them were one of three questions. Did you get my application? Where am I in the process? When will I hear something?",
      ),
      p(
        "None of those requires a person to answer. They need a system that tells the truth in plain words. So the first thing a candidate sees after applying is a confirmation, and the second is a page they can return to at any time that shows the current stage.",
      ),
      h2("Say the stage name the way a person would"),
      p(
        "Our internal stages are things like recruiter review and manager review. A candidate does not care about the difference. We translated them into what is happening to them: received, in review, interview, offer, not selected. If you have ever refreshed a page wondering what \"pending\" means, you know why.",
      ),
      p(
        "We also keep a clear line between what is shared and what is private. Internal notes never appear in the candidate's view. The interview details, though, do: date, format, link and anything the interviewer wants them to prepare. Nobody should have to email to learn where to join a call.",
      ),
      h2("Rejections are a message, not a lack of one"),
      p(
        "The hardest messages to write are the ones that say no. Many companies skip them, hoping silence will do the work. It does not. It leaves the candidate to decide for themselves, and they usually decide the worst.",
      ),
      p(
        "Our rule is that every person who is no longer in the process hears so, in writing, within three working days of the decision. We keep the note short and plain. We say that the decision was made by a person, thank them for the time they spent, and, where we have something useful to offer, say what stood out. We do not use phrases like \"after careful consideration\" because everyone knows what they mean.",
      ),
      p(
        "I will say that I was against writing individual feedback at first. It felt like a promise we would not keep. What changed my mind was a candidate who wrote back two weeks after a rejection to thank us for one sentence about a case study. She said it was the first time any company had told her anything specific.",
      ),
      h2("When we miss"),
      p(
        "We do not always hit the three-day mark. Busy weeks, a hiring manager on leave, a stuck decision. When that happens we send a short note saying we are behind and when to expect an answer. Then we hit that date. A missed promise followed by a kept one is much easier to forgive than two missed ones.",
      ),
      quote(
        "Bad news delivered on time is better than good news delivered late.",
      ),
      p(
        "The system can help with all of this, and we built it to. It can show stages, send a confirmation, and flag applications that have sat too long. But the habit underneath is human. Someone has to decide that a stranger's time was worth a reply.",
      ),
    ],
  },
  {
    slug: "writing-things-down-across-time-zones",
    title: "Writing things down so the time zone doesn't matter",
    dek: "A distributed team's best habit is also its cheapest: put the decision in a document.",
    category: "Distributed work",
    author: "Tomás Reyes",
    authorRole: "Backend Engineer",
    published: "2026-07-14",
    body: [
      p(
        "I work from Lisbon. The colleague I pair with most is in Austin, and our overlap is about three hours on a good day. Early on, that felt like a limitation. Now I think it is the best thing that happened to how our team communicates, because it forced us to write.",
      ),
      h2("The rule: if it matters, it is in a document"),
      p(
        "Our rule is easy to state and surprisingly hard to practice. A decision that affects more than one person gets written down, in a place where people can find it, with enough context that someone reading it cold can understand why.",
      ),
      p(
        "A call can still be the way you reach the decision. Calls are fine for working something out. But the call is not the record. The record is a short note posted afterward: what we decided, what we considered and rejected, and who needs to do what.",
      ),
      h2("What a good decision note contains"),
      p(
        "We use a loose template, and nobody enforces the headings. The useful parts are these.",
      ),
      p(
        "The problem, in two or three sentences. Not the solution. If the reader does not agree there is a problem, nothing else will persuade them.",
      ),
      p(
        "The options we looked at, including the boring one. Often the boring option wins, and then the note explains why we did not do something cleverer.",
      ),
      p(
        "What we chose, and what would make us change our minds. That last piece is the one people skip. \"We will revisit if the queue regularly takes more than a minute to drain\" is far more useful than \"we may revisit this later.\"",
      ),
      h2("Asynchronous does not mean slow"),
      p(
        "A common worry is that writing everything down makes you slower. Sometimes it does, for the first message. But it saves the follow-ups. Last month I proposed a change to how we retry failed webhooks. I wrote it up in the morning. By the time my Austin colleagues were online, three of them had left comments, and one had spotted a flaw I had missed. We settled it before lunch their time without a single meeting.",
      ),
      p(
        "We agreed on norms for response times. Anything marked urgent gets a reply within a couple of hours during the recipient's working day. Everything else gets a reply by the end of the next working day. Nobody is expected to watch chat in the evening, and people do not apologize for answering the next morning.",
      ),
      h2("Where it breaks"),
      p(
        "Writing doesn't solve everything. Sensitive conversations, like feedback on someone's work or a worry about workload, should be spoken, not typed, because tone is so easy to misread in text. We have a standing practice of moving those to a video call, even if it means one person takes it early or late.",
      ),
      p(
        "It also works poorly for brand new teammates. They don't yet know where things live or which documents are current. So for a person's first month, we pair them with someone who answers questions in real time and keeps a running list of what turned out to be hard to find. That list has improved our documentation more than any cleanup project.",
      ),
      h2("A small test"),
      p(
        "If a teammate goes on vacation for two weeks, could they come back and understand what happened while they were away, without a single catch-up call? If yes, your writing is doing its job. If not, find the gap and fix it.",
      ),
      quote(
        "The goal isn't to remove conversation. It is to make sure nobody has to be awake for the part that matters.",
      ),
      p(
        "Three hours of overlap turned out to be plenty. We use it to talk about hard things, laugh, and settle what writing can't. The rest of the work can travel.",
      ),
    ],
  },
  {
    slug: "a-design-system-is-decisions-you-stopped-re-arguing",
    title: "A design system is a set of decisions you stopped re-arguing",
    dek: "How a small design team built a shared system without a committee or a six-month project.",
    category: "Design systems",
    author: "Hannah Lindqvist",
    authorRole: "Product Designer",
    published: "2026-06-09",
    body: [
      p(
        "When people say design system, they often picture a vast Figma library with hundreds of components and a team of specialists maintaining it. We have four designers and a handful of engineers who care about interfaces. Our system is much smaller, and it works because it is smaller.",
      ),
      p(
        "The way I describe it to new teammates is this: a design system is the set of decisions you have stopped re-arguing. Every time someone asks \"what color is a primary button?\" or \"how much space goes between a heading and its paragraph?\", an answer exists, and nobody needs a meeting to find it.",
      ),
      h2("We started from the arguments"),
      p(
        "Rather than designing a system from scratch, we went through six months of design reviews and listed what we kept discussing. Spacing came up constantly. So did form errors, empty states, and what a destructive button should look like. Those became the first things we standardized.",
      ),
      p(
        "That gave us a short list with real demand behind it. We ignored the parts a conventional system would include, like illustration guidelines and motion specs, until someone had a project that needed them.",
      ),
      h2("Tokens first, components second"),
      p(
        "The first real piece we built was a set of named values: colors, type sizes, spacing steps, border and shadow styles. In code they are CSS variables. Components read from them instead of hard-coding a hex value.",
      ),
      p(
        "Our palette is built around ivory, stone and navy, with a brass accent we use sparingly. Each color has a role, such as surface, line, ink, muted. The same names exist in light and dark mode, and only the values change. That decision alone made dark mode a few days of work instead of a rewrite, because a component that says \"surface\" does not know or care which mode it is in.",
      ),
      h2("Components are written in code, not drawn twice"),
      p(
        "We keep one source of truth, and it is the code. The design file mirrors it, not the other way around. If a button gets a new variant, it is built in the app first and then added to Figma. That feels backwards to some designers, and I understand why. But the alternative is two libraries that slowly drift apart, and drift is how design systems die.",
      ),
      p(
        "Each component has a short note on when to use it and, as importantly, when not to. A status badge is for a state the system controls, such as open or rejected, not for decoration. A modal is for a task that needs focus, not for messages the user could read inline.",
      ),
      h2("Accessibility is a default, not a pass at the end"),
      p(
        "Focus rings, contrast ratios and keyboard behavior live inside the components. A developer who uses our select menu gets a visible focus state and correct labeling without thinking about it. We check contrast when we pick a token, not after a page is built. If a combination fails, the token changes, and every screen improves at once.",
      ),
      h2("What we say no to"),
      p(
        "The hardest part has been saying no to variants. Someone always has a good reason for a slightly different card. We ask whether the new version is a different thing or just a different mood. If it is a different thing, it earns a name and a place in the system. If it is a mood, we use the existing card.",
      ),
      quote(
        "Consistency is not about making everything look the same. It is about not making people relearn how things work.",
      ),
      p(
        "I measure the system by a small number of questions. How long does it take to build a new screen? How often do reviews end up on spacing? Can a new engineer ship a form that looks right on their first day? The answers have all improved, and none of them needed a thousand components.",
      ),
    ],
  },
  {
    slug: "threat-modeling-in-forty-minutes",
    title: "Threat modeling in forty minutes, on a whiteboard",
    dek: "A lightweight routine for finding the ugly parts of a feature before they ship.",
    category: "Security engineering",
    author: "Elena Voss",
    authorRole: "Security Engineer",
    published: "2026-05-12",
    body: [
      p(
        "Security reviews have a reputation for arriving late and saying no. I want ours to arrive early and ask questions. The tool we use for that is nothing special: a whiteboard, a marker, and forty minutes with the people who are building the feature.",
      ),
      h2("Draw the thing as it actually works"),
      p(
        "We start by drawing the data path. Where does information enter the system? Where is it stored? Who can see it at each step? The aim is not an elegant diagram. It is to get everyone looking at the same picture, because most security gaps live in the difference between what people think the system does and what it does.",
      ),
      p(
        "When we sketched candidate sign-in, the board showed a login code sent by email, a page to enter it, and a session cookie afterward. Looking at it, someone asked what happens to the first code when a candidate asks for a second one, and how many wrong guesses we allow before we stop accepting any. Neither question is about code style. Both are the kind of thing nobody notices reading a diff line by line.",
      ),
      h2("Ask four questions at each box"),
      p(
        "For every box and arrow on the board, we ask the same four questions. What could an anonymous visitor do here? What could a signed-in user do to someone else's data? What does the error message reveal? And if this component were compromised, what else could it reach?",
      ),
      p(
        "The second question is the one that pays off most often. Anywhere an identifier appears in a URL, we ask whether the server checks that the caller is allowed to see the thing it points to. Hiding an id isn't a control. Checking ownership is.",
      ),
      h2("Small decisions that came from the whiteboard"),
      p(
        "A few examples from our own product, because they are more useful than principles.",
      ),
      p(
        "Resumes are stored in a private bucket and are never given a public link. They are streamed through an endpoint that first checks who is asking and whether they are allowed to see that particular candidate. A hiring manager can open a resume only for a role they are assigned to.",
      ),
      p(
        "Applying twice with the same email returns the same response as applying once. That feels odd until you consider the alternative: a form that says \"you already applied\" is a free way to find out whether anyone's email address is in the system.",
      ),
      p(
        "Login returns one generic message, whether the email is unknown, the password is wrong, or the account is not staff. Slightly less helpful for the person who mistypes, much less helpful for someone probing for accounts.",
      ),
      p(
        "Candidate sign-in uses a one-time code instead of a password. Candidates apply to a few jobs a year. Asking them to create and remember a password for us is asking them to create one more thing to leak.",
      ),
      h2("Write down what you decided not to fix"),
      p(
        "Not every finding gets fixed right away. Some have a cost that outweighs the risk for now. The rule is that those get written down with a name against them and a date to look again. An unfixed issue that someone chose to accept is a decision. An unfixed issue nobody remembers is a surprise.",
      ),
      p(
        "Our rate limiter is a good example. It keeps counters in the memory of a single server, which is fine for one instance and weak across several. We know that. It is in the notes, and so is the plan to move it to a shared store when we run more than one instance.",
      ),
      quote(
        "You will not find every flaw in forty minutes. You will find the ones that were obvious to everyone except the person who built it.",
      ),
      p(
        "The best result of the exercise is not the list of findings. It is that the engineers start asking the four questions themselves while they are still building. That is when fixes are cheapest, and it is the only version of security review that scales on a small team.",
      ),
    ],
  },
  {
    slug: "the-first-week-is-a-handoff-not-a-test",
    title: "The first week is a handoff, not a test",
    dek: "What we changed about onboarding when we realized new hires were spending days waiting for access.",
    category: "Onboarding",
    author: "Daniel Okafor",
    authorRole: "Operations Lead",
    published: "2026-04-07",
    body: [
      p(
        "About two years ago, a new engineer joined us and spent her first three days unable to run the code. Her laptop arrived late, one account needed a manager's approval, and the setup guide referenced a tool we no longer used. On day four she merged a one-line change and told me, kindly, that it was the first time she felt like she had started.",
      ),
      p(
        "I was responsible for that experience, and I wasn't proud of it. We had spent weeks recruiting her. Then we had greeted her with a queue.",
      ),
      h2("Treat the work before day one as part of the job"),
      p(
        "The most important onboarding work happens before the person arrives. A week ahead, we run a short checklist: laptop shipped and confirmed, accounts created, calendar invites sent, a buddy named, and a first task chosen. Not a vague first task, but a specific, small piece of real work with someone assigned to answer questions about it.",
      ),
      p(
        "The checklist belongs to the hiring manager and to me. We do not ask the new hire to chase any of it. If something isn't ready, we tell them in advance, with a plan, instead of letting them discover it on Monday.",
      ),
      h2("Every new person gets a buddy, not a mentor"),
      p(
        "We separate the two roles on purpose. A mentor is for the long run, and the relationship takes time to form. A buddy is for the first sixty days and has a narrow job: answer the questions that feel too small to ask a manager. Where do I find the staging logs? Is it normal that this test is flaky? Who approves a design change?",
      ),
      p(
        "The buddy is someone on the same team but not the manager, and ideally someone who joined within the last year, because they remember what was confusing.",
      ),
      h2("A first week that fits on one page"),
      p(
        "We give every new teammate a plan for the first five days, on a single page. Monday is setup and a welcome lunch or call with the team. Tuesday they read the three documents that explain how we work and pair with the buddy on a small change. By Wednesday they are in the usual rhythm of standup and review. Thursday they ship something small. Friday there is a half-hour check-in with their manager about what was confusing.",
      ),
      p(
        "That last conversation matters. We ask one question: what slowed you down? The answers go straight into the setup guide. This has produced more improvements to our documentation than anything else, because the person who just struggled is the best judge of what is missing.",
      ),
      h2("Shipping early, on purpose"),
      p(
        "We ask people to ship something in their first week. This isn't a test and nobody is scored on it. The point is to walk the whole path once: branch, review, merge, deploy. Every part of the path you only learn by doing.",
      ),
      p(
        "The first change is chosen to be safe. Fixing a typo in the onboarding guide counts, and in practice many first changes are exactly that. What matters is that the person sees their work go live and finds out the process is not scary.",
      ),
      h2("Don't hide the hard parts"),
      p(
        "I used to think a smooth onboarding meant protecting people from the messy parts of the company. I changed my mind. We now tell new hires plainly which systems are old, which processes are awkward and what we are working on. People feel more settled when they are trusted with the truth than when they discover it later and wonder what else was left out.",
      ),
      quote(
        "Nobody should have to prove they belong in the first week. They should be able to start.",
      ),
      p(
        "We still miss things. Last quarter a contractor's account request sat in a queue for two days. But the checklist caught it on day zero, and we told her before she logged on. That is the standard I want: we may be late, but we are never surprised and neither are they.",
      ),
    ],
  },
];

export function getArticle(slug: string): Article | undefined {
  return ARTICLES.find((article) => article.slug === slug);
}

export function getSiblings(slug: string): { newer?: Article; older?: Article } {
  const index = ARTICLES.findIndex((article) => article.slug === slug);
  if (index === -1) return {};
  return { newer: ARTICLES[index - 1], older: ARTICLES[index + 1] };
}
