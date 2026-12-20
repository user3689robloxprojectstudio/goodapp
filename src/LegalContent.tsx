export type LegalDocument = 'rules' | 'terms' | 'privacy'

const documents: Record<LegalDocument, { title: string; updated: string }> = {
  rules: { title: 'Official Platform Rules', updated: 'Last Updated: 20 December 2026' },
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
          <p>Welcome to scriptsforexe.net, a site where people go to share Roblox scripts, scripts and all sorts of other useful stuff.</p>
          <p>By creating an account, uploading content or using this website you agree to abide by the rules set out below.</p>

          <h3>01 — General Rules</h3>
          <ol>
            <li>Respect other users and staff members.</li>
            <li>No harassment, threats, bullying or discrimination.</li>
            <li>No spam, no flooding, no intentional disruption.</li>
            <li>Absolutely no impersonation of developers, creators or staff.</li>
            <li>Do not abuse any website features or in any way attempt to disrupt the operation of the platform.</li>
            <li>Don't create multiple accounts to get around moderation actions.</li>
          </ol>

          <h3>02 — Script Uploading</h3>
          <ol>
            <li>Upload the scripts into the correct category.</li>
            <li>Provide an accurate title and description.</li>
            <li>Don't upload deliberately broken or misleading scripts.</li>
            <li>Don't go and upload duplicate scripts to game the download system.</li>
            <li>Do not pretend to be the author of someone else's work.</li>
            <li>Include original creator credits where applicable.</li>
            <li>Don't disguise malicious files as legitimate scripts.</li>
            <li>Make sure any external download links are relevant to the upload.</li>
            <li>Don't upload any scripts that contain any hidden malicious functionality.</li>
          </ol>

          <h3>03 — Exploits &amp; Executors</h3>
          <ol>
            <li>Executors and exploit related tools must be properly labelled.</li>
            <li>Do not misrepresent compatibility or functionality.</li>
            <li>Don't distribute malware disguised as an executor.</li>
            <li>Don't upload credential stealers, token grabbers or account hijackers.</li>
            <li>Don't distribute any tools designed to compromise the devices or accounts of other users.</li>
            <li>Clearly state which tools have been discontinued or are unsupported.</li>
            <li>Users are responsible for checking the safety and legitimacy of any external downloads.</li>
          </ol>

          <h3>04 — Credits &amp; Ownership</h3>
          <ol>
            <li>Respect the original authors of the scripts and tools.</li>
            <li>Do not remove the credits to claim someone else's work.</li>
            <li>Don't re-upload any private or leaked projects without permission.</li>
            <li>Give appropriate attribution when adapting existing scripts.</li>
            <li>Report any stolen content to the moderation team.</li>
          </ol>

          <h3>05 — YouTube &amp; External Links</h3>
          <ol>
            <li>YouTube videos must be relevant to the script or tool that has been uploaded.</li>
            <li>Don't include any misleading tutorials or download demos.</li>
            <li>No phishing, scam or malicious external links.</li>
            <li>Don't use descriptions to promote unrelated websites.</li>
            <li>External links can be removed if deemed unsafe.</li>
          </ol>

          <h3>06 — Account Safety</h3>
          <ol>
            <li>Never ever share your account credentials.</li>
            <li>Don't even try to log into another user's account.</li>
            <li>Don't distribute any private user information.</li>
            <li>Do not attempt to circumvent website security or authentication.</li>
            <li>Report any suspicious activity to support.</li>
          </ol>

          <h3>07 — Staff Rules</h3>
          <p>Staff members are to follow the exact same upload rules as regular users.</p>
          <ol>
            <li>No special upload privileges which would allow you to circumvent the content standards.</li>
            <li>No approving your own prohibited uploads.</li>
            <li>Absolutely no abusing of moderation permissions.</li>
            <li>No favouritism in the review of reports.</li>
            <li>No leakage of any private moderation information.</li>
            <li>All staff activity must be in accordance with platform guidelines.</li>
            <li>Administrators may review moderation activity.</li>
          </ol>
          <p>Being a staff member doesn't put you above the rules.</p>

          <h3>08 — Roblox &amp; Third-Party Services</h3>
          <ol>
            <li>Roblox scripts and exploits are used at your own risk.</li>
            <li>Users are responsible for compliance with Roblox's applicable terms and policies.</li>
            <li>scriptsforexe.net is an independent third party platform.</li>
            <li>We are not affiliated with, endorsed by or in any way officially connected to Roblox Corporation.</li>
            <li>We cannot guarantee that the uploaded scripts will work with every Roblox update/client/executor.</li>
          </ol>

          <h3>09 — Moderation &amp; Punishments</h3>
          <p>Depending on the severity of a violation, actions may include:</p>
          <ul>
            <li>Content removal.</li>
            <li>Upload restrictions.</li>
            <li>Official warnings.</li>
            <li>Temporary suspension.</li>
            <li>Permanent account termination.</li>
            <li>Staff permission removal.</li>
          </ul>
          <p>Any attempt to upload malware, steal accounts or otherwise seriously compromise other users will result in immediate termination of your account.</p>

          <h3>10 — Reporting</h3>
          <p>If you come across stolen scripts, malicious uploads, broken links or any other rule violations, please get in touch with the moderation team.</p>
          <p>Please provide the upload link and relevant evidence where possible.</p>
          <p>Do not deliberately download or run any suspicious files in order to investigate them.</p>

          <h3>11 — Final Agreement</h3>
          <p>By using scriptsforexe.net, you agree to follow these rules.</p>
          <p>We reserve the right to remove uploads, restrict accounts and update these guidelines when necessary.</p>
          <p><strong>scriptsforexe.net</strong><br />All rights reserved.</p>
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
