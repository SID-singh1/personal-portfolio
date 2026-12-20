/**
 * Mascot ("little me") configuration.
 *
 * Until the PNGs exist, the mascot renders a drawn placeholder face.
 * To switch to your images (full guide: docs/MASCOT.md):
 *   1. Generate neutral / happy / sad with Gemini (flat green background).
 *   2. python scripts/prepare_avatar.py <folder>  → writes public/avatar/*.png and prints eye positions
 *   3. Paste the eye positions below and set useImages: true
 */
export const avatar = {
  useImages: false,
  images: {
    neutral: '/avatar/neutral.png', // empty white eyes; pupils are drawn by code and follow the cursor
    happy: '/avatar/happy.png', // eyes closed, big smile (also the chat avatar)
    sad: '/avatar/sad.png', // teary
    // peek: '/avatar/peek.png', // optional; without it, the peek reuses neutral and just shows the top of the head
  },
  // Centre of each empty eye, in % of the image's width/height (prepare_avatar.py prints these).
  // Remove `neutral` (or set eyes: {}) to turn off eye tracking.
  eyes: {
    neutral: [
      { x: 39, y: 44 },
      { x: 61, y: 44 },
    ],
  },
  pupilSize: 4.5, // % of image width
  pupilTravel: 2.2, // how far pupils can move from centre, % of image width
};

/**
 * What little-me asks. One question per visit; `when` filters by context.
 * mood: 'happy' | 'sad' decides the reaction face and the exit animation.
 * action: 'copyEmail' copies your email; 'feedback' opens a short text box.
 */
export const mascotQuestions = [
  {
    id: 'ultra',
    when: (ctx) => ctx.visitedUltra,
    question: 'So… did you enjoy the ultra version? 👀',
    answers: [
      { label: 'It was sick', mood: 'happy', reply: 'Yesss. Took way too many nights to build 😄' },
      { label: 'Not my thing', mood: 'sad', reply: "Fair… that's why the normal one exists 🥲" },
    ],
  },
  {
    id: 'impression',
    question: "Hey, it's me 👋 How's the portfolio so far?",
    answers: [
      { label: 'Loving it', mood: 'happy', reply: 'Made my day! Open a project card, the details are the good part.' },
      { label: "It's okay", mood: 'happy', reply: "I'll take it. Try the button in the corner if you're bored 😉" },
      { label: 'Not great', mood: 'sad', reply: 'Ouch. Noted, I will make it better 🥲' },
    ],
  },
  {
    id: 'connect',
    question: "I'm open to roles right now. Want to connect?",
    answers: [
      { label: "Sure, let's talk", mood: 'happy', action: 'copyEmail', reply: 'Email copied! Talk soon 🙌' },
      { label: 'Maybe later', mood: 'sad', reply: "Okay… I'll be here, compiling 🥲" },
    ],
  },
  {
    id: 'objection',
    question: "Honest question: is there any reason you wouldn't hire me?",
    answers: [
      { label: 'Nope, looks strong', mood: 'happy', reply: "That's the dream. Resume's at the top 😄" },
      { label: 'Yes, actually…', mood: 'sad', action: 'feedback', reply: "Thanks for being honest. I'll work on it 🥲" },
    ],
  },
];
