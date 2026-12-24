// Terms of service and privacy policy. Plain language; describes how SyntheticLab actually works.
const legal = {
  updated: "Last updated {date}",
  backHome: "← SyntheticLab",
  contactLine: "Questions: {email}",
  contactFallback: "Questions: contact Nexus Code, the company that runs SyntheticLab.",
  terms: {
    metaTitle: "Terms of service",
    title: "Terms of service",
    intro:
      "These terms are an agreement between you and Nexus Code, which runs SyntheticLab. By creating an account you accept them. SyntheticLab is in beta and free to use during the beta.",
    sections: [
      {
        heading: "What SyntheticLab does",
        body: [
          "SyntheticLab runs AI testers that role-play different kinds of people. They try tasks on a website in a real browser, or answer research questions, and SyntheticLab turns what they did into reports.",
          "The testers and personas are AI simulations, not real people. Results can be wrong or incomplete. Use them to decide what to check with real users, not as proof of how real customers behave.",
        ],
      },
      {
        heading: "Your account",
        body: [
          "Give accurate details, keep your password to yourself, and tell us if you think someone else is using your account. One account is for one person.",
        ],
      },
      {
        heading: "Only test websites you may test",
        body: [
          "Only add websites you own or have written permission to test. You confirm this each time you set a test website, and you are responsible for that permission.",
          "Never use real customers' accounts, passwords or payment details. Use test accounts made for testing.",
          "Don't use SyntheticLab to overload, attack, scrape or get around the security of any website, or to test a site whose owner has not agreed to it. We may stop a test or close an account that does.",
        ],
      },
      {
        heading: "Your content",
        body: [
          "You own what you put into SyntheticLab and the reports it produces for you. You let us store and process it, including sending it to our AI provider, only to run the service for you.",
          "Tests record screenshots and text of the pages the testers visit. Don't test pages that show other people's personal data.",
        ],
      },
      {
        heading: "Limits",
        body: [
          "Accounts have monthly limits on AI usage and browser test attempts, shown in Settings. We may change limits during the beta.",
        ],
      },
      {
        heading: "The beta",
        body: [
          "SyntheticLab is provided as it is, while we are still building it. We don't promise it will always be available or free of errors.",
          "To the extent the law allows, Nexus Code is not liable for indirect losses, or for decisions you make based on SyntheticLab's results.",
        ],
      },
      {
        heading: "Ending your account",
        body: [
          "You can stop using SyntheticLab at any time and ask us to delete your account. We may suspend accounts that break these terms.",
        ],
      },
      {
        heading: "Changes",
        body: ["If we change these terms, we will update the date above and tell you in the app before the change applies to you."],
      },
    ],
  },
  privacy: {
    metaTitle: "Privacy policy",
    title: "Privacy policy",
    intro: "This policy explains what SyntheticLab stores, why, and who processes it. Nexus Code runs SyntheticLab and is responsible for this data.",
    sections: [
      {
        heading: "What we store",
        body: [
          "Your account: email address, name if you give one, and your password, which our sign-in provider stores only as a secure hash.",
          "Your research: projects, personas, tasks, questions, results, reports and decisions you create.",
          "Test recordings: screenshots, page text, the actions testers took and their notes, for the websites you test.",
          "Saved test logins: if you save one, only that website's session cookies, encrypted, for at most 7 days.",
          "Usage: the number of AI calls and browser test attempts, and their estimated cost, to apply limits.",
        ],
      },
      {
        heading: "Why",
        body: [
          "To run the tests and research you ask for, show you the results, keep accounts secure and apply usage limits. We don't sell your data or use it for advertising.",
        ],
      },
      {
        heading: "Who processes it",
        body: [
          "Supabase stores the database, sign-in and files (Singapore region).",
          "Google Cloud runs the browser testers (Singapore region), and Google's Gemini API generates the AI output. Your research content and screenshots are sent to Gemini for that, under Google's API terms.",
          "Vercel hosts the website.",
        ],
      },
      {
        heading: "How long",
        body: [
          "Your research and recordings stay until you delete them or your account. Saved test logins expire after at most 7 days. Usage records are kept while your account exists.",
        ],
      },
      {
        heading: "Security",
        body: [
          "Each account can only read its own data, enforced by the database. API keys stay on our servers. Saved logins are encrypted, and testers can't reach private networks.",
        ],
      },
      {
        heading: "Cookies",
        body: ["We use cookies only to keep you signed in and remember your language. There are no advertising or tracking cookies."],
      },
      {
        heading: "Your choices",
        body: [
          "You can see, change and delete your research in the app. Ask us for a copy of your data, or to delete your account and everything in it.",
          "SyntheticLab is not meant for people under 16.",
        ],
      },
      {
        heading: "Changes",
        body: ["If we change this policy, we will update the date above and tell you in the app."],
      },
    ],
  },
};
export default legal;
