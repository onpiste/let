"use client";

import { BRAND_CONFIG } from "@/config/brand.config";

export default function CookiesClient() {
  return (
    <main className="mx-auto max-w-4xl px-6 py-20">
      <h1 className="mb-6 text-3xl font-bold">Cookie Policy</h1>
      <p className="mb-8 text-sm text-gray-500">Last updated: March 5, 2025</p>

      <p className="mb-4 leading-relaxed">
        Cookies are small text files that are placed on your device when you
        visit a website. At
        {BRAND_CONFIG.name}, we use cookies for essential purposes only,
        specifically for authentication and payment processing.
      </p>
      <p className="mb-8 leading-relaxed">
        {`By using ${BRAND_CONFIG.name}'s Service, you consent to the use of cookies in accordance
        with this Cookie Policy.`}
      </p>

      <h2 className="mt-10 mb-4 text-2xl">Cookies We Use</h2>

      <h3 className="mt-8 mb-3 text-xl">Authentication Cookies (Required)</h3>
      <p className="mb-4 leading-relaxed">
        We use NextAuth.js for authentication, which utilizes cookies to
        maintain your login session. These cookies are essential for the proper
        functioning of our service as they allow you to stay logged in while
        navigating through our website. Without these cookies, you would need to
        log in again every time you visit a new page.
      </p>
      <p className="mb-6 leading-relaxed">
        We offer Google authentication as a login option, which may set its own
        cookies to facilitate the authentication process. These cookies are
        managed by Google and are subject to their privacy policy.
      </p>

      <h3 className="mt-8 mb-3 text-xl">Stripe Payment Cookies (Required)</h3>
      <p className="mb-4 leading-relaxed">
        We use Stripe as our payment gateway to process online payments
        securely. When you make a payment on {BRAND_CONFIG.name}, Stripe uses
        cookies to store information about your session, such as your session ID
        and payment status. These cookies are necessary for the payment process
        to work properly and are stored on your browser until the payment
        process is complete.
      </p>
      <p className="mb-6 leading-relaxed">
        For more information about how Stripe uses cookies, please visit{" "}
        <a
          className="text-blue-600 hover:underline"
          href="https://stripe.com/cookie-settings"
          target="_blank"
          rel="noopener noreferrer"
        >
          {`Stripe's Cookie Settings`}
        </a>
        .
      </p>

      <h3 className="mt-8 mb-3 text-xl">Cookie Consent</h3>
      <p className="mb-6 leading-relaxed">
        {` We use the react-cookie-consent library to manage your cookie preferences. This creates a cookie
        to remember your consent choice, so we don't need to ask you every time you visit our website.`}
      </p>

      <h2 className="mt-10 mb-4 text-2xl">Managing Your Cookie Preferences</h2>
      <p className="mb-4 leading-relaxed">
        Most web browsers allow you to manage your cookie preferences. You can
        set your browser to refuse cookies, or to alert you when cookies are
        being sent. However, if you disable cookies, some parts of our website
        may not function properly.
      </p>
      <p className="mb-4 leading-relaxed">
        Here are links to instructions on how to manage cookies in popular web
        browsers:
      </p>
      <ul className="mb-8 list-disc space-y-3 pl-6">
        <li>
          <p className="leading-relaxed">
            <a
              className="text-blue-600 hover:underline"
              href="https://support.google.com/chrome/answer/95647"
              target="_blank"
              rel="noopener noreferrer"
            >
              Google Chrome
            </a>
          </p>
        </li>
        <li>
          <p className="leading-relaxed">
            <a
              className="text-blue-600 hover:underline"
              href="https://support.mozilla.org/en-US/kb/enhanced-tracking-protection-firefox-desktop"
              target="_blank"
              rel="noopener noreferrer"
            >
              Mozilla Firefox
            </a>
          </p>
        </li>
        <li>
          <p className="leading-relaxed">
            <a
              className="text-blue-600 hover:underline"
              href="https://support.apple.com/guide/safari/manage-cookies-sfri11471/mac"
              target="_blank"
              rel="noopener noreferrer"
            >
              Safari
            </a>
          </p>
        </li>
        <li>
          <p className="leading-relaxed">
            <a
              className="text-blue-600 hover:underline"
              href="https://support.microsoft.com/en-us/microsoft-edge/delete-cookies-in-microsoft-edge-63947406-40ac-c3b8-57b9-2a946a29ae09"
              target="_blank"
              rel="noopener noreferrer"
            >
              Microsoft Edge
            </a>
          </p>
        </li>
      </ul>

      <h2 className="mt-10 mb-4 text-2xl">Changes to Our Cookie Policy</h2>
      <p className="mb-6 leading-relaxed">
        We may update our Cookie Policy from time to time. We will notify you of
        any changes by posting the new Cookie Policy on this page. You are
        advised to review this Cookie Policy periodically for any changes.
      </p>

      <h2 className="mt-10 mb-4 text-2xl">Contact Us</h2>
      <p className="mb-4 leading-relaxed">
        If you have any questions about this Cookie Policy, please contact us
        at:
      </p>
      <ul className="mb-8 list-disc space-y-2 pl-6">
        <li className="leading-relaxed">
          Email:{" "}
          <a
            href={`mailto:${BRAND_CONFIG.contact.support}`}
            className="text-blue-600 hover:underline"
          >
            {BRAND_CONFIG.contact.support}
          </a>
        </li>
      </ul>
    </main>
  );
}
