import type { Metadata } from "next";
import { LegalH2, LegalPage } from "@/components/LegalPage";

export const metadata: Metadata = {
  title: "Terms of Service · Epic OS Media Pool",
  description: "Terms governing use of Epic OS Media Pool.",
};

export default function TermsPage() {
  return (
    <LegalPage title="Terms of Service" updated="July 22, 2026">
      <p>
        These Terms govern your access to and use of <strong>Epic OS Media
        Pool</strong> (the “Service”), including self-hosted and cloud-hosted
        copies of the software.
      </p>

      <LegalH2>1. Acceptance</LegalH2>
      <p>
        By using the Service you agree to these Terms and our{" "}
        <a href="/privacy" className="font-medium text-orange-800 underline">
          Privacy Policy
        </a>{" "}
        and{" "}
        <a href="/aup" className="font-medium text-orange-800 underline">
          Acceptable Use Policy
        </a>
        . If you do not agree, do not use the Service.
      </p>

      <LegalH2>2. The Service</LegalH2>
      <p>
        Media Pool is a creative studio for generating, organizing, and
        stitching media. Features may include local generation, optional
        third-party AI APIs (via operator or your own keys), Brand Kit, library
        storage in your browser, and an admin console for operators.
      </p>

      <LegalH2>3. Accounts & API keys</LegalH2>
      <p>
        You are responsible for any API keys you supply and for charges incurred
        with third-party providers. Do not share keys. Keys stored in the
        browser are your responsibility to secure (device access, shared
        computers).
      </p>

      <LegalH2>4. Your content</LegalH2>
      <p>
        You retain rights to prompts and outputs you create, subject to the
        licenses of any models/providers you use. You grant the Service a
        limited license to process content solely to provide the features you
        request.
      </p>

      <LegalH2>5. Acceptable use</LegalH2>
      <p>
        You must follow the Acceptable Use Policy. Prohibited uses include
        illegal content, abuse of infrastructure, and attempts to extract other
        users’ secrets.
      </p>

      <LegalH2>6. Intellectual property</LegalH2>
      <p>
        The Media Pool software, branding, and documentation are owned by their
        respective rights holders. Open-source components are subject to their
        licenses. “Epic OS”, “Epic Tech AI”, and related marks are used under
        the project’s branding.
      </p>

      <LegalH2>7. Disclaimers</LegalH2>
      <p>
        THE SERVICE IS PROVIDED “AS IS” WITHOUT WARRANTIES OF ANY KIND, EXPRESS
        OR IMPLIED, INCLUDING MERCHANTABILITY, FITNESS FOR A PARTICULAR PURPOSE,
        AND NON-INFRINGEMENT. AI outputs may be inaccurate or unsuitable; you
        are responsible for review before commercial or public use.
      </p>

      <LegalH2>8. Limitation of liability</LegalH2>
      <p>
        TO THE MAXIMUM EXTENT PERMITTED BY LAW, WE AND OPERATORS OF ANY
        DEPLOYMENT ARE NOT LIABLE FOR INDIRECT, INCIDENTAL, SPECIAL,
        CONSEQUENTIAL, OR PUNITIVE DAMAGES, OR LOST PROFITS, DATA, OR CREDITS
        WITH THIRD-PARTY APIS.
      </p>

      <LegalH2>9. Indemnity</LegalH2>
      <p>
        You agree to indemnify operators of the Service against claims arising
        from your content, API usage, or violation of these Terms.
      </p>

      <LegalH2>10. Termination</LegalH2>
      <p>
        Operators may suspend access for abuse or legal risk. You may stop using
        the Service at any time and clear local data.
      </p>

      <LegalH2>11. Governing law</LegalH2>
      <p>
        Unless a deployment operator specifies otherwise, these Terms are
        governed by the laws applicable in the operator’s principal place of
        business, without regard to conflict-of-law rules.
      </p>

      <LegalH2>12. Contact</LegalH2>
      <p>
        Project repository:{" "}
        <a
          className="font-medium text-orange-800 underline"
          href="https://github.com/Sm0k367/media-pool"
        >
          github.com/Sm0k367/media-pool
        </a>
        .
      </p>
    </LegalPage>
  );
}
