export type LegalDocument = 'rules' | 'terms' | 'privacy'

const documents: Record<LegalDocument, { title: string; updated: string }> = {
  rules: { title: 'Community rules', updated: 'Updated December 5, 2026' },
  terms: { title: 'Terms of service', updated: 'Effective December 5, 2026' },
  privacy: { title: 'Privacy policy', updated: 'Updated December 5, 2026' },
}

export default function LegalContent({ document }: { document: LegalDocument }) {
  const heading = documents[document]

  return (
    <article className="legal-content">
      <p className="legal-updated">{heading.updated}</p>
      {document === 'rules' && (
        <>
          <p>ScriptsForExe.net is a community for sharing original Luau resources. By using the service, you agree to follow these rules.</p>
          <h3>Share responsibly</h3>
          <ul>
            <li>Share work you created or have permission to publish.</li>
            <li>Keep scripts and instructions intended for Roblox experiences you own or are authorized to develop.</li>
            <li>Do not post personal information, harassment, threats, spam, scams, or infringing material.</li>
          </ul>
          <h3>Moderation</h3>
          <p>Use the report control to flag content that appears to violate these rules. We may review, restrict, or remove content and may suspend accounts for violations. Reports should be accurate and submitted in good faith.</p>
          <h3>Be considerate</h3>
          <p>Give useful feedback, respect other creators, and do not misrepresent another person's work as your own.</p>
        </>
      )}
      {document === 'terms' && (
        <>
          <p>These Terms govern your access to ScriptsForExe.net (the “Service”). If you do not agree, do not use the Service. “We” refers to the operators of ScriptsForExe.net.</p>
          <h3>Accounts and eligibility</h3>
          <p>You are responsible for keeping your sign-in credentials secure and for activity on your account. Provide accurate account information and promptly tell us if you suspect unauthorized access. We may refuse, suspend, or terminate access when reasonably needed to protect the community or enforce these Terms.</p>
          <h3>Your content</h3>
          <p>You retain ownership of content you submit. You grant us a non-exclusive, worldwide license to host, store, display, and distribute that content as needed to operate and promote the Service. You confirm that you have the rights needed to submit it. You can remove your content through available account controls or contact us for help.</p>
          <h3>Acceptable use and moderation</h3>
          <p>You must follow the Community Rules and applicable law. We may remove content or restrict access for violations, safety, legal compliance, or service integrity. We do not guarantee that user-submitted scripts are accurate, safe, or suitable for your project; review code before using it.</p>
          <h3>Availability and liability</h3>
          <p>The Service is provided “as is” and may change or become unavailable. To the extent allowed by law, we disclaim implied warranties and are not liable for indirect or consequential losses arising from use of the Service. Nothing in these Terms limits rights or liability that cannot legally be excluded.</p>
          <h3>Contact</h3>
          <p>Contact details will be published on this page when an official support channel is available.</p>
        </>
      )}
      {document === 'privacy' && (
        <>
          <p>This policy explains what information ScriptsForExe.net handles when you use the Service. We do not sell personal information. The Service uses third-party advertising, which may use cookies and similar technologies as described below.</p>
          <h3>Information you provide</h3>
          <p>If you create an account, the configured authentication provider processes your email address and sign-in credentials. Profile details, scripts, comments, likes, saved items, and reports are stored when you choose to submit them.</p>
          <h3>How information is used</h3>
          <p>Information is used to provide accounts and community features, display public content, protect the Service, respond to support requests, and review reports. Private scripts and account-only collections are subject to the access controls described in the Service.</p>
          <h3>Service providers and retention</h3>
          <p>The Service uses Supabase for authentication and database hosting when configured by the operator. The site also requests fonts from Google Fonts and uses Google AdSense to display ads on content pages. Google may use cookies or similar technologies and process information such as your IP address, device or browser details, and interactions with ads to serve, personalize, and measure advertising, subject to your consent and settings. Learn more in <a href="https://policies.google.com/technologies/ads" target="_blank" rel="noreferrer">Google's advertising privacy information</a> and manage ad personalization at <a href="https://adssettings.google.com" target="_blank" rel="noreferrer">Google Ad Settings</a>. These providers process requests under their own privacy practices. Content is retained while needed to provide the Service, meet legal obligations, and resolve disputes; you can permanently delete your account and associated content from Dashboard settings.</p>
          <h3>Security and your choices</h3>
          <p>We use access controls, including database row-level security, but no online service can guarantee absolute security. You can choose what public profile information and content to submit. Do not include sensitive personal information in public posts or scripts.</p>
          <p>Use Cookie Settings in the footer to review or withdraw your consent. The site stores your choice in a necessary consent cookie. If you withdraw advertising consent on a page displaying ads, the page reloads to stop loading advertising scripts.</p>
          <h3>Children and contact</h3>
          <p>The Service is not intended for children under 13. Do not post personal information about children. The site operator should promptly review and remove any such information they become aware of.</p>
        </>
      )}
    </article>
  )
}
