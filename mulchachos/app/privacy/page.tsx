import type { Metadata } from "next";
import SiteHeader, { PHONE } from "@/components/SiteHeader";
import SiteFooter from "@/components/SiteFooter";
import { BILLING } from "@/lib/pricing";

export const metadata: Metadata = {
  title: "Privacy and terms",
  description: "What Preston Hollow Mulchachos does with the information you send through this site.",
  alternates: { canonical: "/privacy" },
};

const H2 = "mt-10 text-xl font-bold text-[var(--ink)]";
const LINK = "text-[var(--clay)] underline";

export default function PrivacyPage() {
  return (
    <main>
      <SiteHeader />

      <section className="mx-auto max-w-2xl px-6 pb-20 pt-12 text-[var(--ink-soft)]">
        <h1 className="text-4xl font-extrabold text-[var(--ink)]">Privacy and terms</h1>
        <p className="mt-4">Last updated December 2026.</p>

        <h2 className={H2}>What we collect</h2>
        <p className="mt-3">
          When you send a job request or a question, we keep what you type in the
          form: your name, phone number, email, job address, ZIP code, notes, the
          details of your estimate, and any photos you attach. We use it to call or
          text you back, price the job, and schedule it. Nothing else. If you sign up for
          a spring reminder, we keep your email to send it, and you can reply
          &quot;stop&quot; at any time. If you tick the box for text reminders, we may
          text you up to 4 times a year, and you can reply STOP to end them.
        </p>

        <h2 className={H2}>Who handles it</h2>
        <p className="mt-3">
          A few services run the site for us: Supabase stores requests and photos,
          Resend sends the confirmation and notification emails, and Vercel hosts
          the site and counts page visits without identifying you. We don&apos;t sell
          your information.
        </p>

        <h2 className={H2}>Advertising</h2>
        <p className="mt-3">
          We use the Meta Pixel so we can tell whether our Facebook and Instagram
          ads work. It lets Meta record which pages you visit here and whether a
          job request was sent, and Meta may use that to show you our ads. When you
          send a request, your name, email, phone number, and ZIP code are also
          shared with Meta in scrambled (hashed) form, so Meta can match the
          request to its ad without reading those details. Our server sends the
          same scrambled details to Meta, along with your IP address and browser
          type, so the request is counted even if your browser blocks tracking.
          Your notes, photos,
          and estimate are never sent to Meta. You can manage
          ad tracking in your Facebook or Instagram ad settings, or block it with
          your browser&apos;s tracking protection.
        </p>

        <h2 className={H2}>Estimates</h2>
        <p className="mt-3">
          Prices and quantities from the estimator are estimates. We confirm the material and
          volume before anything is booked. {BILLING.both}
        </p>

        <h2 className={H2}>Questions or removal</h2>
        <p className="mt-3">
          To see or delete what we have about you, call or text{" "}
          <a href={"tel:" + PHONE} className={LINK}>{PHONE}</a>.
        </p>
      </section>

      <SiteFooter />
    </main>
  );
}
