"use client";

import { BRAND_CONFIG } from "@/config/brand.config";

export default function TermsClient() {
  return (
    <main className="mx-auto max-w-4xl px-6 py-20">
      <h1 className="mb-6 text-3xl font-bold">Terms of Service</h1>
      <p className="mb-8 text-sm text-gray-500">
        Last updated: January 15, 2025
      </p>

      <p className="mb-8 leading-relaxed">
        Please read these Terms of Service carefully before using the{" "}
        {BRAND_CONFIG.name} Chrome extension and website.
      </p>

      <h2 className="mt-10 mb-4 text-2xl">Agreement to Terms</h2>
      <p className="mb-8 leading-relaxed">
        By accessing or using {BRAND_CONFIG.name}, you agree to be bound by
        these Terms of Service and our Privacy Policy. If you disagree with any
        part of these terms, you may not use our services.
      </p>

      <h2 className="mt-10 mb-4 text-2xl">Description of Service</h2>
      <p className="mb-4 leading-relaxed">{BRAND_CONFIG.name} provides:</p>
      <ul className="mb-8 list-disc space-y-3 pl-6">
        <li>
          <strong>Chrome Extension</strong>: A browser automation tool with AI
          agents
        </li>
        <li>
          <strong>Website</strong>:{" "}
          {BRAND_CONFIG.url.production.replace("https://", "")} provides account
          management, documentation, and optional premium features
        </li>
        <li>
          <strong>Community</strong>: Access to Discord community and support
          resources
        </li>
      </ul>

      <h2 className="mt-10 mb-4 text-2xl">License</h2>
      <h3 className="mt-8 mb-3 text-xl">Chrome Extension</h3>
      <p className="mb-6 leading-relaxed">
        The {BRAND_CONFIG.name} Chrome extension is available for use. You
        receive a license to install and use the extension for personal and
        commercial purposes.
      </p>
      <h3 className="mt-8 mb-3 text-xl">Website Services</h3>
      <p className="mb-8 leading-relaxed">
        The {BRAND_CONFIG.url.production.replace("https://", "")} website and
        its premium features are proprietary. You receive a limited,
        non-exclusive, non-transferable license to use these services.
      </p>

      <h2 className="mt-10 mb-4 text-2xl">User Accounts</h2>
      <p className="mb-4 leading-relaxed">When creating an account:</p>
      <ul className="mb-8 list-disc space-y-3 pl-6">
        <li>You must provide accurate and complete information</li>
        <li>You are responsible for maintaining account security</li>
        <li>You must be at least 13 years old</li>
        <li>One person or entity per account</li>
        <li>You are responsible for all activities under your account</li>
      </ul>

      <h2 className="mt-10 mb-4 text-2xl">Acceptable Use</h2>
      <h3 className="mt-8 mb-3 text-xl">You May:</h3>
      <ul className="mb-6 list-disc space-y-3 pl-6">
        <li>Use {BRAND_CONFIG.name} for legal automation tasks</li>
        <li>Automate your own web activities</li>
        {/* <li>Use LLM API keys with the extension</li> */}
        <li>Share and discuss {BRAND_CONFIG.name} in communities</li>
      </ul>

      <h3 className="mt-8 mb-3 text-xl">You May NOT:</h3>
      <ul className="mb-8 list-disc space-y-3 pl-6">
        <li>Use {BRAND_CONFIG.name} for illegal activities or fraud</li>
        <li>Violate websites' terms of service or robots.txt</li>
        <li>Conduct unauthorized scraping at scale</li>
        <li>Bypass security measures or CAPTCHAs programmatically</li>
        <li>Harass, spam, or harm others</li>
        <li>Reverse engineer our proprietary website services</li>
        <li>Resell or redistribute premium features</li>
      </ul>

      <h2 className="mt-10 mb-4 text-2xl">Third-Party Services</h2>
      <p className="mb-4 leading-relaxed">
        {BRAND_CONFIG.name} integrates with third-party LLM providers:
      </p>
      <ul className="mb-8 list-disc space-y-3 pl-6">
        <li>You are responsible for complying with their terms of service</li>
        <li>You bear all costs of API usage with your providers</li>
        <li>We are not liable for third-party service issues</li>
        <li>You maintain direct relationships with these providers</li>
      </ul>

      <h2 className="mt-10 mb-4 text-2xl">Subscription Plans</h2>
      <h3 className="mt-8 mb-3 text-xl">Free Plan</h3>
      <p className="mb-6 leading-relaxed">
        The Chrome extension includes basic features with automation tasks.
        Premium plans offer additional features and support.
      </p>

      <h3 className="mt-8 mb-3 text-xl">Premium Plans (Pro & Max)</h3>
      <ul className="mb-8 list-disc space-y-3 pl-6">
        <li>Billed monthly or annually</li>
        <li>Automatically renews unless cancelled</li>
        <li>Cancel anytime from account settings</li>
        <li>Pro-rated refunds not available</li>
        <li>Access continues until end of billing period after cancellation</li>
        <li>Prices subject to change with 30 days notice</li>
      </ul>

      <h2 className="mt-10 mb-4 text-2xl">Payment Terms</h2>
      <p className="mb-8 leading-relaxed">
        Payments are processed securely by Stripe. By subscribing, you authorize
        us to charge your payment method. You're responsible for all charges and
        taxes.
      </p>

      <h2 className="mt-10 mb-4 text-2xl">Disclaimers</h2>
      <h3 className="mt-8 mb-3 text-xl">As-Is Service</h3>
      <p className="mb-6 leading-relaxed">
        {BRAND_CONFIG.name} is provided "as is" without warranties of any kind.
        We don't guarantee:
      </p>
      <ul className="mb-8 list-disc space-y-3 pl-6">
        <li>Uninterrupted or error-free operation</li>
        <li>Compatibility with all websites</li>
        <li>Specific results or outcomes</li>
        <li>Accuracy of AI-generated content</li>
      </ul>

      <h3 className="mt-8 mb-3 text-xl">AI Limitations</h3>
      <p className="mb-8 leading-relaxed">
        AI agents may make mistakes, misinterpret tasks, or fail to complete
        them. Always verify important results. We're not liable for decisions
        made based on AI outputs.
      </p>

      <h2 className="mt-10 mb-4 text-2xl">Limitation of Liability</h2>
      <p className="mb-4 leading-relaxed">
        To the maximum extent permitted by law, {BRAND_CONFIG.name} and its
        creators shall not be liable for:
      </p>
      <ul className="mb-8 list-disc space-y-3 pl-6">
        <li>Indirect, incidental, or consequential damages</li>
        <li>Loss of profits, data, or business opportunities</li>
        <li>Damages from third-party LLM services</li>
        <li>Damages from website access restrictions</li>
        <li>Any amount exceeding fees paid in the last 12 months</li>
      </ul>

      <h2 className="mt-10 mb-4 text-2xl">Indemnification</h2>
      <p className="mb-8 leading-relaxed">
        You agree to indemnify and hold harmless {BRAND_CONFIG.name} from claims
        arising from your use of the service, violation of these terms, or
        infringement of any rights.
      </p>

      <h2 className="mt-10 mb-4 text-2xl">Intellectual Property</h2>
      <p className="mb-4 leading-relaxed">
        Regarding intellectual property rights:
      </p>
      <ul className="mb-8 list-disc space-y-3 pl-6">
        <li>{BRAND_CONFIG.name} name, logo, and branding are our trademarks</li>
        <li>Website design and premium features are our property</li>
        <li>User content remains yours</li>
        <li>We have no rights to your automation tasks or data</li>
      </ul>

      <h2 className="mt-10 mb-4 text-2xl">Termination</h2>
      <p className="mb-4 leading-relaxed">
        We may suspend or terminate your account if you:
      </p>
      <ul className="mb-6 list-disc space-y-3 pl-6">
        <li>Violate these terms</li>
        <li>Engage in abusive or fraudulent behavior</li>
        <li>Pose a security or legal risk</li>
      </ul>
      <p className="mb-8 leading-relaxed">
        You may delete your account anytime from settings. The Chrome extension
        continues to work regardless of account status.
      </p>

      <h2 className="mt-10 mb-4 text-2xl">Changes to Terms</h2>
      <p className="mb-8 leading-relaxed">
        We may modify these terms at any time. Significant changes will be
        announced via email or website banner 30 days before taking effect.
        Continued use constitutes acceptance.
      </p>

      <h2 className="mt-10 mb-4 text-2xl">Governing Law</h2>
      <p className="mb-8 leading-relaxed">
        These terms are governed by the laws of the United States. Disputes will
        be resolved in courts of competent jurisdiction.
      </p>

      <h2 className="mt-10 mb-4 text-2xl">Disclaimer on Derivative Projects</h2>
      <p className="mb-8 leading-relaxed">
        We explicitly do NOT endorse or support any projects involving
        cryptocurrencies, tokens, NFTs, or blockchain applications based on
        OnPiste's code. Such projects are not affiliated with or maintained by
        the official OnPiste team. We assume no liability for issues arising
        from third-party derivatives.
      </p>

      <h2 className="mt-10 mb-4 text-2xl">Contact</h2>
      <p className="mb-4 leading-relaxed">
        Questions about these Terms of Service?
      </p>
      <ul className="mb-8 list-none space-y-2">
        <li>Email: {BRAND_CONFIG.contact.legal}</li>
        <li>
          Discord:{" "}
          <a
            href={BRAND_CONFIG.url.discord}
            className="text-primary hover:underline"
          >
            discord.gg/NN3ABHggMK
          </a>
        </li>
        <li>
          GitHub:{" "}
          <a
            href={BRAND_CONFIG.social.github.url}
            className="text-primary hover:underline"
          >
            github.com/onpiste/onpiste
          </a>
        </li>
      </ul>

      <div className="mt-12 rounded-lg border border-primary/20 bg-primary/5 p-6">
        <h3 className="mb-3 text-lg">Summary</h3>
        <p className="leading-relaxed">
          Use OnPiste responsibly and legally. Premium website features provide
          enhanced analytics and support. You're responsible for API costs and
          compliance with third-party terms. We provide the service as-is
          without guarantees. Questions? Reach out to our community or support.
        </p>
      </div>
    </main>
  );
}
