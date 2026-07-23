import type { Metadata } from "next";
import { LegalH2, LegalPage } from "@/components/LegalPage";

export const metadata: Metadata = {
  title: "Acceptable Use Policy · Epic OS Media Pool",
  description: "Rules for acceptable use of Epic OS Media Pool.",
};

export default function AupPage() {
  return (
    <LegalPage title="Acceptable Use Policy" updated="July 22, 2026">
      <p>
        This Acceptable Use Policy (“AUP”) applies to everyone using Epic OS
        Media Pool, including cloud and self-hosted instances.
      </p>

      <LegalH2>1. You may</LegalH2>
      <ul className="list-disc space-y-1 pl-5">
        <li>Create original media for lawful personal or commercial projects.</li>
        <li>Use your own API keys with providers you are authorized to use.</li>
        <li>Export, stitch, and store your outputs in your own library.</li>
      </ul>

      <LegalH2>2. You may not</LegalH2>
      <ul className="list-disc space-y-1 pl-5">
        <li>
          Generate or distribute illegal content, including CSAM, non-consensual
          intimate imagery, or content that incites violent crime.
        </li>
        <li>
          Infringe copyrights, trademarks, or other rights; do not clone living
          people for fraud or deception.
        </li>
        <li>
          Scrape, attack, or overload the Service or third-party APIs; bypass
          rate limits or security controls.
        </li>
        <li>
          Attempt to obtain other users’ API keys, admin credentials, or session
          cookies.
        </li>
        <li>
          Use the Service for malware, phishing, spam, or unauthorized
          surveillance.
        </li>
        <li>
          Misrepresent AI-generated media as human-created where disclosure is
          required by law or platform rules.
        </li>
      </ul>

      <LegalH2>3. API keys & credits</LegalH2>
      <p>
        You are solely responsible for usage and billing with third-party
        providers. Do not use stolen keys. Operators may block keys reported for
        abuse.
      </p>

      <LegalH2>4. Enforcement</LegalH2>
      <p>
        Operators may investigate violations, remove content, suspend access, or
        report illegal activity to authorities. Self-hosted operators should
        implement their own enforcement.
      </p>

      <LegalH2>5. Reporting</LegalH2>
      <p>
        Report abuse via the deployment operator or the project maintainers on{" "}
        <a
          className="font-medium text-orange-800 underline"
          href="https://github.com/Sm0k367/media-pool"
        >
          GitHub
        </a>
        .
      </p>
    </LegalPage>
  );
}
