const landing = {
  metaTitle: "SyntheticLab: AI testers try your website before your users do",
  metaDescription:
    "Give SyntheticLab your website and a few tasks. AI testers try them in a real browser, and you get the problems they hit, with screenshots, replays and a suggested fix.",
  signIn: "Sign in",
  startFree: "Start free",
  headlineBefore: "Watch AI testers try your website ",
  headlineEmphasis: "before",
  headlineAfter: " your users do.",
  subhead:
    "Give us your site and a few tasks. AI testers with different backgrounds try them in a real browser. You get the problems they hit, with the screen, a replay and a suggested fix.",
  heroCta: "Start free during the beta",

  exampleLabel: "A real test",
  exampleSite: "Sauce Labs' practice shop, which has planted bugs",
  task: "“Sort the products by price, low to high.”",
  tester: "Somchai, a retired teacher shopping online for the first time",
  steps: [
    { n: "01", action: "choose “Price (low to high)”", thought: "“I see a dropdown menu labeled ‘Name (A to Z)’ which should be the sorting option.”" },
    { n: "03", action: "choose it again", thought: "“The previous selection didn’t stick… the page still shows Name (A to Z).”" },
    { n: "04–13", action: "…10 more tries", thought: "“The sorting dropdown seems stuck on Name (A to Z) even after I select low to high.”" },
    { n: "14", action: "gave up", thought: "“The products are still ordered by Name instead of price.”" },
  ],
  issueLabel: "Issue #1",
  severity: "Blocker",
  category: "Broken",
  issueTitle: "Product sorting dropdown does not apply low-to-high price sort",
  issueMeta: "3 of 3 testers · /inventory.html",
  fixLabel: "Suggested fix",
  fix: "Fix the sorting functionality so that selecting ‘Price (low to high)’ correctly reorganizes the product inventory list.",
  exampleNote: "Real output from our test run, shortened. The testers are AI simulations, not real customers.",

  howTitle: "How it works",
  how: [
    { title: "Add your site and tasks", body: "Your website, or a staging copy, and tasks in plain words: “find the price”, “create an account”." },
    { title: "AI testers try them", body: "Up to 8 testers, each a different kind of person, use a real browser. Risky clicks wait for your approval." },
    { title: "Get the problems", body: "Ranked issues with the screen where they happened, a step-by-step replay and a suggested fix. Re-run after you fix them." },
  ],

  catchesTitle: "What it catches",
  catches: [
    "Buttons, links and filters that don’t do what they say",
    "Forms that reject valid input or accept invalid input",
    "Pages people can’t find, and where they give up",
  ],
  missesTitle: "What it doesn’t, yet",
  misses: [
    "Visual design and layout problems",
    "Wrong prices or content that don’t stop a task",
    "How many real users would hit a problem",
  ],
  missesNote: "Sites behind bot protection need you to let our tester in. Your website settings show how.",

  freeBeta: "Free during the beta.",
  createAccount: "Create an account",
  footer: "SyntheticLab by Nexus Code",
  terms: "Terms",
  privacy: "Privacy",
};
export default landing;
