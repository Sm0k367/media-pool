import type { Metadata } from "next";
import { LegalH2, LegalPage } from "@/components/LegalPage";

export const metadata: Metadata = {
  title: "Privacy Policy · Epic OS Media Pool",
  description: "How Epic OS Media Pool handles data, API keys, and privacy.",
};

export default function PrivacyPage() {
  return (
    <LegalPage title="Privacy Policy" updated="July 22, 2026">
      <p>
        This Privacy Policy describes how <strong>Epic OS Media Pool</strong>{" "}
        (“we”, “the Service”) handles information when you use the website or
        self-hosted deployments of this open software.
      </p>

      <LegalH2>1. Summary</LegalH2>
      <ul className="list-disc space-y-1 pl-5">
        <li>
          Creative assets and Brand Kit data you create are stored primarily in{" "}
          <strong>your browser</strong> (localStorage), not in our cloud database.
        </li>
        <li>
          If you paste an <strong>API key</strong> in Settings, it is stored only
          on <strong>your device</strong> and sent over HTTPS to this app’s API
          so generation can call the provider <strong>on your behalf</strong>.
        </li>
        <li>We do not sell your personal data.</li>
      </ul>

      <LegalH2>2. Information we process</LegalH2>
      <p>
        <strong>Local studio data:</strong> prompts, Brand Kit fields, library
        metadata, and preferences saved in localStorage on your device.
      </p>
      <p>
        <strong>Optional API keys:</strong> keys you enter (e.g. Pixio) remain in
        your browser. They are transmitted only to the Service’s server routes
        for the purpose of fulfilling your generation requests, then forwarded to
        the provider. We do not intentionally persist user keys on servers.
      </p>
      <p>
        <strong>Host / operator logs:</strong> when you deploy on Vercel, Railway,
        Render, or similar, the host may log request metadata (IP, path, time)
        per their policies. Configure logging retention with your host.
      </p>
      <p>
        <strong>Admin access:</strong> if the site operator sets{" "}
        <code>ADMIN_PASSWORD</code>, successful admin logins set an HTTP-only
        session cookie on that deployment.
      </p>

      <LegalH2>3. How we use information</LegalH2>
      <p>
        To run the studio, generate media via your or the operator’s provider
        keys, improve reliability (health checks), and secure the admin panel.
      </p>

      <LegalH2>4. Third-party services</LegalH2>
      <p>
        Optional generation providers (e.g. Pixio) process prompts and media
        under <em>their</em> terms and privacy policies. Local image fallbacks
        may call public image endpoints. Review those providers before use.
      </p>

      <LegalH2>5. Cookies</LegalH2>
      <p>
        Essential cookies may be used for admin sessions. The core studio does
        not require advertising cookies.
      </p>

      <LegalH2>6. Data retention & deletion</LegalH2>
      <p>
        Clear site data in your browser to remove local studio data and BYOK
        keys. Contact the site operator for admin-session or server-log
        retention on a specific deployment.
      </p>

      <LegalH2>7. Children</LegalH2>
      <p>
        The Service is not directed to children under 13 (or the age required in
        your region). Do not submit personal data of children.
      </p>

      <LegalH2>8. International transfers</LegalH2>
      <p>
        Hosting and AI providers may process data in the United States or other
        regions. Choose a host and providers appropriate for your compliance
        needs.
      </p>

      <LegalH2>9. Changes</LegalH2>
      <p>
        We may update this policy. Continued use after changes means you accept
        the revised policy. Check the “Last updated” date above.
      </p>

      <LegalH2>10. Contact</LegalH2>
      <p>
        For privacy questions about a public deployment, contact the site
        operator. Project:{" "}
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
