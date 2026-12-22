
export const QUOTES = [
  {
    text: 'If you fail to prepare, you’re prepared to fail.',
    author: 'Mark Spitz',
    source: 'https://www.weforum.org/stories/leadership/10-inspiring-quotes-from-olympians-past-and-present/'
  },
  {
    text: 'Never put an age limit on your dream.',
    author: 'Dara Torres',
    source: 'https://www.weforum.org/stories/leadership/10-inspiring-quotes-from-olympians-past-and-present/'
  },
  {
    text: 'You have to believe in yourself when no one else does.',
    author: 'Venus Williams',
    source: 'https://www.weforum.org/stories/leadership/10-inspiring-quotes-from-olympians-past-and-present/'
  },
  {
    text: 'The ideal attitude is to be physically loose and mentally tight.',
    author: 'Arthur Ashe',
    source: 'https://pahs.unt.edu/sport-psychology/resources/sport-quotes.html'
  },
  {
    text: 'The important thing is not winning, but fighting well.',
    author: 'Pierre de Coubertin',
    source: 'https://stillmed.olympics.com/media/Document%20Library/OlympicOrg/Olympic-Studies-Centre/List-of-Resources/Official-Publications/Olympic-Charters/EN-1950-Olympic-Charter.pdf'
  },
  {
    text: 'I’ve failed over and over again in my life. And that is why I succeed.',
    author: 'Michael Jordan',
    source: 'https://www.weforum.org/stories/leadership/10-inspiring-quotes-from-olympians-past-and-present/'
  },
  {
    text: 'A steady shot begins with a steady mind.',
    author: 'BodyZero',
    source: null
  },
  {
    text: 'Control your breathing. Trust your training. Commit to the shot.',
    author: 'BodyZero',
    source: null
  },
  {
    text: 'Progress is built one disciplined practice session at a time.',
    author: 'BodyZero',
    source: null
  },
  {
    text: 'Your greatest competition is the version of you from yesterday.',
    author: 'BodyZero',
    source: null
  }
]

// Select a quote without repeating the previous welcome-screen quote.
export function getNewQuote() {
  const storageKey = 'bz-last-welcome-quote'

  let lastQuote = null

  try {
    lastQuote = localStorage.getItem(storageKey)
  } catch {
    // Continue even if browser storage is unavailable.
  }

  const available = QUOTES.filter(
    quote => quote.text !== lastQuote
  )

  const pool = available.length ? available : QUOTES
  const selected = pool[Math.floor(Math.random() * pool.length)]

  try {
    localStorage.setItem(storageKey, selected.text)
  } catch {
    // The welcome screen still works without local storage.
  }

  return selected
}

// Kept temporarily for compatibility with existing imports.
export function randomQuote() {
  return QUOTES[Math.floor(Math.random() * QUOTES.length)].text
}
