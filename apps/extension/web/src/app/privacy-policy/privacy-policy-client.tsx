"use client";

import { BRAND_CONFIG } from "@/config/brand.config";

export default function PrivacyPolicyClient() {
  return (
    <main className="max-w-4xl mx-auto px-6 py-12">
      <h1 className="text-3xl font-bold mb-6">Privacy Policy</h1>
      <p className="text-sm text-gray-500 mb-8">Last updated: January 15, 2025</p>

      <p className="mb-4 leading-relaxed">
        This Privacy Policy describes how {BRAND_CONFIG.name} ("we", "us", or "our") handles your
        information when you use our Chrome extension and website services.
      </p>

      <p className="mb-8 leading-relaxed  text-lg">
        TL;DR: {BRAND_CONFIG.name} is privacy-first. The extension runs entirely in your browser,
        and we never see your automation tasks, browsing data, or API keys. This website collects
        minimal data for account management only.
      </p>

      <h2 className="text-2xl  mt-10 mb-4">Our Privacy Commitment</h2>
      <p className="mb-6 leading-relaxed">
        {BRAND_CONFIG.name} is built with privacy as a core principle. Unlike cloud-based automation
        tools,
        {BRAND_CONFIG.name} runs entirely in your local browser. Your data stays with you.
      </p>

      <h2 className="text-2xl  mt-10 mb-4">Chrome Extension Data Handling</h2>

      <h3 className="text-xl  mt-8 mb-3">What the Extension Does NOT Collect</h3>
      <ul className="list-disc pl-6 mb-6 space-y-3">
        <li>
          <strong>Browsing History</strong>: We never track which websites you visit
        </li>
        <li>
          <strong>Automation Tasks</strong>: Your commands and tasks never leave your browser
        </li>
        <li>
          <strong>API Keys</strong>: Your LLM provider keys are stored locally in your browser only
        </li>
        <li>
          <strong>Conversation Data</strong>: Chat history with AI agents stays in your browser
        </li>
        <li>
          <strong>Personal Information</strong>: We never collect passwords, form data, or personal
          details
        </li>
      </ul>

      <h3 className="text-xl  mt-8 mb-3">Local Storage Only</h3>
      <p className="mb-6 leading-relaxed">
        The {BRAND_CONFIG.name} extension stores all data locally in your browser using Chrome's
        storage APIs:
      </p>
      <ul className="list-disc pl-6 mb-8 space-y-3">
        <li>
          <strong>Extension Settings</strong>: Your preferences and configuration
        </li>
        <li>
          <strong>LLM API Keys</strong>: Encrypted and stored in browser local storage
        </li>
        <li>
          <strong>Conversation History</strong>: Stored locally (Premium: optional cloud sync)
        </li>
        <li>
          <strong>Agent Configuration</strong>: Your model selections and settings
        </li>
      </ul>

      <h3 className="text-xl  mt-8 mb-3">Direct LLM Communication</h3>
      <p className="mb-8 leading-relaxed">
        When you use {BRAND_CONFIG.name}, the extension connects directly from your browser to your
        chosen LLM provider. We never act as a middleman. Your API requests go straight to the
        provider.
      </p>

      <h2 className="text-2xl  mt-10 mb-4">Website Data Collection</h2>

      <h3 className="text-xl  mt-8 mb-3">Account Information</h3>
      <p className="mb-4 leading-relaxed">
        When you create an account on {BRAND_CONFIG.url.production.replace("https://", "")}, we
        collect:
      </p>
      <ul className="list-disc pl-6 mb-8 space-y-3">
        <li>
          <strong>Email Address</strong>: For account authentication and communication
        </li>
        <li>
          <strong>Name</strong>: Optional, for personalization
        </li>
        <li>
          <strong>Subscription Status</strong>: To manage your plan (Free, Pro, or Max)
        </li>
        <li>
          <strong>Payment Information</strong>: Processed securely by Stripe (we never see card
          details)
        </li>
      </ul>

      <h3 className="text-xl  mt-8 mb-3">Usage Analytics (Premium Only)</h3>
      <p className="mb-4 leading-relaxed">
        If you subscribe to a Premium plan and opt-in, we may collect:
      </p>
      <ul className="list-disc pl-6 mb-8 space-y-3">
        <li>
          <strong>Task Count</strong>: Number of automation tasks completed
        </li>
        <li>
          <strong>Feature Usage</strong>: Which features you use most often
        </li>
        <li>
          <strong>Error Logs</strong>: To improve reliability (no personal data included)
        </li>
      </ul>
      <p className="mb-8 leading-relaxed italic">
        Note: Analytics are always opt-in and never include your actual task content, browsing
        history, or personal data.
      </p>

      <h3 className="text-xl  mt-8 mb-3">Cookies</h3>
      <p className="mb-8 leading-relaxed">
        Our website uses essential cookies for authentication and session management. We do not use
        tracking cookies or third-party advertising cookies.
      </p>

      <h2 className="text-2xl  mt-10 mb-4">How We Use Your Data</h2>
      <ul className="list-disc pl-6 mb-8 space-y-3">
        <li>
          <strong>Authentication</strong>: To log you into your account
        </li>
        <li>
          <strong>Service Delivery</strong>: To provide Premium features (if subscribed)
        </li>
        <li>
          <strong>Communication</strong>: To send important service updates (rare)
        </li>
        <li>
          <strong>Improvement</strong>: To fix bugs and improve the service (aggregated data only)
        </li>
      </ul>

      <h2 className="text-2xl  mt-10 mb-4">Data Sharing</h2>
      <p className="mb-6 leading-relaxed ">
        We do not sell, rent, or share your personal data with third parties, except:
      </p>
      <ul className="list-disc pl-6 mb-8 space-y-3">
        <li>
          <strong>Payment Processing</strong>: Stripe handles payments (see their privacy policy)
        </li>
        <li>
          <strong>Legal Requirements</strong>: If required by law or to protect our rights
        </li>
        <li>
          <strong>Service Providers</strong>: Cloudflare for hosting (no access to user data)
        </li>
      </ul>

      <h2 className="text-2xl  mt-10 mb-4">Your Rights</h2>
      <p className="mb-4 leading-relaxed">You have the right to:</p>
      <ul className="list-disc pl-6 mb-8 space-y-3">
        <li>
          <strong>Access</strong>: Request a copy of your data
        </li>
        <li>
          <strong>Deletion</strong>: Delete your account and all associated data
        </li>
        <li>
          <strong>Correction</strong>: Update incorrect information
        </li>
        <li>
          <strong>Opt-out</strong>: Disable optional analytics
        </li>
        <li>
          <strong>Export</strong>: Download your conversation history (Premium)
        </li>
      </ul>

      <h2 className="text-2xl  mt-10 mb-4">Data Security</h2>
      <p className="mb-8 leading-relaxed">
        We use industry-standard security measures to protect your data:
      </p>
      <ul className="list-disc pl-6 mb-8 space-y-3">
        <li>HTTPS encryption for all communications</li>
        <li>Encrypted storage for sensitive information</li>
        <li>Regular security audits and updates</li>
        <li>Minimal data retention policies</li>
      </ul>

      <h2 className="text-2xl  mt-10 mb-4">Transparency</h2>
      <p className="mb-8 leading-relaxed">
        We are committed to transparency in our data handling practices. Our privacy policy is clear
        and comprehensive. If you have questions about our privacy practices, please contact us.
      </p>

      <h2 className="text-2xl  mt-10 mb-4">Children's Privacy</h2>
      <p className="mb-8 leading-relaxed">
        OnPiste is not intended for users under 13 years of age. We do not knowingly collect data
        from children.
      </p>

      <h2 className="text-2xl  mt-10 mb-4">International Users</h2>
      <p className="mb-8 leading-relaxed">
        OnPiste is hosted on Cloudflare's global network. Your data may be processed in various
        locations, but always with the same privacy protections.
      </p>

      <h2 className="text-2xl  mt-10 mb-4">Changes to This Policy</h2>
      <p className="mb-8 leading-relaxed">
        We may update this Privacy Policy occasionally. We'll notify users of significant changes
        via email or website banner. Continued use after changes constitutes acceptance.
      </p>

      <h2 className="text-2xl  mt-10 mb-4">Contact Us</h2>
      <p className="mb-4 leading-relaxed">
        If you have questions about this Privacy Policy or your data:
      </p>
      <ul className="list-none mb-8 space-y-2">
        <li>Email: {BRAND_CONFIG.contact.privacy}</li>
        <li>
          Discord:{" "}
          <a href={BRAND_CONFIG.url.discord} className="text-primary hover:underline">
            discord.gg/NN3ABHggMK
          </a>
        </li>
        <li>
          GitHub:{" "}
          <a href={BRAND_CONFIG.social.github.url} className="text-primary hover:underline">
            github.com/onpiste/onpiste
          </a>
        </li>
      </ul>

      <h2 className="text-2xl  mt-10 mb-4">GDPR & CCPA Compliance</h2>
      <p className="mb-8 leading-relaxed">
        OnPiste complies with GDPR (EU) and CCPA (California) privacy regulations. We provide all
        required rights including data access, portability, and deletion.
      </p>

      <div className="mt-12 p-6 bg-primary/5 border border-primary/20 rounded-lg">
        <h3 className="text-lg  mb-3">Summary</h3>
        <p className="leading-relaxed">
          {BRAND_CONFIG.name}'s Chrome extension is designed to be privacy-first. All automation
          happens locally in your browser. We never see your tasks, browsing data, or API keys. This
          website collects minimal data for account management only. You control your data at all
          times.
        </p>
      </div>
    </main>
  );
}
